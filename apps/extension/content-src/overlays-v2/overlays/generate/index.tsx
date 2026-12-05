






























































































import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import { useDismissable } from "../../core/useDismissable";
import { useTimers } from "../../core/useTimers";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, focusable } from "../../core/theme";
import { generatePassword } from "../../../../../../packages/core/src/generatePassword";
import type { GeneratePasswordOptions } from "../../../../../../packages/core/src/generatePassword";
import { markGeneratedPassword } from "../../../generated-password";
import { requestClipboardClear } from "../../../clipboard-clear";
import { getPasswordStrength } from "./strength";

export type GenerateMode = "anchored" | "centered";

export interface GeneratePasswordOverlayProps {





  anchor?: HTMLElement | null;







  mode?: GenerateMode;
}

const DEFAULT_LENGTH = 20;
const MIN_LENGTH = 8;
const MAX_LENGTH = 64;
const COPIED_RESET_MS = 1500;
const FILL_CLOSE_DELAY_MS = 800;
const STRENGTH_BAR_SEGMENTS = 20;

// Champs mot de passe à remplir avec la valeur générée. Avec un <form> : tous ceux du formulaire.
// Sans <form> (inscription en blocs) : le bloc le plus proche qui contient exactement deux champs
// utilisables, le champ cliqué compris (mot de passe + confirmation). Sinon, le champ cliqué seul.
function passwordFieldsForFill(anchor: HTMLInputElement): HTMLInputElement[] {
  const usable = (inp: HTMLInputElement) =>
    inp.ownerDocument === document &&
    (inp.getAttribute("autocomplete") || "").toLowerCase() !== "current-password";
  const form = anchor.closest("form");
  if (form) {
    return Array.from(form.querySelectorAll<HTMLInputElement>('input[type="password"]')).filter(usable);
  }
  let scope: HTMLElement | null = anchor.parentElement;
  for (let depth = 0; scope && depth < 5 && scope !== document.body; depth++, scope = scope.parentElement) {
    const found = Array.from(scope.querySelectorAll<HTMLInputElement>('input[type="password"]')).filter(usable);
    if (found.length === 2 && found.includes(anchor)) return found;
  }
  return [anchor];
}

export function GeneratePasswordOverlay() {
  const { spec } = useOverlayState<GeneratePasswordOverlayProps>("generate");
  const { t } = useLocale();
  const { setTimeout: schedTimeout, clearAll } = useTimers();




  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;
  const mode: GenerateMode = spec?.props.mode ?? (anchor ? "anchored" : "centered");









  const isCentered: boolean = mode === "centered";



  const { style: positionStyle } = usePosition(anchor, { align: "below" });


  const [length, setLength] = useState<number>(DEFAULT_LENGTH);
  const [upper, setUpper] = useState<boolean>(true);
  const [lower, setLower] = useState<boolean>(true);
  const [numbers, setNumbers] = useState<boolean>(true);
  const [symbols, setSymbols] = useState<boolean>(true);


  const [password, setPassword] = useState<string>(() => {
    try {
      return generatePassword({ length: DEFAULT_LENGTH });
    } catch {
      return "";
    }
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [reveal, setReveal] = useState<boolean>(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const lengthSliderRef = useRef<HTMLInputElement | null>(null);


  const strength = useMemo(() => getPasswordStrength(password), [password]);






  const lastOptsRef = useRef<GeneratePasswordOptions | null>(null);
  useEffect(() => {
    if (!spec) return;
    const opts: GeneratePasswordOptions = { length, upper, lower, numbers, symbols };
    const last = lastOptsRef.current;
    if (
    last &&
    last.length === opts.length &&
    last.upper === opts.upper &&
    last.lower === opts.lower &&
    last.numbers === opts.numbers &&
    last.symbols === opts.symbols)
    {
      return;
    }
    lastOptsRef.current = opts;
    try {
      const next = generatePassword(opts);
      setPassword(next);



      setCopied(false);
    } catch (_err) {



    }
  }, [spec, length, upper, lower, numbers, symbols]);


  useEffect(() => {
    if (!spec) return;




    const cancel = schedTimeout(() => {
      lengthSliderRef.current?.focus();
    }, 0);
    return () => cancel();
  }, [spec, schedTimeout]);


  useEffect(() => {
    return () => {
      clearAll();
    };
  }, [clearAll]);




  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    onClose: () => overlayManager.close("generate", anchor ?? undefined)
  });











  const handleRegenerate = useCallback(() => {
    try {
      const next = generatePassword({ length, upper, lower, numbers, symbols });
      setPassword(next);
      setCopied(false);
    } catch (_err) {

    }
  }, [length, upper, lower, numbers, symbols]);

  const handleLengthChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = Number(e.target.value);
      if (!Number.isFinite(v)) return;
      setLength(Math.max(MIN_LENGTH, Math.min(MAX_LENGTH, Math.round(v))));
    },
    []
  );

  const handleCopy = useCallback(async () => {
    if (!password) return;
    let ok = false;
    try {
      if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function")
      {
        await navigator.clipboard.writeText(password);
        ok = true;
      }
    } catch (_err) {
      ok = false;
    }






    if (!ok && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = password;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "0";
        ta.style.left = "0";
        ta.style.opacity = "0";
        ta.style.pointerEvents = "none";
        document.body.appendChild(ta);
        ta.select();
        const succeeded = document.execCommand("copy");
        document.body.removeChild(ta);
        ok = succeeded;
      } catch (_err) {
        ok = false;
      }
    }
    if (ok) {
      // The password now sits in the clipboard, whichever path copied it.
      requestClipboardClear();
      setCopied(true);
      schedTimeout(() => setCopied(false), COPIED_RESET_MS);
    }
  }, [password, schedTimeout]);

  const handleFill = useCallback(() => {
    if (!anchor || isCentered) return;
    if (!(anchor instanceof HTMLInputElement) && !(anchor instanceof HTMLTextAreaElement)) {



      return;
    }













    const fieldsToFill = passwordFieldsForFill(anchor as HTMLInputElement);






    const descriptor = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    );
    let filledCount = 0;
    for (const field of fieldsToFill) {
      try {
        if (descriptor?.set) {
          descriptor.set.call(field, password);
        } else {
          field.value = password;
        }
        field.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            inputType: "insertText",
            data: password
          })
        );
        field.dispatchEvent(new Event("change", { bubbles: true }));
        filledCount++;
      } catch (_err) {


      }
    }





    if (filledCount > 0) markGeneratedPassword(password, window.location.href);
    globalThis.setTimeout(() => {
      overlayManager.close("generate");
    }, FILL_CLOSE_DELAY_MS);
  }, [anchor, isCentered, password]);

  const handleToggleReveal = useCallback(() => {
    setReveal((v) => !v);
  }, []);





  const handleSliderKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleRegenerate();
      }
    },
    [handleRegenerate]
  );

  const handleRegenerateKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleRegenerate();
      }
    },
    [handleRegenerate]
  );




  const strengthColor = useMemo(() => {
    switch (strength.level) {
      case "strong":
        return "#22c55e";
      case "medium":
        return "#f59e0b";
      default:
        return "#ef4444";
    }
  }, [strength.level]);

  if (!spec) return null;

  const close = () => overlayManager.close("generate");





  const filledCells = Math.max(
    0,
    Math.min(STRENGTH_BAR_SEGMENTS, Math.round(strength.score / 100 * STRENGTH_BAR_SEGMENTS))
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t("contentScript.generator.title")}
      aria-modal="true"
      data-vk-generate
      data-vk-generate-mode={isCentered ? "centered" : "anchored"}
      style={{
        ...positionStyle,
        pointerEvents: "auto",
        background: theme.bgGradient,
        border: `1px solid ${theme.accentBorder}`,
        borderRadius: theme.radius,
        boxShadow: theme.shadow,
        color: theme.text,
        padding: "10px 10px 8px",
        width: 320,
        maxWidth: 320,
        minWidth: 320,
        fontSize: theme.fontSize,
        fontFamily: theme.fontFamily,
        boxSizing: "border-box",
        overflow: "hidden",
        animation: isCentered ?
        "vk-overlay-pop 140ms cubic-bezier(0.16, 1, 0.3, 1)" :
        "vk-overlay-pop 140ms cubic-bezier(0.16, 1, 0.3, 1)"
      }}>
      
      <Header onClose={close} title={t("contentScript.generator.title")} />
      <StrengthRow
        password={password}
        reveal={reveal}
        strengthColor={strengthColor}
        strengthLabel={t(`contentScript.generator.strength.${strength.level}`)}
        onToggleReveal={handleToggleReveal}
        copied={copied}
        showLabel={t("contentScript.generator.show")}
        hideLabel={t("contentScript.generator.hide")}
        t={t} />
      
      <LengthRow
        length={length}
        min={MIN_LENGTH}
        max={MAX_LENGTH}
        onChange={handleLengthChange}
        onKeyDown={handleSliderKeyDown}
        sliderRef={lengthSliderRef}
        label={t("contentScript.generator.length")} />
      
      <CharsetToggles
        upper={upper}
        lower={lower}
        numbers={numbers}
        symbols={symbols}
        onUpper={setUpper}
        onLower={setLower}
        onNumbers={setNumbers}
        onSymbols={setSymbols}
        labels={{
          upper: t("contentScript.generator.uppercase"),
          lower: t("contentScript.generator.lowercase"),
          numbers: t("contentScript.generator.numbers"),
          symbols: t("contentScript.generator.symbols")
        }} />
      
      <ActionRow
        onRegenerate={handleRegenerate}
        onRegenerateKeyDown={handleRegenerateKeyDown}
        onCopy={handleCopy}
        regenerateLabel={t("contentScript.generator.regenerate")}
        copyLabel={copied ? t("contentScript.generator.copied") : t("contentScript.generator.copy")}
        copied={copied} />
      
      <FillButton
        onClick={handleFill}
        disabled={isCentered || !anchor}
        label={t("contentScript.generator.fill")}
        disabledTooltip={t("contentScript.generator.noFocusedField")} />
      
    </div>);

}






interface HeaderProps {
  title: string;
  onClose: () => void;
}

function Header({ title, onClose }: HeaderProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "2px 4px 8px",
        minWidth: 0,
        borderBottom: `1px solid ${theme.border}`
      }}>
      
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          background: accentGradient,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          boxShadow: theme.accentGlow
        }}
        aria-hidden>
        
        <svg
          width="11"
          height="11"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round">
          
          {}
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      </div>
      <h2
        style={{
          flex: 1,
          minWidth: 0,
          margin: 0,
          fontSize: 12,
          fontWeight: 600,
          color: theme.text,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap"
        }}>
        
        {title}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        data-vk-generate-close
        style={{
          background: "transparent",
          border: "none",
          color: theme.textMuted,
          cursor: "pointer",
          padding: 4,
          lineHeight: 1,
          flexShrink: 0,
          borderRadius: 4
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = focusable.outline;
          e.currentTarget.style.boxShadow = focusable.boxShadow;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "none";
          e.currentTarget.style.boxShadow = "none";
        }}>
        
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden>
          
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>);

}

interface StrengthRowProps {
  password: string;
  reveal: boolean;
  strengthColor: string;
  strengthLabel: string;
  onToggleReveal: () => void;
  copied: boolean;
  showLabel: string;
  hideLabel: string;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function StrengthRow({
  password,
  reveal,
  strengthColor,
  strengthLabel,
  onToggleReveal,
  showLabel,
  hideLabel,
  t
}: StrengthRowProps) {
  return (
    <div style={{ marginTop: 8, minWidth: 0 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minWidth: 0
        }}>
        
        <div
          aria-hidden
          data-vk-generate-bar
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            background: "rgba(255,255,255,0.08)",
            overflow: "hidden",
            minWidth: 0
          }}>
          
          <div
            data-vk-generate-bar-fill
            style={{
              width: "100%",
              height: "100%",
              transformOrigin: "left center",
              transform: `scaleX(${password ? 1 : 0})`,
              background: strengthColor,
              transition: "transform 160ms ease, background 160ms ease"
            }} />
          
        </div>
        <span
          data-vk-generate-strength
          aria-live="polite"
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: strengthColor,
            flexShrink: 0
          }}>
          
          {strengthLabel}
        </span>
        <button
          type="button"
          onClick={onToggleReveal}
          aria-label={reveal ? hideLabel : showLabel}
          aria-pressed={reveal}
          data-vk-generate-reveal
          title={reveal ? hideLabel : showLabel}
          style={{
            background: "transparent",
            border: `1px solid ${theme.border}`,
            color: theme.textMuted,
            cursor: "pointer",
            padding: "2px 6px",
            borderRadius: 4,
            fontSize: 11,
            lineHeight: 1,
            flexShrink: 0
          }}
          onFocus={(e) => {
            e.currentTarget.style.outline = focusable.outline;
            e.currentTarget.style.boxShadow = focusable.boxShadow;
          }}
          onBlur={(e) => {
            e.currentTarget.style.outline = "none";
            e.currentTarget.style.boxShadow = "none";
          }}>
          
          <span aria-hidden>{reveal ? "🙈" : "👁"}</span>
        </button>
      </div>
      <input
        type={reveal ? "text" : "password"}
        value={password}
        readOnly
        data-vk-generate-preview
        aria-label={t("contentScript.generator.generatedPassword")}
        style={{
          display: "block",
          width: "100%",
          marginTop: 6,
          background: "rgba(0,0,0,0.35)",
          color: theme.text,
          border: `1px solid ${theme.border}`,
          borderRadius: 6,
          padding: "6px 8px",
          fontSize: 12,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          letterSpacing: "0.02em",
          boxSizing: "border-box",
          minWidth: 0
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = focusable.outline;
          e.currentTarget.style.boxShadow = focusable.boxShadow;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "none";
          e.currentTarget.style.boxShadow = "none";
        }} />
      
    </div>);

}

interface LengthRowProps {
  length: number;
  min: number;
  max: number;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  sliderRef: React.RefObject<HTMLInputElement | null>;
  label: string;
}

function LengthRow({
  length,
  min,
  max,
  onChange,
  onKeyDown,
  sliderRef,
  label
}: LengthRowProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginTop: 10,
        minWidth: 0
      }}>
      
      <label
        htmlFor="vk-generate-length"
        style={{
          fontSize: 11,
          color: theme.textMuted,
          flexShrink: 0,
          minWidth: 50
        }}>
        
        {label}
      </label>
      <input
        ref={sliderRef}
        id="vk-generate-length"
        type="range"
        min={min}
        max={max}
        step={1}
        value={length}
        onChange={onChange}
        onKeyDown={onKeyDown}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={length}
        aria-label={label}
        data-vk-generate-length
        style={{
          flex: 1,
          minWidth: 0,
          accentColor: theme.accent
        }} />
      
      <span
        data-vk-generate-length-value
        aria-hidden
        style={{
          fontSize: 11,
          fontVariantNumeric: "tabular-nums",
          color: theme.text,
          flexShrink: 0,
          minWidth: 24,
          textAlign: "right"
        }}>
        
        {length}
      </span>
    </div>);

}

interface CharsetTogglesProps {
  upper: boolean;
  lower: boolean;
  numbers: boolean;
  symbols: boolean;
  onUpper: (v: boolean) => void;
  onLower: (v: boolean) => void;
  onNumbers: (v: boolean) => void;
  onSymbols: (v: boolean) => void;
  labels: {
    upper: string;
    lower: string;
    numbers: string;
    symbols: string;
  };
}

function CharsetToggles({
  upper,
  lower,
  numbers,
  symbols,
  onUpper,
  onLower,
  onNumbers,
  onSymbols,
  labels
}: CharsetTogglesProps) {
  const itemStyle: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "2px 0",
    fontSize: 11,
    color: theme.text,
    cursor: "pointer",
    userSelect: "none",
    minWidth: 0
  };
  return (
    <div
      style={{
        marginTop: 8,
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "2px 8px",
        minWidth: 0
      }}>
      
      <label style={itemStyle}>
        <input
          type="checkbox"
          checked={upper}
          onChange={(e) => onUpper(e.target.checked)}
          data-vk-generate-toggle="upper"
          style={{ accentColor: theme.accent, flexShrink: 0 }} />
        
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {labels.upper}
        </span>
      </label>
      <label style={itemStyle}>
        <input
          type="checkbox"
          checked={lower}
          onChange={(e) => onLower(e.target.checked)}
          data-vk-generate-toggle="lower"
          style={{ accentColor: theme.accent, flexShrink: 0 }} />
        
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {labels.lower}
        </span>
      </label>
      <label style={itemStyle}>
        <input
          type="checkbox"
          checked={numbers}
          onChange={(e) => onNumbers(e.target.checked)}
          data-vk-generate-toggle="numbers"
          style={{ accentColor: theme.accent, flexShrink: 0 }} />
        
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {labels.numbers}
        </span>
      </label>
      <label style={itemStyle}>
        <input
          type="checkbox"
          checked={symbols}
          onChange={(e) => onSymbols(e.target.checked)}
          data-vk-generate-toggle="symbols"
          style={{ accentColor: theme.accent, flexShrink: 0 }} />
        
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {labels.symbols}
        </span>
      </label>
    </div>);

}

interface ActionRowProps {
  onRegenerate: () => void;
  onRegenerateKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
  onCopy: () => void;
  regenerateLabel: string;
  copyLabel: string;
  copied: boolean;
}

function ActionRow({
  onRegenerate,
  onRegenerateKeyDown,
  onCopy,
  regenerateLabel,
  copyLabel,
  copied
}: ActionRowProps) {
  const baseBtnStyle: CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: "6px 8px",
    borderRadius: 6,
    fontSize: 11,
    fontWeight: 600,
    cursor: "pointer",
    minWidth: 0,
    boxSizing: "border-box",
    overflow: "hidden",
    whiteSpace: "nowrap",
    transition: "background 120ms, border-color 120ms"
  };
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 6,
        marginTop: 10,
        minWidth: 0
      }}>
      
      <button
        type="button"
        onClick={onRegenerate}
        onKeyDown={onRegenerateKeyDown}
        data-vk-generate-regenerate
        aria-label={regenerateLabel}
        title={regenerateLabel}
        style={{
          ...baseBtnStyle,
          background: "rgba(255,255,255,0.05)",
          color: theme.text,
          border: `1px solid ${theme.border}`
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = focusable.outline;
          e.currentTarget.style.boxShadow = focusable.boxShadow;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "none";
          e.currentTarget.style.boxShadow = "none";
        }}>
        
        <span aria-hidden style={{ flexShrink: 0 }}>↻</span>
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0
          }}>
          
          {regenerateLabel}
        </span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        data-vk-generate-copy
        data-vk-generate-copied={copied ? "1" : "0"}
        aria-label={copyLabel}
        title={copyLabel}
        style={{
          ...baseBtnStyle,
          background: copied ?
          "rgba(34, 197, 94, 0.18)" :
          "rgba(255,255,255,0.05)",
          color: copied ? "#86efac" : theme.text,
          border: `1px solid ${copied ? "rgba(34,197,94,0.45)" : theme.border}`
        }}
        onFocus={(e) => {
          e.currentTarget.style.outline = focusable.outline;
          e.currentTarget.style.boxShadow = focusable.boxShadow;
        }}
        onBlur={(e) => {
          e.currentTarget.style.outline = "none";
          e.currentTarget.style.boxShadow = "none";
        }}>
        
        <span aria-hidden style={{ flexShrink: 0 }}>{copied ? "✓" : "📋"}</span>
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            minWidth: 0
          }}>
          
          {copyLabel}
        </span>
      </button>
    </div>);

}

interface FillButtonProps {
  onClick: () => void;
  disabled: boolean;
  label: string;
  disabledTooltip: string;
}

function FillButton({ onClick, disabled, label, disabledTooltip }: FillButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-vk-generate-fill
      title={disabled ? disabledTooltip : label}
      aria-label={label}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        width: "100%",
        marginTop: 6,
        padding: "7px 10px",
        background: disabled ?
        "rgba(255,255,255,0.04)" :
        "linear-gradient(145deg,#fbbf24,#d97706)",
        color: disabled ? theme.textMuted : "#0f172a",
        border: `1px solid ${disabled ? theme.border : "transparent"}`,
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
        minWidth: 0,
        boxSizing: "border-box",
        overflow: "hidden",
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
        transition: "background 120ms, color 120ms"
      }}
      onFocus={(e) => {
        e.currentTarget.style.outline = focusable.outline;
        e.currentTarget.style.boxShadow = focusable.boxShadow;
      }}
      onBlur={(e) => {
        e.currentTarget.style.outline = "none";
        e.currentTarget.style.boxShadow = "none";
      }}>
      
      <span aria-hidden style={{ flexShrink: 0 }}>⌨</span>
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          minWidth: 0
        }}>
        
        {label}
      </span>
    </button>);

}