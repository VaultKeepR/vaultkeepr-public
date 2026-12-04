/**
 * Mot de passe que l'overlay de génération vient d'écrire dans cette page. Sert à proposer
 * l'enregistrement même quand le formulaire n'a pas de nom d'utilisateur. Mémoire seulement :
 * même page (ancre ignorée), 15 minutes, jamais stocké.
 */
const GENERATED_TTL_MS = 15 * 60 * 1000;

let generated: { password: string; page: string; at: number } | null = null;

function pageKey(url: string): string {
  return (url || "").split("#")[0];
}

export function markGeneratedPassword(password: string, url: string): void {
  if (!password) return;
  generated = { password, page: pageKey(url), at: Date.now() };
}

export function isGeneratedPassword(password: string, url: string): boolean {
  if (!generated || !password) return false;
  if (Date.now() - generated.at > GENERATED_TTL_MS) {
    generated = null;
    return false;
  }
  return generated.password === password && generated.page === pageKey(url);
}

export function clearGeneratedPassword(): void {
  generated = null;
}
