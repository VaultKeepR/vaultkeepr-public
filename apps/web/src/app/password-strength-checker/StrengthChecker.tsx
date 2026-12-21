"use client";

import { useMemo, useState } from "react";
import { estimatePasswordEntropy } from "@vaultkeepr/core";

const STRENGTH_STYLES: Record<string, { bar: string; label: string; labelFr: string }> = {
  critical: { bar: "bg-vk-accent-solid", label: "Critical", labelFr: "Critique" },
  weak: { bar: "bg-orange-500", label: "Weak", labelFr: "Faible" },
  fair: { bar: "bg-yellow-500", label: "Fair", labelFr: "Moyen" },
  strong: { bar: "bg-emerald-500", label: "Strong", labelFr: "Solide" },
  excellent: { bar: "bg-emerald-400", label: "Excellent", labelFr: "Excellent" },
};

interface StrengthCheckerProps {
  locale: "en" | "fr";
}

export function StrengthChecker({ locale }: StrengthCheckerProps) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(true);

  const result = useMemo(() => {
    if (!password) return null;
    return estimatePasswordEntropy(password);
  }, [password]);

  const t = (en: string, fr: string) => (locale === "fr" ? fr : en);
  const style = result ? STRENGTH_STYLES[result.strength] : null;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor="pwd-input" className="text-sm font-medium text-white/70">
          {t("Type or paste a password", "Saisissez ou collez un mot de passe")}
        </label>
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="text-xs text-white/50 hover:text-white/80 transition-colors"
        >
          {visible ? t("Hide", "Masquer") : t("Show", "Afficher")}
        </button>
      </div>
      <input
        id="pwd-input"
        data-testid="pwd-input"
        type={visible ? "text" : "password"}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        placeholder={t("e.g. correct horse battery staple", "ex. cheval batterie cordeau correct")}
        className="mt-3 w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 font-mono text-white placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
      />

      {result && style ? (
        <div className="mt-6" data-testid="results">
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/60">
              {t("Strength", "Robustesse")}
            </span>
            <span className={`text-sm font-semibold ${style.bar.replace("bg-", "text-")}`}>
              {locale === "fr" ? style.labelFr : style.label}
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              data-testid="strength-bar"
              className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
              style={{ width: `${Math.min(100, (result.effectiveBits / 100) * 100)}%` }}
            />
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <dt className="text-xs text-white/50">{t("Entropy", "Entropie")}</dt>
              <dd className="mt-1 font-mono text-lg text-white" data-testid="entropy-bits">
                {result.effectiveBits} bits
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <dt className="text-xs text-white/50">{t("Charset pool", "Alphabet")}</dt>
              <dd className="mt-1 font-mono text-lg text-white">
                {result.poolSize}
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <dt className="text-xs text-white/50">{t("Dictionary penalty", "Pénalité dictionnaire")}</dt>
              <dd className="mt-1 font-mono text-lg text-white">
                -{result.dictionaryPenaltyBits} bits
              </dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <dt className="text-xs text-white/50">{t("Pattern penalty", "Pénalité motifs")}</dt>
              <dd className="mt-1 font-mono text-lg text-white">
                -{result.patternPenaltyBits} bits
              </dd>
            </div>
          </dl>

          <p className="mt-4 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white/70">
            {t("Offline brute-force time (100 billion guesses/s)", "Temps de cassage hors ligne (100 milliards d'essais/s)")} :{" "}
            <span className="font-mono text-emerald-400" data-testid="crack-time">
              {result.crackTimeDisplay}
            </span>
          </p>

          <p className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] px-4 py-3 text-sm text-white/70">
            {t(
              "Against a VaultKeepR vault, every guess is slowed by Argon2id (t=3, 64 MiB, memory-bound): a rig of 8 datacenter GPUs manages roughly 100,000 guesses per second, not 100 billion. Add those 5 to 6 orders of magnitude to every figure above.",
              "Contre un coffre VaultKeepR, chaque essai est ralenti par Argon2id (t=3, 64 MiB, memory-bound) : un rack de 8 GPU datacenter tourne autour de 100 000 essais/s, pas 100 milliards. Ajoutez 5 à 6 ordres de grandeur à chaque chiffre."
            )}
          </p>
        </div>
      ) : (
        <p className="mt-6 text-sm text-white/40">
          {t(
            "Start typing: entropy, penalties, and crack time update live.",
            "Commencez à taper : entropie, pénalités et temps de cassage se mettent à jour en direct."
          )}
        </p>
      )}

      <p className="mt-6 border-t border-white/10 pt-4 text-xs leading-relaxed text-white/40">
        {t(
          "Everything runs in your browser. Nothing is sent, logged, or stored: you can disconnect from the internet and this page still works.",
          "Tout s'exécute dans votre navigateur. Rien n'est envoyé, enregistré ou journalisé : déconnectez internet, la page fonctionne toujours."
        )}
      </p>
    </div>
  );
}
