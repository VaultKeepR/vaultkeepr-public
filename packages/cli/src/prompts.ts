import type { Readable, Writable } from "node:stream";
import {
  confirm as clackConfirm,
  intro as clackIntro,
  isCancel,
  log as clackLog,
  multiselect as clackMultiselect,
  outro as clackOutro,
  password as clackPassword,
  select as clackSelect,
  spinner as clackSpinner,
  text as clackText
} from "@clack/prompts";
import { ask, type AskOptions, type CliIO } from "./ui";

export class PromptCancelledError extends Error {
  constructor() {
    super("cancelled");
    this.name = "PromptCancelledError";
  }
}

export interface PromptChoice<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export interface PromptSpinner {
  start(message?: string): void;
  stop(message?: string): void;
  error(message?: string): void;
}

/**
 * The prompt surface the commands use. Two implementations: `clackPrompter`
 * (arrow-key selects, masked secrets, spinners, framed intro/outro) and
 * `plainPrompter` (readline, no ANSI, no menu) for piped stdin and tests.
 */
export interface Prompter {
  readonly interactive: boolean;
  intro(title: string): void;
  outro(message: string): void;
  text(options: { message: string; placeholder?: string; defaultValue?: string }): Promise<string>;
  /**
   * Yes/no confirmation. `initialValue` is the answer a bare Enter gives
   * (default `false`): a destructive or overriding choice is never the default.
   */
  confirm(options: { message: string; initialValue?: boolean }): Promise<boolean>;
  secret(options: { message: string }): Promise<string>;
  select<T extends string>(options: {
    message: string;
    choices: PromptChoice<T>[];
    initialValue?: T;
  }): Promise<T | null>;
  /**
   * Multiple-choice list (space to toggle, `a` for all). `initialValues`
   * pre-checks the entries the caller suggests; `null` means cancelled.
   */
  multiselect<T extends string>(options: {
    message: string;
    choices: PromptChoice<T>[];
    initialValues?: T[];
    required?: boolean;
  }): Promise<T[] | null>;
  spinner(): PromptSpinner;
  info(message: string): void;
  success(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

/** @clack/prompts backed prompter, used when stdin and stdout are a TTY. */
export function clackPrompter(
  overrides: { input?: NodeJS.ReadStream; output?: NodeJS.WritableStream } = {}
): Prompter {
  const input = (overrides.input ?? process.stdin) as unknown as Readable;
  const output = (overrides.output ?? process.stdout) as unknown as Writable;
  const common = { input, output };

  return {
    interactive: true,
    intro: (title) => clackIntro(title, common),
    outro: (message) => clackOutro(message, common),
    async text({ message, placeholder, defaultValue }) {
      const value = await clackText({ message, placeholder, defaultValue, ...common });
      if (isCancel(value)) throw new PromptCancelledError();
      return String(value ?? "").trim();
    },
    async secret({ message }) {
      const value = await clackPassword({ message, ...common });
      if (isCancel(value)) throw new PromptCancelledError();
      return String(value ?? "").trim();
    },
    async confirm({ message, initialValue }) {
      const value = await clackConfirm({
        message,
        ...(initialValue === undefined ? {} : { initialValue }),
        ...common
      });
      if (isCancel(value)) throw new PromptCancelledError();
      return value === true;
    },
    async select<T extends string>({
      message,
      choices,
      initialValue
    }: {
      message: string;
      choices: PromptChoice<T>[];
      initialValue?: T;
    }): Promise<T | null> {
      const value = await clackSelect<string>({
        message,
        options: choices.map((choice) => ({
          value: choice.value,
          label: choice.label,
          ...(choice.hint === undefined ? {} : { hint: choice.hint })
        })),
        ...(initialValue === undefined ? {} : { initialValue }),
        ...common
      });
      if (isCancel(value)) return null;
      return value as T;
    },
    async multiselect<T extends string>({
      message,
      choices,
      initialValues,
      required
    }: {
      message: string;
      choices: PromptChoice<T>[];
      initialValues?: T[];
      required?: boolean;
    }): Promise<T[] | null> {
      const value = await clackMultiselect<string>({
        message,
        options: choices.map((choice) => ({
          value: choice.value,
          label: choice.label,
          ...(choice.hint === undefined ? {} : { hint: choice.hint })
        })),
        ...(initialValues === undefined ? {} : { initialValues }),
        ...(required === undefined ? {} : { required }),
        ...common
      });
      if (isCancel(value)) return null;
      return value as T[];
    },
    spinner() {
      const spin = clackSpinner({ output });
      return {
        start: (message?: string) => spin.start(message),
        stop: (message?: string) => spin.stop(message),
        error: (message?: string) => spin.error(message)
      };
    },
    info: (message) => clackLog.info(message, common),
    success: (message) => clackLog.success(message, common),
    warn: (message) => clackLog.warn(message, common),
    error: (message) => clackLog.error(message, common)
  };
}

/**
 * Readline backed prompter: no ANSI, no frames, no menu. Used for piped stdin
 * (scripts, CI) and by tests, which inject their own `askFn`.
 */
export function plainPrompter(
  io: CliIO,
  askFn: (question: string, options?: AskOptions) => Promise<string> = ask
): Prompter {
  return {
    interactive: false,
    intro: () => {},
    outro: () => {},
    async text({ message }) {
      return (await askFn(`${message} : `)).trim();
    },
    async secret({ message }) {
      return (await askFn(`${message} : `, { secret: true })).trim();
    },
    async confirm({ message, initialValue }) {
      const hint = initialValue === true ? "[Y/n]" : "[y/N]";
      const answer = (await askFn(`${message} ${hint} : `)).trim().toLowerCase();
      if (answer === "") return initialValue === true;
      return answer === "y" || answer === "yes";
    },
    async select() {
      // No interactive menu without a TTY: callers fall back to their flags.
      return null;
    },
    async multiselect() {
      // Same contract as `select`: the interactive-only features are refused.
      return null;
    },
    spinner() {
      return { start: () => {}, stop: () => {}, error: () => {} };
    },
    info: (message) => io.out(`${message}\n`),
    success: (message) => io.out(`${message}\n`),
    warn: (message) => io.err(`${message}\n`),
    error: (message) => io.err(`${message}\n`)
  };
}

/** True when a real interactive session can be offered (both ends are a TTY). */
export function interactiveTTY(): boolean {
  return Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
}