/**
 * Interpreter blacklist for agent mandates (issuance-side, fail-closed).
 *
 * A mandate names the binary that may receive a value; the resolved binary is
 * the only OS-level boundary. Delegating to an interpreter (a shell, a script
 * engine, a language runtime) would hand the value to arbitrary code, so a
 * mandate must never authorize one. The phone refuses to issue such a mandate;
 * this module is the shared, pure predicate both mobile apps rely on.
 */

/** Base names that can execute arbitrary code from arguments or stdin. */
export const AGENT_INTERPRETER_BASENAMES: readonly string[] = [
  "bash",
  "sh",
  "zsh",
  "dash",
  "ash",
  "ksh",
  "csh",
  "tcsh",
  "fish",
  "node",
  "nodejs",
  "deno",
  "bun",
  "ruby",
  "perl",
  "perl6",
  "hermes"
];

function basename(bin: string): string {
  const normalised = bin.trim().replace(/\\/g, "/");
  const leaf = normalised.slice(normalised.lastIndexOf("/") + 1);
  return leaf.replace(/\.exe$/i, "").toLowerCase();
}

/**
 * Returns the offending base name when `bin` (as written, or its resolved
 * path) is an interpreter, otherwise `null`. Matches the base name against the
 * blacklist, any `python*` runtime, and any path carrying `shell`.
 */
export function blockedInterpreterBin(bin: string): string | null {
  const base = basename(bin);
  if (base === "") return null;
  if (base.includes("shell")) return base;
  if (AGENT_INTERPRETER_BASENAMES.includes(base)) return base;
  if (/^python[0-9.]*$/.test(base)) return base;
  return null;
}

/** `true` when a mandate must refuse this binary. */
export function isInterpreterBin(bin: string): boolean {
  return blockedInterpreterBin(bin) !== null;
}

/** Raised at issuance when a selected binary is an interpreter. */
export class InterpreterBinRefusedError extends Error {
  readonly bin: string;
  constructor(bin: string) {
    super(
      `binaire interdit : « ${bin} » est un interpréteur, un mandat ne peut pas déléguer à un shell ou à un moteur de script`
    );
    this.name = "InterpreterBinRefusedError";
    this.bin = bin;
  }
}

/** Throws {@link InterpreterBinRefusedError} when `bin` is an interpreter. */
export function assertAllowedAgentBin(bin: string): void {
  if (blockedInterpreterBin(bin) !== null) {
    throw new InterpreterBinRefusedError(bin);
  }
}
