"use client";

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { estimatePasswordEntropy, generatePassphrase, generatePassword } from "@vaultkeepr/core";
import { Button, Input } from "@vaultkeepr/ui";
import {
  GEN_HISTORY_MAX,
  clearGenHistory,
  pushHistory,
  type GenHistoryItem
} from "@/lib/vault-web/genHistory";
import { useVaultLocale } from "../i18n";
import { scheduleDefaultClipboardClear } from "./useCopyFlash";

type GeneratorMode = "password" | "passphrase";

const MIN_LENGTH = 12;
const MAX_LENGTH = 64;
const MIN_WORDS = 3;
const MAX_WORDS = 10;

interface GeneratorPanelProps {
  // History lives in ToolsPanel so tab switches keep it; it stays memory-only.
  history: GenHistoryItem[];
  setHistory: Dispatch<SetStateAction<GenHistoryItem[]>>;
}

export function GeneratorPanel({ history, setHistory }: GeneratorPanelProps) {
  const { t } = useVaultLocale();
  const [mode, setMode] = useState<GeneratorMode>("password");
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [wordCount, setWordCount] = useState(5);
  const [capitalize, setCapitalize] = useState(false);
  const [current, setCurrent] = useState(() => generatePassword({ length: 20 }));
  const [copied, setCopied] = useState(false);

  const entropy = useMemo(() => estimatePasswordEntropy(current), [current]);

  useEffect(() => {
    // Memory-only history; clearGenHistory purges legacy persisted passwords
    // written by older versions.
    clearGenHistory();
    const wipe = () => {
      clearGenHistory();
      setHistory([]);
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") wipe();
    };
    window.addEventListener("pagehide", wipe);
    window.addEventListener("beforeunload", wipe);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", wipe);
      window.removeEventListener("beforeunload", wipe);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, []);

  const handleGenerate = useCallback(() => {
    const next =
      mode === "password"
        ? generatePassword({ length, upper, numbers: digits, symbols })
        : generatePassphrase({ wordCount, capitalize });
    setCurrent(next);
    setHistory((prev) => pushHistory(prev, next, Date.now(), GEN_HISTORY_MAX));
  }, [mode, length, upper, digits, symbols, wordCount, capitalize]);

  const handleCopy = () => {
    if (!navigator.clipboard) return;
    navigator.clipboard
      .writeText(current)
      .then(() => {
        scheduleDefaultClipboardClear();
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined);
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-vk-text">{t("generatorTitle")}</h2>
      <div className="flex gap-1">
        <Button
          type="button"
          onClick={() => setMode("password")}
          variant={mode === "password" ? "default" : "outline"}
          size="sm"
          className={mode === "password" ? "flex-1" : "flex-1 text-vk-muted hover:text-vk-text"}
        >
          {t("passwordMode")}
        </Button>
        <Button
          type="button"
          onClick={() => setMode("passphrase")}
          variant={mode === "passphrase" ? "default" : "outline"}
          size="sm"
          className={mode === "passphrase" ? "flex-1" : "flex-1 text-vk-muted hover:text-vk-text"}
        >
          {t("passphraseMode")}
        </Button>
      </div>
      {mode === "password" ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-vk-muted">
            <span>{t("length")}</span>
            <span className="font-mono text-vk-text">{length}</span>
          </div>
          <input
            type="range"
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            className="accent-vk-accent"
          />
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-xs text-vk-muted">
              <input
                type="checkbox"
                checked={upper}
                onChange={(e) => setUpper(e.target.checked)}
                className="accent-vk-accent"
              />
              {t("uppercase")}
            </label>
            <label className="flex items-center gap-2 text-xs text-vk-muted">
              <input
                type="checkbox"
                checked={digits}
                onChange={(e) => setDigits(e.target.checked)}
                className="accent-vk-accent"
              />
              {t("digits")}
            </label>
            <label className="flex items-center gap-2 text-xs text-vk-muted">
              <input
                type="checkbox"
                checked={symbols}
                onChange={(e) => setSymbols(e.target.checked)}
                className="accent-vk-accent"
              />
              {t("symbols")}
            </label>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-vk-muted">
            <span>{t("wordCount")}</span>
            <span className="font-mono text-vk-text">{wordCount}</span>
          </div>
          <input
            type="range"
            min={MIN_WORDS}
            max={MAX_WORDS}
            value={wordCount}
            onChange={(e) => setWordCount(Number(e.target.value))}
            className="accent-vk-accent"
          />
          <label className="flex items-center gap-2 text-xs text-vk-muted">
            <input
              type="checkbox"
              checked={capitalize}
              onChange={(e) => setCapitalize(e.target.checked)}
              className="accent-vk-accent"
            />
            {t("capitalize")}
          </label>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Input
          type="text"
          readOnly
          value={current}
          data-testid="generated-password"
          onFocus={(e) => e.target.select()}
          className="px-3 py-2 font-mono"
        />
        <div className="flex gap-2">
          <Button variant="accent-ink"
            type="button"
            onClick={handleGenerate}
            data-testid="regenerate-password"
            className="flex-1"
          >
            {t("generate")}
          </Button>
          <Button type="button" onClick={handleCopy} variant="secondary">
            {copied ? t("copied") : t("copy")}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-1 text-xs text-vk-muted">
        <span>
          {t("entropyLabel")}:{" "}
          <span className="font-mono text-vk-text">{entropy.effectiveBits}</span> bits
        </span>
        <span>
          <span className="font-mono text-vk-text">{entropy.strength}</span>
          {" - "}
          {entropy.crackTimeDisplay}
        </span>
      </div>
      {history.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-vk-muted">{t("recentTitle")}</span>
          <ul data-testid="gen-history-list" className="flex flex-col gap-1">
            {history.map((item, index) => (
              <li
                key={`${item.createdAt}-${item.password}`}
                data-testid={`gen-history-item-${index}`}
                className="truncate font-mono text-xs text-vk-muted"
              >
                {item.password}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
