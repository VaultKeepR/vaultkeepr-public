import { useState, useEffect, useCallback, useRef } from "react";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { generatePassword, calculatePasswordStrength } from "../lib/password";
import { addToGeneratedHistory } from "../lib/generatedPasswordHistory";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { PwnedPasswordHint } from "./PwnedPasswordHint";
import { Toggle } from "./SettingsUI";

const STRENGTH_COLORS: Record<number, string> = { 0: "s0", 1: "s1", 2: "s2", 3: "s3", 4: "s4" };

interface PasswordGeneratorFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
}

export function PasswordGeneratorField({
  value,
  onChange,
  placeholder,
  id
}: PasswordGeneratorFieldProps) {
  const { t } = useLocale();
  const { address } = useVault();
  const ph = placeholder ?? t("passwordGenerator.placeholder");
  const [showPassword, setShowPassword] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [score, setScore] = useState(0);
  const [, setStrength] = useState<{
    score: number;
    feedback: string[];
    strength: "weak" | "medium" | "strong";
  } | null>(null);

  const mountedRef = useRef(false);

  useEffect(() => {
    if (value) {
      const s = calculatePasswordStrength(value);
      setStrength(s);
      setScore(s.score);
    } else {
      setStrength(null);
      setScore(0);
    }
  }, [value]);

  const generateLive = useCallback(() => {
    const pw = generatePassword({ length, upper, lower, numbers, symbols });
    onChange(pw);
    setShowPassword(true);
  }, [length, upper, lower, numbers, symbols, onChange]);

  const handleGenerate = () => {
    const generated = generatePassword({
      length,
      upper,
      lower,
      numbers,
      symbols
    });
    onChange(generated);
    setShowPassword(true);
    addToGeneratedHistory(generated, length, [], address);
  };

  useEffect(() => {
    if (!value) generateLive();
  }, []);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    generateLive();
  }, [generateLive]);

  const scoreLabels = [
  t("generator.veryWeak"),
  t("generator.weak"),
  t("generator.fair"),
  t("generator.strong"),
  t("generator.veryStrong")];


  return (
    <div className="password-generator-wrap" style={{ marginTop: 8 }}>
      {}
      <div className="detail-field-actions" style={{ marginLeft: 0 }}>
        <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
          <input
            id={id}
            type={showPassword ? "text" : "password"}
            className={"add-input-seamless" + (!inputFocused && value && showPassword ? " text-transparent" : "")}
            placeholder={ph}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            style={{ caretColor: "var(--vk-text)" }}
            autoComplete="new-password" />
          
          {!inputFocused && value && showPassword &&
          <ColoredOverlay value={value} />
          }
        </div>
        <button
          type="button"
          className="btn-toggle"
          onClick={handleGenerate}
          title={t("passwordGenerator.generate")}
          aria-label={t("passwordGenerator.generate")}>
          
          <RefreshCw size={14} strokeWidth={2.2} />
        </button>
        <button
          type="button"
          className="btn-toggle"
          onClick={() => setShowPassword(!showPassword)}
          title={showPassword ? t("common.hide") : t("common.show")}
          aria-label={showPassword ? t("common.hide") : t("common.show")}>
          
          {showPassword ? <EyeOff size={14} strokeWidth={2} /> : <Eye size={14} strokeWidth={2} />}
        </button>
      </div>

      {}
      {value &&
      <div className="gen-v2-password-display" style={{ marginTop: 10, marginBottom: 10, padding: "14px 16px" }}>
          <div className="gen-v2-strength" style={{ marginTop: 0 }}>
            {[0, 1, 2, 3, 4].map((i) =>
          <div
            key={i}
            className={`gen-v2-strength-bar${i <= score ? ` ${STRENGTH_COLORS[score]}` : ""}`} />

          )}
          </div>
          <div className="gen-v2-strength-label">
            <span>{t("generator.strength")}</span>
            <span className={STRENGTH_COLORS[score]}>{scoreLabels[score]}</span>
          </div>
        </div>
      }

      {}
      <div className="gen-v2-password-options">
        <div className="gen-v2-option" style={{ borderBottom: "none", paddingBottom: 0 }}>
          <span className="gen-v2-option-label">{t("generator.length")}</span>
        </div>
        <div className="gen-v2-slider-wrap" style={{ padding: "6px 0 10px" }}>
          <input
            type="range"
            className="gen-v2-slider"
            min={8}
            max={64}
            value={length}
            onChange={(e) => setLength(Number(e.target.value))} />
          
          <span className="gen-v2-slider-val">{length}</span>
        </div>

        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.uppercase")}</span>
          <Toggle on={upper} onChange={setUpper} />
        </div>
        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.lowercase")}</span>
          <Toggle on={lower} onChange={setLower} />
        </div>
        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.numbers")}</span>
          <Toggle on={numbers} onChange={setNumbers} />
        </div>
        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.symbols")}</span>
          <Toggle on={symbols} onChange={setSymbols} />
        </div>
      </div>

      {value && <PwnedPasswordHint password={value} />}
    </div>);

}

function ColoredOverlay({ value }: {value: string;}) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: "flex",
        alignItems: "center",
        padding: "2px 0",
        fontSize: 14,
        fontWeight: 500,
        fontFamily: "inherit",
        lineHeight: 1.4,
        pointerEvents: "none",
        overflow: "hidden",
        whiteSpace: "nowrap"
      }}>
      
      {value.split("").map((ch, i) => {
        let color = "var(--vk-text)";
        if (/[A-Z]/.test(ch)) color = "var(--vk-accent)";else
        if (/[0-9]/.test(ch)) color = "#34d399";else
        if (/[^a-zA-Z0-9]/.test(ch)) color = "#fbbf24";
        return (
          <span key={i} style={{ color }}>{ch}</span>);

      })}
    </div>);

}