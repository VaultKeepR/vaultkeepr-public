import { useMemo, useState } from "react";
import { KeyRound, ChevronLeft, Check, AlertTriangle, Loader2 } from "lucide-react";
import {
  AGENT_MANDATE_MANUAL_PRESET_ID,
  AGENT_MANDATE_PRESETS,
  type VaultEntry as CoreVaultEntry
} from "@vaultkeepr/core";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import {
  canIssueMandate,
  createAgentMandate,
  defaultUrlPrefixesForEntry,
  fetchAgentMandateSession,
  mandateEntries,
  mandatePrefillFromRequest,
  mandateReviewFromPrefill,
  parseAgentMandateUri,
  prefixMismatchedEntries,
  sendAgentMandate,
  toAllowedCommands,
  type AgentMandateSelection,
  type AgentMandateSession
} from "../lib/agentMandate";

/**
 * Agent mandate issuance from the extension.
 *
 * The extension has no camera: the user pastes the `vk-pair://` URI printed by
 * `vaultkeepr agent mandate`. The session is read from the relay, the request
 * it carries (if any) pre-fills the review card, and the extension signs the
 * sealed mandate for the CLI public key — exactly the same wire format as the
 * phone, through the same relay.
 *
 * Security: the sealed scope never leaves the extension in clear text, the
 * mandate is never persisted, and an interpreter binary is refused at
 * issuance (fail-closed).
 */

const TTL_OPTIONS = [30, 90, 365];

type Phase = "paste" | "configure" | "issued";

export function AgentMandatePanel({ onBack }: { onBack?: () => void;}) {
  const { t } = useLocale();
  const { entries } = useVault();

  const [phase, setPhase] = useState<Phase>("paste");
  const [uri, setUri] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<AgentMandateSession | null>(null);
  const [selections, setSelections] = useState<Record<string, AgentMandateSelection>>({});
  const [ttlDays, setTtlDays] = useState(30);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  // The extension's own vault entries, in the core shape the mandate flow
  // uses. Only the selected ids are ever sealed.
  const vaultEntries = useMemo(() => entries as unknown as CoreVaultEntry[], [entries]);

  const selected = useMemo(() => Object.values(selections), [selections]);

  /**
   * Only the API-key category is listed by default; "show all" is the escape
   * hatch. An entry already selected stays visible even when the toggle is
   * off, so it can always be unchecked.
   */
  const visibleEntries = useMemo(() => {
    const listed = mandateEntries(vaultEntries, showAllEntries);
    if (showAllEntries) return listed;
    const selectedIds = new Set(Object.keys(selections));
    const extra = vaultEntries.filter(
      (entry) =>
        selectedIds.has(entry.id) &&
        !listed.some((candidate) => candidate.id === entry.id)
    );
    return [...listed, ...extra];
  }, [vaultEntries, showAllEntries, selections]);

  const review = useMemo(() => {
    if (!session?.request) return null;
    const prefill = mandatePrefillFromRequest(session.request, vaultEntries);
    if (!prefill) return null;
    return mandateReviewFromPrefill(prefill, vaultEntries);
  }, [session?.request, vaultEntries]);

  const mismatch = useMemo(() => {
    if (selected.length === 0) return [];
    try {
      const commands = toAllowedCommands(selected);
      return prefixMismatchedEntries(
        selected
        .map((selection) => vaultEntries.find((entry) => entry.id === selection.entryId))
        .filter((entry): entry is CoreVaultEntry => entry !== undefined),
        commands
      );
    } catch {
      return [];
    }
  }, [selected, vaultEntries]);

  const handleParse = async () => {
    setError(null);
    let parsed: { sessionId: string; publicKeyHex: string; };
    try {
      parsed = parseAgentMandateUri(uri);
    } catch (err) {
      setError(err instanceof Error ? err.message : "URI pair invalide");
      return;
    }
    setBusy(true);
    try {
      const fetched = await fetchAgentMandateSession({
        sessionId: parsed.sessionId,
        expectedPublicKeyHex: parsed.publicKeyHex
      });
      setSession(fetched);
      const prefill = mandatePrefillFromRequest(fetched.request, vaultEntries);
      if (prefill) {
        setSelections(prefill.selections);
        setTtlDays(prefill.ttlDays);
      }
      setPhase("configure");
    } catch (err) {
      setError(err instanceof Error ? err.message : "session pair illisible");
    } finally {
      setBusy(false);
    }
  };

  const toggleEntry = (entry: CoreVaultEntry) => {
    setSelections((current) => {
      const next = { ...current };
      if (next[entry.id]) {
        delete next[entry.id];
        return next;
      }
      next[entry.id] = {
        entryId: entry.id,
        preset: AGENT_MANDATE_MANUAL_PRESET_ID,
        bin: "",
        argvPrefix: "",
        urlPrefixes: defaultUrlPrefixesForEntry(entry)
      };
      return next;
    });
  };

  const updateSelection = (
    entryId: string,
    patch: Partial<Pick<AgentMandateSelection, "preset" | "bin" | "argvPrefix" | "urlPrefixes">>
  ) => {
    setSelections((current) => {
      const existing = current[entryId];
      if (!existing) return current;
      return { ...current, [entryId]: { ...existing, ...patch } };
    });
  };

  const handleIssue = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const issued = createAgentMandate({
        session,
        vaultEntries,
        selections: selected,
        ttlMs: ttlDays * 24 * 60 * 60 * 1000
      });
      await sendAgentMandate({ session, file: issued.file });
      setExpiresAt(issued.expiresAt);
      setPhase("issued");
    } catch (err) {
      setError(err instanceof Error ? err.message : "émission du mandat impossible");
    } finally {
      setBusy(false);
    }
  };

  const canIssue = canIssueMandate(selected) && !busy;

  return (
    <div className="detail-pane">
      <PanelHeader onBack={onBack} title={t("agentMandate.title")} />
      <div className="detail-content">

        {phase === "paste" &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><KeyRound size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">URI du mandat</div>
                  <textarea
                    className="add-input-seamless"
                    rows={3}
                    style={{ resize: "vertical", minHeight: 60 }}
                    placeholder="vk-pair://…"
                    value={uri}
                    onChange={(e) => setUri(e.target.value)}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false} />
                  <div className="detail-field-hint">
                    Collez l'URI affiché par « vaultkeepr agent mandate » (le terminal
                    affiche le QR et l'URI).
                  </div>
                </div>
              </div>
              {error && <p style={{ color: "#ef4444", fontSize: 12 }}>{error}</p>}
              <div className="action-bar">
                <button type="button" className="btn-fill" onClick={handleParse} disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : null}
                  Analyser l'URI
                </button>
              </div>
            </div>
          </div>
        }

        {phase === "configure" && session &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><KeyRound size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">Agent</div>
                  <div className="detail-field-value">{session.agentDeviceName}</div>
                </div>
              </div>

              {review &&
              <div className="detail-field" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <div className="detail-field-label">{t("agentMandate.requestTitle")}</div>
                  {review.rows.map((row) =>
                  <div key={row.entryId} style={{ fontSize: 11, color: "var(--vk-text-muted)", marginTop: 4 }}>
                      {row.label} — {row.bin} — {row.domains || t("agentMandate.reviewDomainNone")}
                    </div>
                  )}
                  {review.domainsAdjusted &&
                  <div className="detail-field-hint">
                      {t("agentMandate.domainsAdjusted")}
                    </div>
                  }
                  {review.missingEntryIds.length > 0 &&
                  <div className="detail-field-hint">
                      {t("agentMandate.requestMissing").replace(
                        "{count}",
                        String(review.missingEntryIds.length)
                      )}
                    </div>
                  }
                </div>
              }

              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  checked={showAllEntries}
                  onChange={(e) => setShowAllEntries(e.target.checked)} />
                {t("agentMandate.showAllEntries")}
              </label>
              {!showAllEntries &&
              <div className="detail-field-hint">{t("agentMandate.apiEntriesHint")}</div>
              }

              <div className="detail-field" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div className="detail-field-label">{t("agentMandate.entries")}</div>
                {visibleEntries.map((entry) => {
                const selection = selections[entry.id];
                return (
                  <div key={entry.id} style={{ marginTop: 8 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={!!selection}
                        onChange={() => toggleEntry(entry)} />
                      {(entry.title || entry.url || entry.username || entry.id).trim()}
                    </label>
                    {selection &&
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4, paddingLeft: 20 }}>
                        <select
                          className="add-input-seamless"
                          value={selection.preset}
                          onChange={(e) => updateSelection(entry.id, { preset: e.target.value })}>
                          <option value={AGENT_MANDATE_MANUAL_PRESET_ID}>
                            {t("agentMandate.presetManual")}
                          </option>
                          {AGENT_MANDATE_PRESETS.map((preset) =>
                          <option key={preset.id} value={preset.id}>
                              {preset.label}
                            </option>
                          )}
                        </select>
                        {selection.preset === AGENT_MANDATE_MANUAL_PRESET_ID &&
                        <input
                          type="text"
                          className="add-input-seamless"
                          placeholder="vaultkeepr-agent-http"
                          value={selection.bin}
                          onChange={(e) => updateSelection(entry.id, { bin: e.target.value })} />
                        }
                        <input
                          type="text"
                          className="add-input-seamless"
                          placeholder={t("agentMandate.urlPrefixesPlaceholder")}
                          value={selection.urlPrefixes ?? ""}
                          onChange={(e) => updateSelection(entry.id, { urlPrefixes: e.target.value })} />
                      </div>
                    }
                  </div>
                );
              })}
              </div>

              <div className="detail-field">
                <span className="detail-field-icon"><KeyRound size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">Durée du mandat</div>
                  <select
                    className="add-input-seamless"
                    value={ttlDays}
                    onChange={(e) => setTtlDays(Number(e.target.value))}>
                    {TTL_OPTIONS.map((days) =>
                    <option key={days} value={days}>
                        {t("agentMandate.reviewTtl").replace("{days}", String(days))}
                      </option>
                    )}
                    {!TTL_OPTIONS.includes(ttlDays) &&
                    <option value={ttlDays}>
                        {t("agentMandate.reviewTtl").replace("{days}", String(ttlDays))}
                      </option>
                    }
                  </select>
                </div>
              </div>

              {mismatch.length > 0 &&
              <div className="detail-field" style={{ borderColor: "rgba(245,158,11,0.4)" }}>
                  <span className="detail-field-icon" style={{ color: "#f59e0b" }}>
                    <AlertTriangle size={18} strokeWidth={2} />
                  </span>
                  <div className="detail-field-content">
                    <div className="detail-field-label">{t("agentMandate.prefixMismatchTitle")}</div>
                    <div className="detail-field-hint">
                      {t("agentMandate.prefixMismatchMessage").replace(
                        "{names}",
                        mismatch
                        .map((entry) => entry.title || entry.url || entry.id)
                        .join(", ")
                      )}
                    </div>
                  </div>
                </div>
              }

              {error && <p style={{ color: "#ef4444", fontSize: 12 }}>{error}</p>}

              <div className="action-bar">
                <button type="button" className="btn-fill" onClick={handleIssue} disabled={!canIssue}>
                  {busy ? <Loader2 size={14} className="spin" /> : null}
                  {review ? t("agentMandate.reviewConfirm") : t("agentMandate.issue")}
                </button>
              </div>
            </div>
          </div>
        }

        {phase === "issued" &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon" style={{ color: "#34d399" }}>
                  <Check size={18} strokeWidth={2.5} />
                </span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("agentMandate.done")}</div>
                  <div className="detail-field-value">
                    {t("agentMandate.issued").replace(
                      "{date}",
                      expiresAt
                      ? new Date(expiresAt).toLocaleDateString("fr-FR")
                      : "—"
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        }
      </div>
    </div>);

}

/** Header with a back button, shared by the panel phases. */
function PanelHeader({ onBack, title }: {onBack?: () => void;title: string;}) {
  return (
    <div className="detail-header">
      {onBack &&
      <button
        type="button"
        className="detail-back-btn"
        onClick={onBack}
        aria-label="Retour">

        <ChevronLeft size={18} />
      </button>
      }
      <div className="detail-title">{title}</div>
    </div>
  );
}
