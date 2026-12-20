import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const TMP_DIR = mkdtempSync(join(tmpdir(), "vk-frag-mutex-"));
process.env.VAULT_CID_STORE_DIR = TMP_DIR;

const FILENAME = "fragmented-manifests.json";
const filePath = join(TMP_DIR, FILENAME);

const hashA = "a".repeat(64);
const hashB = "b".repeat(64);
const hashC = "c".repeat(64);

function entry(lookupIdHash: string, vaultCid: string, updatedAt: number) {
  return {
    version: 5 as const,
    lookupIdHash,
    vaultCid,
    threshold: 2,
    total: 3,
    partCids: { 0: "part-cid-0" },
    updatedAt
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

afterAll(() => {
  delete process.env.VAULT_CID_STORE_DIR;
  rmSync(TMP_DIR, { recursive: true, force: true });
});

beforeEach(() => {
  vi.doUnmock("fs");
  vi.resetModules();
  for (const f of [filePath]) {
    try { rmSync(f, { force: true }); } catch {}
  }
  try {
    for (const f of readdirSync(TMP_DIR)) {
      if (f.includes(".tmp-")) { try { rmSync(join(TMP_DIR, f), { force: true }); } catch {} }
    }
  } catch {}
});

describe("AsyncMutex — FIFO, timeout réel, retrait de waiter, hygiène", () => {
  it("FIFO : l'ordre d'entrée est préservé derrière un détenteur bloqué", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const order: string[] = [];
    const rA = await m.acquire(5000);
    const mk = (n: string) => m.acquire(3000).then(async (r) => {
      order.push(n);
      await sleep(5);
      r();
    });
    const ps = ["B", "C", "D", "E"].map(mk);
    await sleep(30);
    rA();
    await Promise.all(ps);
    expect(order.join("")).toBe("BCDE");
    expect(m.holderCount).toBe(0);
  });

  it("MU8 : un arrivant tardif ne entre pas avant le waiter déjà en file", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const order: string[] = [];

    // A détient le mutex.
    const rA = await m.acquire(5000);
    order.push("A-in");

    // B arrive et attend derrière A (pas encore entré).
    let bEntered = false;
    const pB = m.acquire(5000).then((r) => {
      bEntered = true;
      order.push("B-in");
      return r;
    });

    // A libère.
    rA();
    order.push("A-out");

    // Laisser B entrer (A a libéré, B était premier dans la file).
    await sleep(10);
    expect(bEntered).toBe(true);
    expect(order).toEqual(["A-in", "A-out", "B-in"]);

    // C arrive MAINTENANT, pendant que B détient le mutex.
    // MU8 (reset inconditionnel du tail à chaque release) réinitialiserait
    // tail à Promise.resolve() quand A a libéré, alors que B détient encore.
    // C verrait alors un prédécesseur déjà résolu et entrerait avant B.
    let cEntered = false;
    const pC = m.acquire(5000).then((r) => {
      cEntered = true;
      order.push("C-in");
      return r;
    });

    // C ne doit PAS être entré : B détient encore le mutex.
    await sleep(10);
    expect(cEntered).toBe(false);
    expect(order).toEqual(["A-in", "A-out", "B-in"]);

    // B libère, alors C peut entrer.
    const rB = await pB;
    rB();
    const rC = await pC;
    rC();

    expect(order).toEqual(["A-in", "A-out", "B-in", "C-in"]);
    expect(m.holderCount).toBe(0);
  });

  it("timeout réel : un waiter derrière un détenteur bloqué reçoit BusyError après la borne", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);
    const t0 = Date.now();
    let busy = false;
    try {
      await m.acquire(200);
    } catch (e) {
      busy = e instanceof FragmentedStoreBusyError;
    }
    const elapsed = Date.now() - t0;
    rA();
    expect(busy).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(150);
    expect(elapsed).toBeLessThan(1000);
    // MU5 (timeout retiré) : sans timeout, ce test hang indéfiniment.
  });

  it("waiter expiré n'entre jamais en section critique et ne bloque pas les successeurs (MU4)", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const log: string[] = [];
    const rA = await m.acquire(5000);
    const B = m.acquire(100).then(
      () => log.push("B-entered"),
      (e) => log.push(e instanceof FragmentedStoreBusyError ? "B-busy" : "B-other")
    );
    const C = m.acquire(3000).then(async (r) => {
      log.push("C-in");
      await sleep(50);
      log.push("C-out");
      r();
    });
    await B;
    await sleep(200);
    let dBusy = false;
    const D = m.acquire(60).then(
      () => log.push("D-entered-EARLY"),
      (e) => { dBusy = e instanceof FragmentedStoreBusyError; }
    );
    await D;
    rA();
    await C;
    expect(log[0]).toBe("B-busy");
    expect(log).not.toContain("B-entered");
    expect(log).not.toContain("D-entered-EARLY");
    expect(dBusy).toBe(true);
    expect(log).toContain("C-in");
    expect(log).toContain("C-out");
    const t = Date.now();
    const r = await m.acquire(50);
    r();
    expect(Date.now() - t).toBeLessThan(20);
    expect(m.holderCount).toBe(0);
  });

  it("le timeout n'exécute jamais la section critique (MU6)", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);
    let entered = false;
    const B = m.acquire(100).then(
      (r) => { entered = true; r(); },
      () => {}
    );
    await B;
    rA();
    expect(entered).toBe(false);
    expect(m.holderCount).toBe(0);
  });

  it("exclusion mutuelle : jamais plus d'un détenteur simultané (MU7)", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    let inside = 0;
    let maxInside = 0;
    let violations = 0;
    const N = 100;
    const ps = Array.from({ length: N }, () =>
      m.acquire(2000).then(async (r) => {
        inside++;
        maxInside = Math.max(maxInside, inside);
        if (inside > 1) violations++;
        await sleep(Math.floor(Math.random() * 5));
        inside--;
        r();
      })
    );
    await Promise.all(ps);
    expect(violations).toBe(0);
    expect(maxInside).toBe(1);
    expect(m.holderCount).toBe(0);
  });

  it("holders ne fuient pas au timeout (MU9)", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);
    expect(m.holderCount).toBe(1);
    const ps = Array.from({ length: 5 }, () => m.acquire(50).catch(() => {}));
    await Promise.all(ps);
    expect(m.holderCount).toBe(1);
    rA();
    expect(m.holderCount).toBe(0);
  });

  it("pas de timer fuité après timeout (MU20) — égalité stricte avec timers factices", async () => {
    const { __AsyncMutex } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      // A acquiert avec un long timeout : le timer est créé puis effacé dans
      // le finally (le prédécesseur est déjà résolu, la course est gagnée
      // par la microtâche). Sous MU20 (clearTimeout retiré), ce timer de
      // 5000 ms resterait actif et serait compté par getTimerCount().
      const rA = await m.acquire(5000);
      // Deux waiters avec timeout court derrière A.
      const p1 = m.acquire(50).catch(() => {});
      const p2 = m.acquire(50).catch(() => {});
      // Faire expirer les timers des waiters.
      await vi.advanceTimersByTimeAsync(100);
      await Promise.all([p1, p2]);
      // A libère.
      rA();
      // Laisser tout se drainer.
      await vi.advanceTimersByTimeAsync(100);
      // Égalité STRICTE : zéro timer actif. Pas de tolérance +1.
      // Sous MU20, le timer 5000 ms de rA fuiterait : getTimerCount() === 1.
      expect(vi.getTimerCount()).toBe(0);
      expect(m.holderCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NM7/NM9/NM13 : un acquire qui a attendu puis réussi ne fuit aucun timer (timers factices, égalité stricte)", async () => {
    const { __AsyncMutex } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      // A acquiert immédiatement (prédécesseur déjà résolu) : son timer est
      // créé puis effacé dans le finally.
      const rA = await m.acquire(5000);
      // B acquiert PENDANT que A détient : B doit ATTENDRE. Le timer de B
      // (5000 ms) est créé et reste actif tant que B attend.
      const pB = m.acquire(5000);
      // A libère : le prédécesseur de B se résout, B réussit (il a attendu
      // puis réussi). Le finally de B doit effacer le timer de B.
      rA();
      const rB = await pB;
      rB();
      // Drain : aucune macrotâche restante ne doit compter de timer actif.
      await vi.advanceTimersByTimeAsync(0);
      // Égalité STRICTE. Sous NM7 (clearTimeout sauté si l'acquire a attendu),
      // NM9 (clearTimeout sur le mauvais handle) ou NM13 (clearTimeout sauté
      // après historique contendu), le timer 5000 ms de B fuiterait :
      // getTimerCount() === 1 au lieu de 0.
      expect(vi.getTimerCount()).toBe(0);
      expect(m.holderCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NM11 : arrivant tardif de 2e génération — D ne entre pas avant C (le libérateur avait attendu)", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const order: string[] = [];

    // A détient le mutex.
    const rA = await m.acquire(5000);

    // B arrive et attend derrière A.
    const pB = m.acquire(5000).then((r) => { order.push("B-in"); return r; });
    // C arrive et attend derrière B.
    const pC = m.acquire(5000).then((r) => { order.push("C-in"); return r; });

    // A libère. B entre (B avait attendu).
    rA();
    const rB = await pB;
    await sleep(5);

    // B libère. B avait lui-même attendu : sous NM11, la file (tail) serait
    // réinitialisée à Promise.resolve() ici, alors que C détient encore
    // logiquement la suite de la chaîne.
    rB();

    // C entre (C avait attendu derrière B).
    const rC = await pC;
    await sleep(5);

    // D arrive MAINTENANT, pendant que C détient le mutex.
    // Sous NM11, tail aurait été réinitialisé quand B a libéré ; D verrait un
    // prédécesseur déjà résolu et entrerait avant C. Ce n'est pas acceptable.
    let dIn = false;
    const pD = m.acquire(5000).then((r) => { dIn = true; order.push("D-in"); return r; });

    await sleep(10);
    expect(dIn).toBe(false);
    expect(order).toEqual(["B-in", "C-in"]);

    // C libère, alors D peut entrer.
    rC();
    const rD = await pD;
    rD();

    expect(order).toEqual(["B-in", "C-in", "D-in"]);
    expect(m.holderCount).toBe(0);
  });

  it("NX26 : A détient, B expire, C arrive pendant que A détient — C ne entre qu'après rA()", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();

      // A acquiert et détient le mutex.
      const rA = await m.acquire(1000);

      // B arrive, attend derrière A, puis expire (timeout 1000 ms).
      const pB = m.acquire(1000).catch((e) => e);
      await vi.advanceTimersByTimeAsync(1001);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);

      // C arrive MAINTENANT, pendant que A détient encore le mutex.
      // NX26 (reset du tail dans le catch quand holders <= 1) réinitialiserait
      // tail à Promise.resolve() quand B a expiré (holders passe de 2 à 1),
      // alors que A détient encore. C verrait un prédécesseur déjà résolu
      // et entrerait immédiatement, avant rA().
      let cIn = false;
      const pC = m.acquire(1000).then((r) => { cIn = true; return r; });

      // Laisser les microtâches se traiter : C ne doit PAS être entré.
      await vi.advanceTimersByTimeAsync(10);
      expect(cIn).toBe(false);

      // A libère, alors C peut entrer.
      rA();
      const rC = await pC;
      expect(cIn).toBe(true);
      rC();
      expect(m.holderCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NX28 : après expiration de B, aucun timer résiduel (égalité stricte)", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();

      // A acquiert et détient le mutex.
      const rA = await m.acquire(1000);

      // B arrive, attend derrière A, puis expire.
      const pB = m.acquire(1000).catch((e) => e);
      await vi.advanceTimersByTimeAsync(1001);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);

      // NX28 (releaseSelf résolu tardivement via setTimeout(releaseSelf, 5)
      // dans le catch) laisserait un timer résiduel de 5 ms actif ici.
      // Égalité STRICTE : zéro timer.
      expect(vi.getTimerCount()).toBe(0);

      // A libère, drain complet : toujours zéro timer, plus aucun détenteur.
      rA();
      await vi.advanceTimersByTimeAsync(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(m.holderCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NY08 : A tient, B expire pendant que C attend, D arrive — après rA(), C entre avant D", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();

      // A détient le mutex.
      const rA = await m.acquire(1000);

      // B arrive avec un timeout court (100 ms), C arrive derrière B (5000 ms).
      const pB = m.acquire(100).catch((e) => e);
      let cIn = false;
      const pC = m.acquire(5000).then((r) => { cIn = true; return r; });

      // B expire pendant que C attend encore.
      await vi.advanceTimersByTimeAsync(101);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);

      // D arrive MAINTENANT, pendant que A détient encore.
      // NY08 (catch restaure tail = predecessor sans condition) remettrait
      // tail au prédécesseur de B (la chaîne de A). D verrait alors le même
      // prédécesseur que C et pourrait entrer avant C après rA().
      let dIn = false;
      const pD = m.acquire(5000).then((r) => { dIn = true; return r; });

      // Ni C ni D ne doivent être entrés : A détient encore.
      await vi.advanceTimersByTimeAsync(10);
      expect(cIn).toBe(false);
      expect(dIn).toBe(false);

      // A libère. C (premier dans la file survivante) entre en premier.
      rA();
      const rC = await pC;
      await vi.advanceTimersByTimeAsync(10);
      expect(cIn).toBe(true);
      // D ne doit PAS être entré : il attend derrière C.
      expect(dIn).toBe(false);

      // C libère, alors D entre.
      rC();
      const rD = await pD;
      expect(dIn).toBe(true);
      rD();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NY19 : A tient, B et C expirent simultanément, D arrive — D ne entre qu'après rA()", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();

      // A détient le mutex.
      const rA = await m.acquire(1000);

      // B et C arrivent avec le même timeout (1000 ms) : ils expireront
      // au même tick d'horloge.
      const pB = m.acquire(1000).catch((e) => e);
      const pC = m.acquire(1000).catch((e) => e);

      // Les deux expirent simultanément.
      await vi.advanceTimersByTimeAsync(1001);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);
      expect(await pC).toBeInstanceOf(FragmentedStoreBusyError);
      // A détient toujours : holderCount === 1.
      expect(m.holderCount).toBe(1);

      // D arrive pendant que A détient encore.
      // NY19 (compteur timedOut >= 2 réinitialise le tail) remettrait tail
      // à Promise.resolve() après la 2e expiration, alors que A détient
      // encore. D verrait un prédécesseur déjà résolu et entrerait
      // immédiatement, rompant l'exclusion mutuelle.
      let dIn = false;
      const pD = m.acquire(1000).then((r) => { dIn = true; return r; });

      await vi.advanceTimersByTimeAsync(10);
      expect(dIn).toBe(false);

      // A libère, alors D entre.
      rA();
      const rD = await pD;
      expect(dIn).toBe(true);
      rD();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Matrice : 3 expirations simultanées, arrivant avant et après drainage", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      const rA = await m.acquire(1000);

      // B, C, D arrivent avec le même timeout : 3 expirations simultanées.
      const pB = m.acquire(1000).catch((e) => e);
      const pC = m.acquire(1000).catch((e) => e);
      const pD = m.acquire(1000).catch((e) => e);
      await vi.advanceTimersByTimeAsync(1001);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);
      expect(await pC).toBeInstanceOf(FragmentedStoreBusyError);
      expect(await pD).toBeInstanceOf(FragmentedStoreBusyError);
      expect(m.holderCount).toBe(1);

      // E arrive pendant que A détient : ne doit pas entrer.
      let eIn = false;
      const pE = m.acquire(1000).then((r) => { eIn = true; return r; });
      await vi.advanceTimersByTimeAsync(10);
      expect(eIn).toBe(false);

      // A libère : E entre.
      rA();
      const rE = await pE;
      expect(eIn).toBe(true);
      rE();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);

      // Réutilisation après drainage : un nouvel acquire entre immédiatement.
      const rF = await m.acquire(1000);
      expect(m.holderCount).toBe(1);
      rF();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Matrice : expiration au milieu de file, ordre des survivants préservé", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      const order: string[] = [];
      const rA = await m.acquire(1000);

      // B (long), C (court, expire), D (long) : C est au milieu.
      const pB = m.acquire(5000).then((r) => { order.push("B"); return r; });
      const pC = m.acquire(100).catch((e) => e);
      const pD = m.acquire(5000).then((r) => { order.push("D"); return r; });

      // C expire.
      await vi.advanceTimersByTimeAsync(101);
      expect(await pC).toBeInstanceOf(FragmentedStoreBusyError);

      // E arrive après l'expiration de C, pendant que A détient.
      const pE = m.acquire(5000).then((r) => { order.push("E"); return r; });
      await vi.advanceTimersByTimeAsync(10);
      expect(order).toEqual([]);

      // A libère : B entre, puis D, puis E (C a expiré, retiré de la file).
      rA();
      const rB = await pB;
      await vi.advanceTimersByTimeAsync(10);
      expect(order).toEqual(["B"]);
      rB();

      const rD = await pD;
      await vi.advanceTimersByTimeAsync(10);
      expect(order).toEqual(["B", "D"]);
      rD();

      const rE = await pE;
      expect(order).toEqual(["B", "D", "E"]);
      rE();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Matrice : réutilisation après drainage complet — pas de file ou timer fantôme", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();

      // Cycle 1 : contention avec expiration.
      const rA = await m.acquire(1000);
      const pB = m.acquire(100).catch((e) => e);
      await vi.advanceTimersByTimeAsync(101);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);
      rA();
      await vi.advanceTimersByTimeAsync(0);
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);

      // Cycle 2 : le mutex doit être immédiatement disponible.
      const rC = await m.acquire(1000);
      expect(m.holderCount).toBe(1);
      rC();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);

      // Cycle 3 : contention normale sans expiration.
      const rD = await m.acquire(1000);
      const pE = m.acquire(5000).then((r) => r);
      rD();
      const rE = await pE;
      rE();
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NZ02/S1 : A tient, B/C/D attendent, rA(), E arrive aussitôt — ordre B,C,D,E, jamais deux en section", async () => {
    const { __AsyncMutex } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      const order: string[] = [];
      let inside = 0;
      let maxInside = 0;
      const enter = (id: string) => { inside++; maxInside = Math.max(maxInside, inside); order.push(id); };
      const exit = () => { inside--; };

      // A détient le mutex.
      const rA = await m.acquire(5000);
      enter("A");

      // B, C, D arrivent et attendent derrière A.
      const mk = (id: string) => m.acquire(5000).then((r) => {
        enter(id);
        return { id, r };
      });
      const pB = mk("B");
      const pC = mk("C");
      const pD = mk("D");

      // A libère, puis E arrive IMMÉDIATEMENT après (même tick).
      // NZ02 (release réinitialise le tail quand holders === 3 après
      // décrément) remettrait tail à Promise.resolve() lors du release de A
      // (holders passe de 4 à 3). E verrait un prédécesseur déjà résolu et
      // entrerait avant B/C/D, rompant l'ordre FIFO et l'exclusion.
      exit(); rA();
      const pE = mk("E");

      // Drain complet : chaque partie libère après être entrée.
      const rB = await pB; exit(); rB.r();
      const rC = await pC; exit(); rC.r();
      const rD = await pD; exit(); rD.r();
      const rE = await pE; exit(); rE.r();

      // Ordre FIFO strict : A, B, C, D, E.
      expect(order).toEqual(["A", "B", "C", "D", "E"]);
      // Jamais deux parties dans la section critique simultanément.
      expect(maxInside).toBe(1);
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("NZ20/NZ21/S2 : A tient, B expire, C attend, rA(), E arrive aussitôt — C avant E", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    vi.useFakeTimers();
    try {
      const m = new __AsyncMutex();
      const order: string[] = [];
      let inside = 0;
      let maxInside = 0;
      const enter = (id: string) => { inside++; maxInside = Math.max(maxInside, inside); order.push(id); };
      const exit = () => { inside--; };

      // A détient le mutex.
      const rA = await m.acquire(5000);
      enter("A");

      // B arrive avec un timeout court (100 ms), C derrière B (5000 ms).
      const pB = m.acquire(100).catch((e) => e);
      const pC = m.acquire(5000).then((r) => { enter("C"); return r; });

      // B expire pendant que A détient encore.
      await vi.advanceTimersByTimeAsync(101);
      expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);

      // A libère, puis E arrive IMMÉDIATEMENT après (même tick).
      // NZ20 (compteur expired : reset si holders - expired <= 0) et NZ21
      // (everExpired : reset si holders === 1 après une expiration passée)
      // réinitialiseraient le tail lors du release de A, alors que C attend
      // encore. E verrait un prédécesseur résolu et entrerait avant C.
      exit(); rA();
      const pE = m.acquire(5000).then((r) => { enter("E"); return r; });

      // C entre en premier (il était dans la file avant E).
      const rC = await pC;
      await vi.advanceTimersByTimeAsync(10);
      expect(order).toEqual(["A", "C"]);
      exit(); rC();

      // E entre ensuite.
      const rE = await pE;
      expect(order).toEqual(["A", "C", "E"]);
      exit(); rE();

      expect(maxInside).toBe(1);
      expect(m.holderCount).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("Énumération exhaustive : toutes les séquences d'actions vs modèle FIFO de référence", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");

    // Alphabet d'actions : L=arrivée long, S=arrivée court (100ms), R=release du détenteur,
    // F=flush microtâches, V=avance de 60ms, D=double-release du dernier.
    const ACTS = ["L", "S", "R", "F", "V", "D"] as const;
    const LEN = 7;
    const MAXP = 4; // A + 4 autres parties max

    // Modèle FIFO pur : file d'attente, détenteur courant, deadlines pour les courts.
    function model(seq: string[]) {
      let t = 0, n = 0;
      let holder: string | null = "A";
      const q: { id: string; dl: number }[] = [];
      const order = ["A"];
      const expired: string[] = [];
      const rel = () => {
        if (holder) {
          holder = null;
          const nx = q.shift();
          if (nx) { holder = nx.id; order.push(nx.id); }
        }
      };
      for (const a of seq) {
        if (a === "L" || a === "S") {
          const id = "P" + (++n);
          if (!holder && q.length === 0) { holder = id; order.push(id); }
          else q.push({ id, dl: a === "S" ? t + 100 : Infinity });
        } else if (a === "R") rel();
        else if (a === "V") {
          t += 60;
          for (let i = 0; i < q.length;) {
            if (q[i].dl <= t) { expired.push(q[i].id); q.splice(i, 1); }
            else i++;
          }
        }
      }
      while (holder || q.length) rel();
      return { order, expired: expired.sort() };
    }

    // Exécution réelle avec fake timers, calquée sur le modèle.
    async function real(seq: string[]) {
      const flush = () => vi.advanceTimersByTimeAsync(0);
      const m = new __AsyncMutex();
      const inside: string[] = [];
      const order: string[] = [];
      const expired: string[] = [];
      const rels = new Map<string, () => void>();
      let maxInside = 0;
      let wrongErr = false;
      let n = 0;
      let lastRel: (() => void) | undefined;

      const start = (id: string, to: number) => {
        m.acquire(to).then(
          (r) => {
            inside.push(id);
            maxInside = Math.max(maxInside, inside.length);
            order.push(id);
            rels.set(id, r);
          },
          (e) => {
            expired.push(id);
            if (!(e instanceof FragmentedStoreBusyError)) wrongErr = true;
          }
        );
      };
      const release = async () => {
        await flush();
        const id = inside.shift();
        if (id) { const r = rels.get(id)!; lastRel = r; r(); }
      };

      start("A", 1e9);
      await flush();
      for (const a of seq) {
        if (a === "L") start("P" + (++n), 1e9);
        else if (a === "S") start("P" + (++n), 100);
        else if (a === "R") await release();
        else if (a === "F") await flush();
        else if (a === "V") await vi.advanceTimersByTimeAsync(60);
        else if (a === "D") { if (lastRel) lastRel(); }
      }
      // Drain complet.
      for (let i = 0; i < 40; i++) {
        await flush();
        if (!inside.length && m.holderCount === 0) break;
        await release();
      }
      await vi.advanceTimersByTimeAsync(1000);
      return { order, expired: expired.sort(), maxInside, wrongErr, holders: m.holderCount, timers: vi.getTimerCount() };
    }

    function* gen(len: number, prefix: string[] = []): Generator<string[]> {
      if (prefix.length === len) { yield prefix; return; }
      for (const a of ACTS) {
        const arr = prefix.filter((x) => x === "L" || x === "S").length + (a === "L" || a === "S" ? 1 : 0);
        if (arr > MAXP - 1) continue;
        yield* gen(len, [...prefix, a]);
      }
    }

    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    try {
      let count = 0;
      const fails: string[] = [];
      for (const seq of gen(LEN)) {
        const exp = model(seq);
        const got = await real(seq);
        count++;
        const why: string[] = [];
        if (got.maxInside > 1) why.push(`overlap ${got.maxInside}`);
        if (JSON.stringify(got.order) !== JSON.stringify(exp.order)) why.push(`order real=${got.order} model=${exp.order}`);
        if (JSON.stringify(got.expired) !== JSON.stringify(exp.expired)) why.push(`expired real=${got.expired} model=${exp.expired}`);
        if (got.wrongErr) why.push("wrong error type");
        if (got.holders !== 0) why.push(`holders=${got.holders}`);
        if (got.timers !== 0) { why.push(`timers=${got.timers}`); vi.clearAllTimers(); }
        if (why.length) {
          fails.push(`${seq.join("")}: ${why.join("; ")}`);
          if (fails.length > 20) break;
        }
      }
      // Non-vacuité : un nombre significatif de séquences doit avoir été exécuté.
      expect(count).toBeGreaterThan(1000);
      expect(fails.length).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  }, 300_000);

  it("Arrivée juste après la k-ième release (k=1..6), waiters encore en file", async () => {
    const { __AsyncMutex } = await import("./store");
    const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

    for (let k = 1; k <= 6; k++) {
      for (let extra = 1; extra <= 2; extra++) {
        const m = new __AsyncMutex();
        const order: string[] = [];
        let inside = 0;
        let maxInside = 0;
        const rels: Record<string, () => void> = {};

        const arrive = async (id: string) => {
          const r = await m.acquire(60_000);
          inside++; maxInside = Math.max(maxInside, inside);
          order.push(id);
          let done = false;
          rels[id] = () => { if (done) return; done = true; inside--; r(); };
        };

        const ids = ["A"];
        const ps: Promise<void>[] = [];
        ps.push(arrive("A"));
        await flush();

        const total = k + extra;
        for (let i = 1; i <= total; i++) {
          ids.push("W" + i);
          ps.push(arrive("W" + i));
          await flush();
        }

        // Les k premiers détenteurs libèrent l'un après l'autre.
        // Flush après chaque release SAUF le k-ième : X arrive dans le même tick.
        for (let i = 0; i < k; i++) {
          rels[ids[i]]();
          if (i < k - 1) await flush();
        }

        // X arrive IMMÉDIATEMENT après la k-ième release, sans flush.
        ps.push(arrive("X"));
        ids.push("X");
        await flush();

        // Drain : libérer tout le monde.
        for (let i = k; i < ids.length; i++) {
          await flush();
          if (rels[ids[i]]) rels[ids[i]]();
        }
        for (let g = 0; g < 40; g++) {
          await flush();
          for (const id of ids) {
            if (rels[id] && order.includes(id)) {
              try { rels[id](); } catch {}
            }
          }
        }
        await Promise.all(ps);

        expect(order, `k=${k} extra=${extra}`).toEqual(ids);
        expect(maxInside, `k=${k} extra=${extra}`).toBe(1);
        expect(m.holderCount, `k=${k} extra=${extra}`).toBe(0);
      }
    }
  });

  it("Double release à holders===0 puis nouvel arrivant — pas de compteur négatif", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();

    // A acquiert et libère : holders revient à 0.
    const rA = await m.acquire(1000);
    rA();
    expect(m.holderCount).toBe(0);

    // Double release à holders===0 : ne doit pas décrémenter sous zéro.
    rA();
    rA();
    expect(m.holderCount).toBe(0);

    // Un nouvel arrivant doit entrer immédiatement.
    const rB = await m.acquire(1000);
    expect(m.holderCount).toBe(1);
    rB();
    expect(m.holderCount).toBe(0);
  });

  it("NW15 : release à holders===2 après expiration ne réinitialise pas la file — un arrivant ne double pas", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const order: string[] = [];
    let inside = 0;
    let maxInside = 0;
    const enter = (id: string) => { inside++; maxInside = Math.max(maxInside, inside); order.push(id); };
    const exit = () => { inside--; };

    // A détient.
    const rA = await m.acquire(5000);
    enter("A");

    // B (court, va expirer), C et D (longs) arrivent.
    const pB = m.acquire(50).catch((e) => e);
    const pC = m.acquire(5000).then(async (r) => { enter("C"); await sleep(5); exit(); r(); });
    const pD = m.acquire(5000).then(async (r) => { enter("D"); await sleep(5); exit(); r(); });

    // B expire.
    await sleep(60);
    expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);

    // A libère. holders passe de 3 à 2 (C devient détenteur, D attend).
    // NW15 réinitialiserait le tail ici (holders===2 && expired>0).
    exit(); rA();

    // E arrive juste après. Ne doit PAS entrer avant C et D.
    const pE = m.acquire(5000).then(async (r) => { enter("E"); await sleep(5); exit(); r(); });

    await Promise.all([pC, pD, pE]);

    // Ordre FIFO : C, D, E (B a expiré).
    expect(order).toEqual(["A", "C", "D", "E"]);
    expect(maxInside).toBe(1);
    expect(m.holderCount).toBe(0);
  });

  it("NW16 : release à holders===1 après 2 expirations ne réinitialise pas la file", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const order: string[] = [];
    let inside = 0;
    let maxInside = 0;
    const enter = (id: string) => { inside++; maxInside = Math.max(maxInside, inside); order.push(id); };
    const exit = () => { inside--; };

    // A détient.
    const rA = await m.acquire(5000);
    enter("A");

    // B et C (courts, vont expirer), D (long) arrivent.
    const pB = m.acquire(50).catch((e) => e);
    const pC = m.acquire(50).catch((e) => e);
    const pD = m.acquire(5000).then(async (r) => { enter("D"); await sleep(5); exit(); r(); });

    // B et C expirent.
    await sleep(60);
    expect(await pB).toBeInstanceOf(FragmentedStoreBusyError);
    expect(await pC).toBeInstanceOf(FragmentedStoreBusyError);

    // A libère. holders passe de 2 à 1 (D devient détenteur).
    // NW16 réinitialiserait le tail ici (holders===1 && expired>=2).
    exit(); rA();

    // E arrive juste après. Ne doit PAS entrer avant D.
    const pE = m.acquire(5000).then(async (r) => { enter("E"); await sleep(5); exit(); r(); });

    await Promise.all([pD, pE]);

    // Ordre FIFO : D, E (B et C ont expiré).
    expect(order).toEqual(["A", "D", "E"]);
    expect(maxInside).toBe(1);
    expect(m.holderCount).toBe(0);
  });

  it("pas d'attente active : la boucle d'événements reste réactive (MU21)", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);
    let last = Date.now();
    let maxLag = 0;
    const iv = setInterval(() => {
      const n = Date.now();
      maxLag = Math.max(maxLag, n - last - 10);
      last = n;
    }, 10);
    const ps = Array.from({ length: 30 }, () => m.acquire(2000).then((r) => r()));
    await sleep(400);
    rA();
    await Promise.all(ps);
    clearInterval(iv);
    expect(maxLag).toBeLessThan(60);
  });

  it("ré-entrance bornée : un acquire imbriqué timeout sans bloquer l'extérieur", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(1000);
    const t = Date.now();
    let busy = false;
    try {
      await m.acquire(120);
    } catch (e) {
      busy = e instanceof FragmentedStoreBusyError;
    }
    const elapsed = Date.now() - t;
    rA();
    expect(busy).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(100);
    expect(elapsed).toBeLessThan(400);
    const r = await m.acquire(50);
    r();
    expect(m.holderCount).toBe(0);
  });

  it("double release est sans effet et ne libère pas le détenteur suivant", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(1000);
    rA();
    const rB = await m.acquire(1000);
    rA();
    rA();
    let cBusy = false;
    try {
      await m.acquire(60);
    } catch (e) {
      cBusy = e instanceof FragmentedStoreBusyError;
    }
    expect(cBusy).toBe(true);
    rB();
    const r = await m.acquire(50);
    r();
    expect(m.holderCount).toBe(0);
  });

  it("deadline mesurée depuis la requête, pas depuis la libération du prédécesseur", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);
    let cBusy = false;
    let cIn = false;
    const B = m.acquire(3000).then(async (r) => { await sleep(150); r(); });
    const C = m.acquire(200).then(
      (r) => { cIn = true; r(); },
      (e) => { cBusy = e instanceof FragmentedStoreBusyError; }
    );
    await sleep(100);
    rA();
    await Promise.all([B, C]);
    expect(cBusy).toBe(true);
    expect(cIn).toBe(false);
  });
});

describe("store — MU2 : libération sur exception sur la MÊME instance du module", () => {
  it("après une erreur d'écriture, le mutex est libéré : l'opération suivante réussit immédiatement", async () => {
    // Mock fs avec état mutable : on importe le store UNE SEULE FOIS et on
    // utilise la même instance pour l'erreur et le retry.
    const state = { failWrite: false };
    vi.doMock("fs", async (orig) => {
      const real = await orig<typeof import("fs")>();
      return {
        ...real,
        default: real,
        writeFileSync: (p: any, data: any, ...r: any[]) => {
          if (state.failWrite && String(p).includes(".tmp-")) {
            throw new Error("SIMULATED_WRITE_ERROR");
          }
          return (real.writeFileSync as any)(p, data, ...r);
        }
      };
    });

    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");

    // Première opération : échoue.
    state.failWrite = true;
    await expect(store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000)))
      .rejects.toThrow("SIMULATED_WRITE_ERROR");

    // MU2 : si release n'était appelé que sur succès, le mutex serait bloqué.
    // On désarme le mock et on réessaie SUR LA MÊME INSTANCE.
    state.failWrite = false;
    const t0 = Date.now();
    const result = await store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 1000));
    const elapsed = Date.now() - t0;
    expect(result.written).toBe(true);
    expect(elapsed).toBeLessThan(200);
  });

  it("après une erreur de lecture (store corrompu), le mutex est libéré sur la même instance", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{ corrupt json", "utf-8");
    await expect(store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000)))
      .rejects.toThrow(store.FragmentedStoreLoadError);
    // Réparer et réessayer SUR LA MÊME INSTANCE (pas de resetModules).
    writeFileSync(filePath, "{}", "utf-8");
    const t0 = Date.now();
    const result = await store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 1000));
    const elapsed = Date.now() - t0;
    expect(result.written).toBe(true);
    expect(elapsed).toBeLessThan(200);
  });
});

describe("store — MU26 : cache non empoisonné après échec d'écriture", () => {
  it("une écriture échouée n'apparaît pas dans le cache en mémoire (même instance)", async () => {
    const state = { failWrite: false };
    vi.doMock("fs", async (orig) => {
      const real = await orig<typeof import("fs")>();
      return {
        ...real,
        default: real,
        writeFileSync: (p: any, data: any, ...r: any[]) => {
          if (state.failWrite && String(p).includes(".tmp-")) {
            throw new Error("ENOSPC-sim");
          }
          return (real.writeFileSync as any)(p, data, ...r);
        }
      };
    });

    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000));

    // Échec d'écriture sur la même instance.
    state.failWrite = true;
    await expect(store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 2000)))
      .rejects.toThrow("ENOSPC-sim");
    state.failWrite = false;

    // MU26 : si _store était mis à jour AVANT saveToFile, le cache contiendrait
    // hashB alors que le fichier ne l'a pas.
    const cache = store.getFragmentedStore();
    expect(cache.get(hashB)).toBeUndefined();
    expect(cache.get(hashA)?.vaultCid).toBe("cid-A");

    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashB]).toBeUndefined();
    expect(data[hashA].vaultCid).toBe("cid-A");

    // Opération suivante sur la même instance : état correct.
    const result = await store.updateFragmentedStore(hashC, entry(hashC, "cid-C", 3000));
    expect(result.written).toBe(true);
    expect(store.getFragmentedStore().get(hashC)?.vaultCid).toBe("cid-C");
  });
});

describe("store — D2 sous concurrence (MU11) et frontière (MU14)", () => {
  it("MU11 : versions aléatoires concurrentes, le stocké est toujours le max", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    let seed = 99;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const versions = Array.from({ length: 80 }, () => 1000 + Math.floor(rnd() * 500));
    const maxV = Math.max(...versions);

    const results = await Promise.all(
      versions.map((v, i) => store.updateFragmentedStore(hashA, entry(hashA, `v${v}-${i}`, v)))
    );

    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashA].updatedAt).toBe(maxV);

    results.forEach((r, i) => {
      if (!r.written) {
        expect(r.entry.updatedAt).toBeGreaterThanOrEqual(versions[i]);
      }
    });
    expect(results.some((r) => !r.written)).toBe(true);
    expect(results.some((r) => r.written)).toBe(true);
  });

  it("MU14 : frontière — existing-1 rejeté, égal accepté (tolérance +1 tuée)", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-NEW", 2000));

    const r1 = await store.updateFragmentedStore(hashA, entry(hashA, "cid-OLD-1", 1999));
    expect(r1.written).toBe(false);
    expect(r1.entry.vaultCid).toBe("cid-NEW");
    let data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashA].vaultCid).toBe("cid-NEW");
    expect(data[hashA].updatedAt).toBe(2000);

    const r2 = await store.updateFragmentedStore(hashA, entry(hashA, "cid-EQUAL", 2000));
    expect(r2.written).toBe(true);
    data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashA].vaultCid).toBe("cid-EQUAL");

    const r3 = await store.updateFragmentedStore(hashA, entry(hashA, "cid-NEWER-1", 2001));
    expect(r3.written).toBe(true);
    data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashA].vaultCid).toBe("cid-NEWER-1");
  });

  it("D2 est par clé : une vieille version pour une autre clé est écrite", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-NEW", 5000));
    const r = await store.updateFragmentedStore(hashB, entry(hashB, "cid-OLD-OTHER-KEY", 1));
    expect(r.written).toBe(true);
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(data[hashB]).toBeDefined();
    expect(data[hashA].vaultCid).toBe("cid-NEW");
  });
});

describe("store — sérialisation et exclusion mutuelle", () => {
  it("writers concurrents même clé : sérialisés, 0 perte, dernier gagnant", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    const N = 20;
    const promises = Array.from({ length: N }, (_, i) =>
      store.updateFragmentedStore(hashA, entry(hashA, `cid-${i}`, 1000 + i))
    );
    const results = await Promise.all(promises);
    expect(results.every((r) => r.written)).toBe(true);
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(Object.keys(data)).toHaveLength(1);
    expect(data[hashA].updatedAt).toBe(1000 + N - 1);
    expect(data[hashA].vaultCid).toBe(`cid-${N - 1}`);
  });

  it("clés différentes : indépendantes, toutes persistées", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    const keys = [hashA, hashB, hashC];
    const promises = keys.map((k, i) =>
      store.updateFragmentedStore(k, entry(k, `cid-${k[0]}`, 1000 + i))
    );
    const results = await Promise.all(promises);
    expect(results.every((r) => r.written)).toBe(true);
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(Object.keys(data).sort()).toEqual([hashA, hashB, hashC].sort());
  });

  it("0 chevauchement : instrumentation de la section critique via mock fs", async () => {
    // Instrumenter readFileSync et renameSync pour détecter les chevauchements.
    const state = { inside: 0, maxInside: 0 };
    vi.doMock("fs", async (orig) => {
      const real = await orig<typeof import("fs")>();
      return {
        ...real,
        default: real,
        readFileSync: (p: any, ...r: any[]) => {
          if (String(p).endsWith(FILENAME)) {
            state.inside++;
            state.maxInside = Math.max(state.maxInside, state.inside);
          }
          return (real.readFileSync as any)(p, ...r);
        },
        renameSync: (a: any, b: any, ...r: any[]) => {
          const result = (real.renameSync as any)(a, b, ...r);
          if (String(b).endsWith(FILENAME)) {
            state.inside--;
          }
          return result;
        }
      };
    });

    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");

    const N = 30;
    const keys = Array.from({ length: N }, (_, i) => String(i).repeat(64));
    await Promise.all(keys.map((k, i) =>
      store.updateFragmentedStore(k, entry(k, `cid-${i}`, 1000 + i))
    ));

    // Jamais plus d'une section critique à la fois.
    expect(state.maxInside).toBe(1);
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(Object.keys(data)).toHaveLength(N);
  });
});

describe("store — timeout réel via détenteur bloqué (F5)", () => {
  it("un détenteur bloqué provoque un vrai FragmentedStoreBusyError borné", async () => {
    const { __AsyncMutex, FragmentedStoreBusyError } = await import("./store");
    const m = new __AsyncMutex();
    const rHold = await m.acquire(5000);

    const t0 = Date.now();
    let busy = false;
    try {
      await m.acquire(300);
    } catch (e) {
      busy = e instanceof FragmentedStoreBusyError;
    }
    const elapsed = Date.now() - t0;
    rHold();

    // Le timeout a bien été atteint (pas un test vide).
    expect(busy).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(250);
    expect(elapsed).toBeLessThan(2000);
  });
});

describe("store — boucle d'événements réactive PENDANT un travail en attente (F6)", () => {
  it("mesure de lag pendant que des waiters sont réellement en file", async () => {
    const { __AsyncMutex } = await import("./store");
    const m = new __AsyncMutex();
    const rA = await m.acquire(5000);

    let last = Date.now();
    let maxLag = 0;
    const iv = setInterval(() => {
      const n = Date.now();
      maxLag = Math.max(maxLag, n - last - 10);
      last = n;
    }, 10);

    const ps = Array.from({ length: 30 }, () => m.acquire(2000).then((r) => r()));
    await sleep(400);
    rA();
    await Promise.all(ps);
    clearInterval(iv);

    expect(maxLag).toBeLessThan(60);
  });
});

describe("store — écriture atomique : temporaire unique + rename + cleanup", () => {
  it("crash pendant l'écriture : fichier original intact, temporaire nettoyé", async () => {
    const state = { crashArmed: false };
    vi.doMock("fs", async (orig) => {
      const real = await orig<typeof import("fs")>();
      return {
        ...real,
        default: real,
        writeFileSync: (p: any, data: any, ...r: any[]) => {
          if (state.crashArmed && String(p).includes(".tmp-")) {
            (real.writeFileSync as any)(p, String(data).slice(0, Math.floor(String(data).length / 2)), ...r);
            throw new Error("SIMULATED_TORN_WRITE");
          }
          return (real.writeFileSync as any)(p, data, ...r);
        }
      };
    });

    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000));
    const before = readFileSync(filePath, "utf-8");

    state.crashArmed = true;
    await expect(store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 2000)))
      .rejects.toThrow("SIMULATED_TORN_WRITE");
    state.crashArmed = false;

    expect(readFileSync(filePath, "utf-8")).toBe(before);
    const files = readdirSync(TMP_DIR);
    expect(files.filter((f) => f.includes(".tmp-"))).toHaveLength(0);
  });

  it("noms de temporaire DISTINCTS : capture les noms et vérifie l'unicité (F6)", async () => {
    const capturedNames = new Set<string>();
    vi.doMock("fs", async (orig) => {
      const real = await orig<typeof import("fs")>();
      return {
        ...real,
        default: real,
        writeFileSync: (p: any, data: any, ...r: any[]) => {
          if (String(p).includes(".tmp-")) {
            capturedNames.add(String(p));
          }
          return (real.writeFileSync as any)(p, data, ...r);
        }
      };
    });

    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");

    for (let i = 0; i < 5; i++) {
      await store.updateFragmentedStore(hashA, entry(hashA, `cid-${i}`, 1000 + i));
    }

    // F6 : un test vide passerait avec un nom constant. Ici on assert 5 noms distincts.
    expect(capturedNames.size).toBe(5);
    for (const name of capturedNames) {
      expect(name).toContain(TMP_DIR);
    }
    const files = readdirSync(TMP_DIR);
    expect(files.filter((f) => f.includes(".tmp-"))).toHaveLength(0);
  });

  it("succès nominal : aucun fichier temporaire résiduel", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000));
    const files = readdirSync(TMP_DIR);
    expect(files.filter((f) => f.includes(".tmp-"))).toHaveLength(0);
  });
});

describe("store — aucun fichier de verrou créé", () => {
  it("aucun fichier .lock ni .takeover-* dans le répertoire de stockage", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000));
    await store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 1000));
    const files = readdirSync(TMP_DIR);
    expect(files.filter((f) => f.endsWith(".lock"))).toHaveLength(0);
    expect(files.filter((f) => f.includes(".takeover-"))).toHaveLength(0);
    expect(files).toEqual([FILENAME]);
  });
});

describe("store — nettoyage de l'état du mutex", () => {
  it("après toutes les opérations, le mutex est immédiatement disponible", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    const N = 10;
    await Promise.all(Array.from({ length: N }, (_, i) =>
      store.updateFragmentedStore(hashA, entry(hashA, `cid-${i}`, 1000 + i))
    ));
    const t0 = Date.now();
    const result = await store.updateFragmentedStore(hashB, entry(hashB, "cid-B", 2000));
    const elapsed = Date.now() - t0;
    expect(result.written).toBe(true);
    expect(elapsed).toBeLessThan(100);
  });
});

describe("store — relecture sous mutex préserve les modifications externes", () => {
  it("une modification externe entre deux opérations est préservée", async () => {
    const store = await import("./store");
    writeFileSync(filePath, "{}", "utf-8");
    await store.updateFragmentedStore(hashA, entry(hashA, "cid-A", 1000));
    const data = JSON.parse(readFileSync(filePath, "utf-8"));
    data[hashB] = entry(hashB, "cid-EXTERNAL", 500);
    writeFileSync(filePath, JSON.stringify(data), "utf-8");
    await store.updateFragmentedStore(hashC, entry(hashC, "cid-C", 2000));
    const final = JSON.parse(readFileSync(filePath, "utf-8"));
    expect(final[hashA]).toBeDefined();
    expect(final[hashB]?.vaultCid).toBe("cid-EXTERNAL");
    expect(final[hashC]).toBeDefined();
  });
});
