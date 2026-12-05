import { useState, useEffect, useCallback } from "react";
import { Copy, Trash2, Clock, ChevronLeft, RefreshCw, Eye, EyeOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { generatePassword, generatePassphrase } from "../lib/password";
import {
  addToGeneratedHistory,
  getGeneratedHistory,
  clearGeneratedHistory,
  type GeneratedPasswordItem } from
"../lib/generatedPasswordHistory";
import { useLocale } from "../context/LocaleContext";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useVault } from "../context/VaultContext";
import { PwnedPasswordHint } from "./PwnedPasswordHint";
import { ColoredPassword } from "./ColoredPassword";
import { ConfirmDialog } from "./ConfirmDialog";
import { Toggle } from "./SettingsUI";


let zxcvbnFn: ((pw: string) => {score: number;}) | null = null;
async function loadZxcvbn() {
  if (zxcvbnFn) return zxcvbnFn;
  try {
    const { zxcvbn, zxcvbnOptions } = await import("@zxcvbn-ts/core");
    const common = await import("@zxcvbn-ts/language-common");
    const en = await import("@zxcvbn-ts/language-en");
    zxcvbnOptions.setOptions({ translations: en.translations, graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary } });
    zxcvbnFn = zxcvbn;
    return zxcvbnFn;
  } catch {

    return null;
  }
}

const STRENGTH_COLORS: Record<number, string> = { 0: "s0", 1: "s1", 2: "s2", 3: "s3", 4: "s4" };



function useStrength(password: string) {
  const [score, setScore] = useState(0);
  useEffect(() => {
    if (!password) {setScore(0);return;}
    loadZxcvbn().then((fn) => {
      if (fn) setScore(fn(password).score);else
      {

        const len = password.length;
        const types = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(password)).length;
        setScore(Math.min(4, Math.floor((len >= 20 ? 2 : len >= 12 ? 1 : 0) + types * 0.75)));
      }
    });
  }, [password]);
  return score;
}

interface GeneratorPanelProps {
  onClose: () => void;
}

export function GeneratorPanel({ onClose }: GeneratorPanelProps) {
  const { t } = useLocale();
  const { address } = useVault();
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [generated, setGenerated] = useState("");
  const [history, setHistory] = useState<GeneratedPasswordItem[]>([]);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [mode, setMode] = useState<"password" | "passphrase">("password");
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState("-");
  const [capitalize, setCapitalize] = useState(false);

  const score = useStrength(generated);

  const loadHistory = useCallback(() => {
    getGeneratedHistory(address).then(setHistory);
  }, [address]);

  useEffect(() => {loadHistory();}, [loadHistory]);


  const regenerateLive = useCallback(() => {
    if (mode === "passphrase") {
      const pw = generatePassphrase({ wordCount, separator, capitalize });
      setGenerated(pw);
    } else {
      const pw = generatePassword({ length, upper, lower, numbers, symbols });
      setGenerated(pw);
    }
  }, [mode, length, upper, lower, numbers, symbols, wordCount, separator, capitalize]);


  const handleGenerate = useCallback(() => {
    let pw: string;
    if (mode === "passphrase") {
      pw = generatePassphrase({ wordCount, separator, capitalize });
    } else {
      pw = generatePassword({ length, upper, lower, numbers, symbols });
    }
    setGenerated(pw);
    const charsets: string[] = [];
    if (mode === "password") {
      if (upper) charsets.push("A-Z");
      if (lower) charsets.push("a-z");
      if (numbers) charsets.push("0-9");
      if (symbols) charsets.push("!@#");
    } else {
      charsets.push(`${wordCount} words`);
    }
    addToGeneratedHistory(pw, mode === "passphrase" ? wordCount : length, charsets, address).then(loadHistory);
  }, [mode, length, upper, lower, numbers, symbols, wordCount, separator, capitalize, loadHistory, address]);


  useEffect(() => {regenerateLive();}, [regenerateLive]);
  const doClearHistory = () => {
    clearGeneratedHistory(address).then(() => {
      setHistory([]);
      setConfirmClearOpen(false);
    });
  };

  const formatDate = (ts: number) => {
    const diff = Date.now() - ts;
    if (diff < 60000) return t("generator.justNow");
    if (diff < 3600000) return t("generator.minutesAgo").replace("{n}", String(Math.floor(diff / 60000)));
    if (diff < 86400000) return t("generator.hoursAgo").replace("{n}", String(Math.floor(diff / 3600000)));
    return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  const scoreLabels = [
  t("generator.veryWeak"),
  t("generator.weak"),
  t("generator.fair"),
  t("generator.strong"),
  t("generator.veryStrong")];


  return (
    <motion.div
      className="generator-panel"
      initial={{ opacity: 0, scale: 0.96, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 12 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
      
      {}
      <div className="generator-panel-header">
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t("common.back")} style={{ marginRight: 4 }}>
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <span style={{ fontWeight: 600, fontSize: 16 }}>{t("generator.title")}</span>
      </div>

      <div className="gen-v2-body">
        {}
        <div className="gen-v2-password-display">
          <div className="gen-v2-password-text">
            <ColoredPassword text={generated} />
          </div>
          <div className="gen-v2-strength">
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

        {generated && <PwnedPasswordHint password={generated} />}

        {}
        <div className="gen-v2-mode-toggle" style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          <button
            type="button"
            className={`gen-v2-mode-btn${mode === "password" ? " active" : ""}`}
            onClick={() => setMode("password")}
            style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: `1px solid ${mode === "password" ? "var(--vk-accent)" : "var(--vk-border)"}`, background: mode === "password" ? "var(--vk-accent-soft)" : "transparent", color: mode === "password" ? "var(--vk-accent)" : "var(--vk-text-muted)", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
            {t("generator.passwordMode")}</button>
          <button
            type="button"
            className={`gen-v2-mode-btn${mode === "passphrase" ? " active" : ""}`}
            onClick={() => setMode("passphrase")}
            style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: `1px solid ${mode === "passphrase" ? "var(--vk-accent)" : "var(--vk-border)"}`, background: mode === "passphrase" ? "var(--vk-accent-soft)" : "transparent", color: mode === "passphrase" ? "var(--vk-accent)" : "var(--vk-text-muted)", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
            {t("generator.passphraseMode")}</button>
        </div>

        {mode === "password" &&
        <>
        {}
        <div className="gen-v2-option" style={{ borderBottom: "none", paddingBottom: 0 }}>
          <span className="gen-v2-option-label">{t("generator.length")}</span>
        </div>
        <div className="gen-v2-slider-wrap">
          <input
              type="range"
              className="gen-v2-slider"
              min={8}
              max={64}
              value={length}
              onChange={(e) => setLength(Number(e.target.value))} />
            
          <span className="gen-v2-slider-val">{length}</span>
        </div>

        {}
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
        </>
        }

        {mode === "passphrase" &&
        <>
        {}
        <div className="gen-v2-option" style={{ borderBottom: "none", paddingBottom: 0 }}>
          <span className="gen-v2-option-label">{t("generator.wordCount")}</span>
        </div>
        <div className="gen-v2-slider-wrap">
          <input
              type="range"
              className="gen-v2-slider"
              min={3}
              max={10}
              value={wordCount}
              onChange={(e) => setWordCount(Number(e.target.value))} />
            
          <span className="gen-v2-slider-val">{wordCount}</span>
        </div>
        {}
        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.separator")}</span>
          <div style={{ display: "flex", gap: 4 }}>
            {["-", ".", "_", " "].map((sep) =>
              <button
                key={sep}
                type="button"
                style={{ padding: "4px 10px", borderRadius: 6, border: `1px solid ${separator === sep ? "var(--vk-accent)" : "var(--vk-border)"}`, background: separator === sep ? "var(--vk-accent-soft)" : "transparent", color: separator === sep ? "var(--vk-accent)" : "var(--vk-text-muted)", fontFamily: "monospace", fontSize: 13, cursor: "pointer" }}
                onClick={() => setSeparator(sep)}>
                {sep === " " ? "space" : sep}</button>
              )}
          </div>
        </div>
        {}
        <div className="gen-v2-option">
          <span className="gen-v2-option-label">{t("generator.capitalize")}</span>
          <Toggle on={capitalize} onChange={setCapitalize} />
        </div>
        </>
        }

        {}
        <div className="gen-v2-actions">
          <button type="button" className="btn-gen" onClick={handleGenerate} style={{ flex: 1 }}>
            <RefreshCw size={16} />
            {t("generator.generate")}
          </button>
          <button
            type="button"
            className="btn-copy"
            style={{ padding: "12px 20px", fontSize: 14 }}
            onClick={() => copyWithAutoClear(generated)}
            disabled={!generated}>
            
            <Copy size={14} />
            {t("common.copy")}
          </button>
        </div>

        {}
        <div style={{ marginTop: 20 }}>
          <button
            type="button"
            className="list-toggle-link"
            style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}
            onClick={() => setShowHistory(!showHistory)}>
            
            <Clock size={14} />
            {t("generator.history")} ({history.length})
          </button>

          <AnimatePresence>
            {showHistory &&
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ overflow: "hidden" }}>
              
                {history.length > 0 &&
              <div style={{ display: "flex", justifyContent: "flex-end", padding: "8px 0 4px" }}>
                    <button
                  type="button"
                  className="list-toggle-link"
                  style={{ fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}
                  onClick={() => setConfirmClearOpen(true)}>
                  
                      <Trash2 size={12} />
                      {t("generator.clearHistory")}
                    </button>
                  </div>
              }
                {history.length === 0 ?
              <div className="generator-history-empty">
                    <Clock size={20} strokeWidth={1.5} style={{ opacity: 0.4, marginBottom: 6 }} />
                    <p style={{ margin: 0 }}>{t("generator.noHistory")}</p>
                  </div> :

              <ul className="generator-history-list" style={{ padding: 0, margin: 0, listStyle: "none" }}>
                    {history.map((item, i) =>
                <HistoryItem key={i} item={item} t={t} formatDate={formatDate} />
                )}
                  </ul>
              }
              </motion.div>
            }
          </AnimatePresence>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title={t("generator.clearHistory")}
        aria-label={t("generator.clearHistory")}
        message={t("generator.clearHistoryConfirm")}
        confirmLabel={t("common.clear")}
        variant="danger"
        onConfirm={doClearHistory}
        onCancel={() => setConfirmClearOpen(false)} />
      
    </motion.div>);

}

function HistoryItem({
  item,
  t,
  formatDate




}: {item: GeneratedPasswordItem;t: (k: string) => string;formatDate: (ts: number) => string;}) {
  const [show, setShow] = useState(false);

  const handleCopy = () => {
    if (item.password) {
      copyWithAutoClear(item.password);
    }
  };

  return (
    <li className="generator-history-item" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: "monospace", fontSize: 12, display: "flex", alignItems: "center", gap: 6, color: show ? "var(--vk-text)" : "var(--vk-text-muted)" }}>
          {show && item.password ? item.password : "••••••••••••••••"}
        </div>
        <div className="generator-history-meta" style={{ fontSize: 10, marginTop: 2 }}>
          {item.length ?? "?"} {item.length === 1 ? t("generator.char") : t("generator.chars")}
          {item.charsets?.length ? ` · ${item.charsets.join(", ")}` : ""}
          {` · ${formatDate(item.createdAt)}`}
        </div>
      </div>
      <div style={{ display: "flex", gap: 4 }}>
        {item.password &&
        <>
            <button
            type="button"
            className="btn-icon"
            style={{ width: 24, height: 24, padding: 0 }}
            onClick={() => setShow(!show)}>
            
              {show ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
            type="button"
            className="btn-icon"
            style={{ width: 24, height: 24, padding: 0 }}
            onClick={handleCopy}>
            
              <Copy size={14} />
            </button>
          </>
        }
      </div>
    </li>);

}