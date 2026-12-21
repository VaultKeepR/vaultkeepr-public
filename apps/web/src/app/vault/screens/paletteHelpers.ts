import type { FolderNode, VaultEntry } from "@vaultkeepr/core";

export type CommandGroup = "entries" | "folders" | "actions";

export interface Command {
  id: string;
  group: CommandGroup;
  label: string;
  hint?: string;
  run(): void;
}

export interface PaletteAction {
  id: string;
  label: string;
  run(): void;
}

export interface BuildCommandsInput {
  entries: VaultEntry[];
  folders: FolderNode[];
  actions: PaletteAction[];
  onSelectEntry(id: string): void;
  onSelectFolder(id: string): void;
}

const GROUP_ORDER: CommandGroup[] = ["entries", "folders", "actions"];

const CONTIGUOUS_BASE = 200;
const DISJOINT_BASE = 40;
const WORD_START_BONUS_CONTIGUOUS = 20;
const WORD_START_BONUS_DISJOINT = 10;
const HINT_PENALTY = 10;

function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function isAlphaNum(char: string | undefined): boolean {
  if (!char) return false;
  return /[a-z0-9]/.test(char);
}

export function fuzzyScore(query: string, text: string): number {
  const q = fold(query);
  const t = fold(text);
  if (!q) return 0;
  const contiguous = t.indexOf(q);
  if (contiguous >= 0) {
    const wordStart = contiguous === 0 || !isAlphaNum(t[contiguous - 1]);
    return CONTIGUOUS_BASE - contiguous + (wordStart ? WORD_START_BONUS_CONTIGUOUS : 0);
  }
  let from = 0;
  let gaps = 0;
  let firstWordStart = false;
  for (let qi = 0; qi < q.length; qi++) {
    const found = t.indexOf(q[qi], from);
    if (found < 0) return -1;
    if (qi === 0) firstWordStart = found === 0 || !isAlphaNum(t[found - 1]);
    gaps += found - from;
    from = found + 1;
  }
  return Math.max(
    DISJOINT_BASE - gaps + (firstWordStart ? WORD_START_BONUS_DISJOINT : 0),
    1
  );
}

export function buildCommands({
  entries,
  folders,
  actions,
  onSelectEntry,
  onSelectFolder
}: BuildCommandsInput): Command[] {
  return [
    ...entries.map((entry) => ({
      id: `entry-${entry.id}`,
      group: "entries" as const,
      label: entry.title || entry.username,
      hint: entry.title ? entry.username : undefined,
      run: () => onSelectEntry(entry.id)
    })),
    ...folders.map((node) => ({
      id: `folder-${node.id}`,
      group: "folders" as const,
      label: node.name,
      hint: undefined,
      run: () => onSelectFolder(node.id)
    })),
    ...actions.map((action) => ({
      id: action.id,
      group: "actions" as const,
      label: action.label,
      hint: undefined,
      run: action.run
    }))
  ];
}

export function filterCommands(commands: Command[], query = "", limit = 12): Command[] {
  if (!query.trim()) return commands.slice(0, limit);
  const scored = commands
    .map((command, index) => {
      const labelScore = fuzzyScore(query, command.label);
      const hintScore = command.hint ? fuzzyScore(query, command.hint) - HINT_PENALTY : -1;
      return { command, index, score: Math.max(labelScore, hintScore) };
    })
    .filter((row) => row.score >= 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        GROUP_ORDER.indexOf(a.command.group) - GROUP_ORDER.indexOf(b.command.group) ||
        a.index - b.index
    )
    .slice(0, limit);
  return scored.map((row) => row.command);
}
