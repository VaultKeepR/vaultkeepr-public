import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, unlinkSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";

export interface FragmentedManifestEntry {
  version: 5;
  lookupIdHash: string;
  vaultCid: string;
  threshold: number;
  total: number;
  partCids: Record<number, string>;
  updatedAt: number;
}

type StoreData = Record<string, FragmentedManifestEntry>;

const FILENAME = "fragmented-manifests.json";

// Délai maximum d'attente du mutex en processus avant de renvoyer une erreur
// "occupé" (mappée en HTTP 503 générique par la route). L'attente est
// asynchrone (promesses + setTimeout), jamais active : la boucle
// d'événements Node reste réactive pendant la contention.
const MUTEX_TIMEOUT_MS = 1_000;

export class FragmentedStoreLoadError extends Error {
  constructor(cause: unknown) {
    super("fragmented store: impossible de lire ou décoder le fichier de manifestes");
    this.name = "FragmentedStoreLoadError";
    this.cause = cause;
  }
}

export class FragmentedStoreBusyError extends Error {
  constructor() {
    super("fragmented store: verrou détenu par un autre processus");
    this.name = "FragmentedStoreBusyError";
  }
}

/**
 * Mutex asynchrone en processus, basé sur une chaîne de promesses.
 *
 * Hypothèse de déploiement documentée : l'hôte exécute UN SEUL processus
 * Node. Aucun cluster, aucun PM2, aucune instance multiple. Un mutex en
 * processus suffit donc ; les fichiers de
 * verrou inter-processus ont été supprimés car leur protocole de reprise
 * (rename+inode, linkSync) est fondamentalement non fiable sur ext4
 * (réutilisation d'inode après unlink, fenêtres de restauration).
 *
 * Propriétés :
 * - Exclusion mutuelle : un seul détenteur à la fois (chaîne de promesses).
 * - Attente bornée : timeout -> FragmentedStoreBusyError, sans attente active.
 * - Libération dans un bloc finally sur tous les chemins (succès et erreur).
 * - Nettoyage : la chaîne est réinitialisée quand plus personne n'attend.
 *
 * IMPORTANT — dépendances de correction et limites :
 * - La section critique dans `updateFragmentedStore` est SYNCHRONE (lecture
 *   fichier + écriture fichier, typiquement < 1 ms). C'est cette synchronicité
 *   qui rend le mutex en processus suffisant. Avec un mutex PARTAGÉ, un
 *   `await` de type macrotâche dans la section critique est toléré (la
 *   sérialisation est préservée par la chaîne de promesses). Le risque
 *   concerne une instance de mutex DUPLIQUÉE ou ABSENTE : si le module
 *   store est dupliqué entre plusieurs bundles de routes (par exemple
 *   chaque bundle Next.js aurait sa propre instance du mutex) ou si le
 *   mutex est court-circuité, la garantie d'exclusion est perdue.
 * - Le mutex est de la DÉFENSE EN PROFONDEUR : la correction repose d'abord
 *   sur la section critique synchrone et la relecture du fichier à chaque
 *   opération. Le mutex sérialise les accès concurrent dans le même processus.
 * - LIMITE MONO-PROCESSUS : ce mutex ne protège qu'au sein de ce processus
 *   Node. Dès qu'un second processus écrit, la perte de mises à jour est NON
 *   Bornée (observations avec 2 processus écrivains : 65 à 149 pertes sur
 *   300, variable selon les essais). Toute évolution vers un second processus
 *   écrivain, un cluster, du serverless/edge, un recouvrement blue-green /
 *   redémarrage progressif, un serveur de développement exécuté à côté, ou
 *   un déploiement répliqué DOIT rouvrir cette analyse et réintroduire un
 *   mécanisme inter-processus.
 */
class AsyncMutex {
  private tail: Promise<unknown> = Promise.resolve();
  private holders = 0;

  /** Nombre de détenteurs ou d'attendants courants (pour les tests). */
  get holderCount(): number {
    return this.holders;
  }

  async acquire(timeoutMs: number): Promise<() => void> {
    this.holders++;
    let releaseSelf!: () => void;
    const myDone = new Promise<void>((resolve) => { releaseSelf = resolve; });
    const predecessor = this.tail;
    // Notre section critique s'insère après le prédécesseur dans la chaîne.
    this.tail = predecessor.then(() => myDone);

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        predecessor,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new FragmentedStoreBusyError()), timeoutMs);
        })
      ]);
    } catch (e) {
      // Timeout : on n'est jamais entré en section critique. On résout notre
      // maillon pour ne pas bloquer la chaîne ; le successeur attendra quand
      // même le prédécesseur réel (la chaîne .then gère l'ordre).
      releaseSelf();
      this.holders--;
      if (this.holders === 0) this.tail = Promise.resolve();
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      releaseSelf();
      this.holders--;
      if (this.holders === 0) this.tail = Promise.resolve();
    };
  }
}

// Mutex unique pour le fichier store (une seule ressource partagée).
const storeMutex = new AsyncMutex();

// Export pour les tests : permet de tester la classe AsyncMutex isolément
// (FIFO, timeout, retrait de waiter expiré, ré-entrance bornée, hygiène des
// timers). Préfixe `__` pour signaler qu'il s'agit d'un export de test.
export { AsyncMutex as __AsyncMutex };

function getFilePath(): string {
  if (typeof process.env.VAULT_CID_STORE_DIR === "string" && process.env.VAULT_CID_STORE_DIR) {
    return join(process.env.VAULT_CID_STORE_DIR, FILENAME);
  }
  try {
    const dir = join(process.cwd(), "data");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return join(dir, FILENAME);
  } catch {
    return "";
  }
}

function loadFromFile(): Map<string, FragmentedManifestEntry> {
  const path = getFilePath();
  if (!path) return new Map();
  // Fichier absent : premier démarrage, cache vide légitime.
  if (!existsSync(path)) return new Map();
  // Le fichier existe : toute erreur de lecture ou de décodage est propagée.
  // On ne doit jamais initialiser silencieusement un cache vide qui
  // permettrait à une sauvegarde ultérieure d'écraser les manifestes existants.
  try {
    const raw = readFileSync(path, "utf-8");
    const data = JSON.parse(raw) as StoreData;
    return new Map(Object.entries(data));
  } catch (e) {
    throw new FragmentedStoreLoadError(e);
  }
}

/**
 * Écriture atomique : fichier temporaire au nom unique puis rename.
 * Le temporaire est nettoyé en cas d'erreur (crash simulé, disque plein).
 * Après un rename réussi, le temporaire n'existe plus (l'unlink échoue
 * silencieusement, c'est attendu).
 */
function saveToFile(map: Map<string, FragmentedManifestEntry>): void {
  const path = getFilePath();
  if (!path) return;
  const dir = join(path, "..");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const data: StoreData = Object.fromEntries(map);
  const tmpPath = `${path}.tmp-${randomUUID()}`;
  try {
    writeFileSync(tmpPath, JSON.stringify(data, null, 0), "utf-8");
    renameSync(tmpPath, path);
  } finally {
    try {
      unlinkSync(tmpPath);
    } catch {
      // déjà renommé (succès) ou jamais créé (erreur en amont)
    }
  }
}

let _store: Map<string, FragmentedManifestEntry> | null = null;

export function getFragmentedStore(): Map<string, FragmentedManifestEntry> {
  if (!_store) {
    _store = typeof window === "undefined" ? loadFromFile() : new Map();
  }
  return _store;
}

/**
 * Mise à jour atomique d'une entrée, sérialisée par le mutex en processus.
 *
 * Sous le mutex : relecture du fichier courant, vérification de version
 * (une entrée strictement plus ancienne que l'existante pour la même clé
 * est rejetée, l'existante est préservée ; updatedAt égal -> last-writer-wins),
 * puis écriture atomique (temporaire unique + rename).
 *
 * Le mutex est libéré dans un bloc finally sur tous les chemins.
 * Timeout d'acquisition -> FragmentedStoreBusyError (mappé en 503 générique
 * par la route, sans fuite de chemin, jeton ou corps).
 *
 * Retourne { written, entry } : written=false si l'entrée existante plus
 * récente a été conservée (entry = l'entrée conservée).
 *
 * Limite documentée : ce mutex ne protège qu'au sein de ce processus Node.
 * Le déploiement de référence est mono-processus. Dès qu'un second processus
 * écrit, la perte est NON bornée (observations : 65 à 149 pertes sur 300
 * avec 2 processus écrivains concurrents). Toute évolution vers un second
 * processus écrivain, un cluster, du serverless/edge, un recouvrement
 * blue-green / redémarrage progressif, un serveur de développement exécuté
 * à côté, ou un déploiement répliqué DOIT rouvrir cette analyse.
 *
 * La correction repose sur la section critique SYNCHRONE (aucun await
 * entre acquire et release) et la relecture du fichier à chaque opération.
 * Le mutex est de la défense en profondeur, pas l'unique garantie.
 */
export async function updateFragmentedStore(
  lookupIdHash: string,
  entry: FragmentedManifestEntry
): Promise<{ written: boolean; entry: FragmentedManifestEntry }> {
  if (typeof window !== "undefined") return { written: false, entry };
  const release = await storeMutex.acquire(MUTEX_TIMEOUT_MS);
  try {
    const fresh = loadFromFile();
    const existing = fresh.get(lookupIdHash);
    // Vérification de version sous mutex (D2) : une entrée strictement plus
    // ancienne que l'existante pour la même clé ne doit pas l'écraser.
    if (existing && entry.updatedAt < existing.updatedAt) {
      _store = fresh;
      return { written: false, entry: existing };
    }
    fresh.set(lookupIdHash, entry);
    saveToFile(fresh);
    _store = fresh;
    return { written: true, entry };
  } finally {
    release();
  }
}
