"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { generatePassword } from "@vaultkeepr/core";
import { Button, Checkbox, Input, useToasts } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";
import { scheduleDefaultClipboardClear } from "./useCopyFlash";

const MIN_LENGTH = 12;
const MAX_LENGTH = 64;
const DEFAULT_LENGTH = 20;

interface PasswordGeneratorFieldProps {
  value: string;
  onChange(value: string): void;
  onGenerated?(value: string): void;
  id?: string;
  testId?: string;
}

export function PasswordGeneratorField({
  value,
  onChange,
  onGenerated,
  id,
  testId
}: PasswordGeneratorFieldProps) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const [length, setLength] = useState(DEFAULT_LENGTH);
  const [upper, setUpper] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(false);
  const generateRef = useRef<((withLength: number, withUpper: boolean, withSymbols: boolean) => void) | undefined>(
    undefined
  );

  const generate = useCallback(
    (withLength: number, withUpper: boolean, withSymbols: boolean) => {
      const next = generatePassword({ length: withLength, upper: withUpper, symbols: withSymbols });
      onChange(next);
      onGenerated?.(next);
    },
    [onChange, onGenerated]
  );

  generateRef.current = generate;

  useEffect(() => {
    if (mountedRef.current) return;
    mountedRef.current = true;
    if (!value) generateRef.current?.(DEFAULT_LENGTH, true, true);
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      scheduleDefaultClipboardClear();
      setCopied(true);
      push(t("copied"), "success");
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      push(t("copyFailed"), "danger");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          id={id}
          type="password"
          data-testid={testId}
          autoComplete="new-password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 font-mono"
        />
        <Button
          type="button"
          data-testid="form-generate"
          onClick={() => generate(length, upper, symbols)}
          variant="secondary"
          className="shrink-0 px-3"
        >
          {t("generate")}
        </Button>
        <Button type="button" onClick={handleCopy} variant="secondary" className="shrink-0 px-3">
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-vk-muted">
        <label className="flex min-w-44 flex-1 items-center gap-2">
          {t("length")}
          <input
            type="range"
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
            className="flex-1 accent-vk-accent"
          />
          <span className="font-mono text-vk-text">{length}</span>
        </label>
        <Checkbox checked={upper} onChange={setUpper} label={t("uppercase")} />
        <Checkbox checked={symbols} onChange={setSymbols} label={t("symbols")} />
      </div>
    </div>
  );
}
