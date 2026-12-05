import { useState } from "react";
import { Eye, EyeOff, Copy, Check, KeyRound, Globe, FileText, Calendar, Tag } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { copyWithAutoClear } from "../lib/secureClipboard";

/**
 * Dedicated "API key" fields (add and edit).
 *
 * Deliberately NOT the login form: no username, no password confirmation, no
 * generator. Fields: label, the key value (hidden by default, reveal/copy),
 * an optional service base URL, an optional note and an optional expiry in
 * days. The service URL is free text and never fetched: it only feeds the
 * default allowed domain when an agent mandate is issued.
 *
 * Modelled on the mobile `AddApiKeyScreen.tsx`.
 */
export interface ApiKeyFieldValues {
  label: string;
  value: string;
  serviceUrl: string;
  note: string;
  /** Raw text; the caller parses it (digits only). */
  expiresDays: string;
}

export const EMPTY_API_KEY_FIELDS: ApiKeyFieldValues = {
  label: "",
  value: "",
  serviceUrl: "",
  note: "",
  expiresDays: ""
};

interface Props {
  values: ApiKeyFieldValues;
  onChange: (values: ApiKeyFieldValues) => void;
  /** Shown under the expiry field (e.g. "Expire le 12/01/2027"). */
  expiresOnLabel?: string;
}

export function ApiKeyFields({ values, onChange, expiresOnLabel }: Props) {
  const { t } = useLocale();
  const [showValue, setShowValue] = useState(false);
  const [copied, setCopied] = useState(false);

  const set = (patch: Partial<ApiKeyFieldValues>) =>
    onChange({ ...values, ...patch });

  const handleCopy = () => {
    if (!values.value) return;
    void copyWithAutoClear(values.value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="detail-group">
      <div className="detail-field">
        <span className="detail-field-icon"><Tag size={18} strokeWidth={2} /></span>
        <div className="detail-field-content">
          <div className="detail-field-label">{t("apiEntry.label")}</div>
          <input
            type="text"
            className="add-input-seamless"
            placeholder={t("apiEntry.labelPlaceholder")}
            value={values.label}
            onChange={(e) => set({ label: e.target.value })}
            autoComplete="off" />
        </div>
      </div>

      <div className="detail-field">
        <span className="detail-field-icon"><KeyRound size={18} strokeWidth={2} /></span>
        <div className="detail-field-content">
          <div className="detail-field-label">{t("apiEntry.key")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input
              type={showValue ? "text" : "password"}
              className="add-input-seamless"
              style={{ flex: 1 }}
              placeholder={t("apiEntry.keyPlaceholder")}
              value={values.value}
              onChange={(e) => set({ value: e.target.value })}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false} />
            <button
              type="button"
              className="btn-copy btn-toggle"
              onClick={() => setShowValue((v) => !v)}
              title={showValue ? t("common.hide") : t("common.see")}
              aria-label={showValue ? t("common.hide") : t("common.see")}>
              {showValue ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
              type="button"
              className={"btn-copy btn-toggle" + (copied ? " copied" : "")}
              onClick={handleCopy}
              title={t("common.copy")}
              aria-label={t("common.copy")}>
              {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} />}
            </button>
          </div>
        </div>
      </div>

      <div className="detail-field">
        <span className="detail-field-icon"><Globe size={18} strokeWidth={2} /></span>
        <div className="detail-field-content">
          <div className="detail-field-label">{t("apiEntry.serviceUrl")}</div>
          <input
            type="text"
            className="add-input-seamless"
            placeholder={t("apiEntry.serviceUrlPlaceholder")}
            value={values.serviceUrl}
            onChange={(e) => set({ serviceUrl: e.target.value })}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false} />
          <div className="detail-field-hint">{t("apiEntry.serviceUrlHint")}</div>
        </div>
      </div>

      <div className="detail-field">
        <span className="detail-field-icon"><FileText size={18} strokeWidth={2} /></span>
        <div className="detail-field-content">
          <div className="detail-field-label">{t("apiEntry.note")}</div>
          <textarea
            className="add-input-seamless"
            rows={2}
            style={{ resize: "vertical", minHeight: 48 }}
            placeholder={t("apiEntry.notePlaceholder")}
            value={values.note}
            onChange={(e) => set({ note: e.target.value })} />
        </div>
      </div>

      <div className="detail-field">
        <span className="detail-field-icon"><Calendar size={18} strokeWidth={2} /></span>
        <div className="detail-field-content">
          <div className="detail-field-label">{t("apiEntry.expirationDays")}</div>
          <input
            type="text"
            inputMode="numeric"
            className="add-input-seamless"
            placeholder={t("apiEntry.expirationDaysPlaceholder")}
            value={values.expiresDays}
            onChange={(e) => set({
              expiresDays: e.target.value.replace(/\D/g, "").slice(0, 4)
            })} />
          {expiresOnLabel && <div className="detail-field-hint">{expiresOnLabel}</div>}
        </div>
      </div>
    </div>
  );
}
