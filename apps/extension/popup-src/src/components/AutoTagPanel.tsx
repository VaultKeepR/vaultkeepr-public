import { useState, useEffect, useRef } from "react";
import { ChevronRight, BrainCircuit, Check, AlertCircle } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { TAG_COLORS } from "../lib/tags";

import { logger } from "@vaultkeepr/logger";
type AutoTagState = "idle" | "running" | "done" | "error";

export function AutoTagPanel({ onClose }: {onClose: () => void;}) {
  const { entries, setEntries } = useVault();
  const { locale } = useLocale();
  const isFr = locale === "fr";

  const [state, setState] = useState<AutoTagState>("idle");
  const [taggedCount, setTaggedCount] = useState(0);
  const [preview, setPreview] = useState<Record<string, string[]>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const listenerRef = useRef<((msg: any) => void) | null>(null);

  const loginEntries = (entries as any[]).filter(
    (e) => e.url && !e.type && e.folder !== "passkeys"
  );


  useEffect(() => {
    const handler = (msg: any) => {
      if (msg.type === "SLM_AUTOTAG_PROGRESS") {
        setProgress({ done: msg.done, total: msg.total });
      }
    };
    listenerRef.current = handler;
    chrome.runtime.onMessage.addListener(handler);
    return () => chrome.runtime.onMessage.removeListener(handler);
  }, []);

  const handleAutoTag = async () => {
    if (loginEntries.length === 0) return;

    setState("running");
    setPreview({});
    setTaggedCount(0);
    setProgress({ done: 0, total: loginEntries.length });

    try {
      const batch = loginEntries.map((e) => ({
        id: e.id,
        url: e.url || "",
        username: e.username || ""
      }));

      const response = await new Promise<any>((resolve, reject) => {
        chrome.runtime.sendMessage(
          { type: "ASK_SLM_AUTOTAG", entries: batch, lang: locale },
          (res) => {
            if (chrome.runtime.lastError)
            return reject(new Error(chrome.runtime.lastError.message));
            resolve(res);
          }
        );
      });

      if (!response?.success || !response.data?.tags) {
        throw new Error(response?.error || "No tags returned");
      }

      const tags: Record<string, string[]> = response.data.tags;
      setPreview(tags);
      setTaggedCount(Object.keys(tags).length);
      setState("done");
    } catch (err) {
      logger.error("[AutoTag] Error:", err);
      setState("error");
    }
  };

  const handleApplyTags = async () => {
    const now = Date.now();
    const updated = (entries as any[]).map((entry) => {
      const newTags = preview[entry.id];
      if (!newTags) return entry;
      const existing = entry.tags || [];
      const merged = [...new Set([...existing, ...newTags])];
      return { ...entry, tags: merged, modifiedAt: now };
    });
    await setEntries(updated);
    onClose();
  };

  const getSiteLabel = (url: string) => {
    try {
      return new URL(
        url.startsWith("http") ? url : `https://${url}`
      ).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };

  const pct =
  progress.total > 0 ? Math.round(progress.done / progress.total * 100) : 0;

  return (
    <div
      className="password-health-panel"
      style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      
      {}
      <div className="health-header">
        <button type="button" className="btn-icon" onClick={onClose}>
          <ChevronRight size={18} style={{ transform: "rotate(180deg)" }} />
        </button>
        <h3 className="health-title">
          <BrainCircuit
            size={18}
            style={{ marginRight: 6, verticalAlign: "middle" }} />
          
          {isFr ? "Auto-Tag IA" : "AI Auto-Tag"}
        </h3>
      </div>

      {}
      <div
        className="health-scroll"
        style={{ flex: 1, overflow: "auto", padding: "0 16px 16px" }}>
        
        {}
        <p
          style={{
            fontSize: 12,
            color: "var(--vk-text-muted)",
            margin: "12px 0 16px",
            lineHeight: 1.5
          }}>
          
          {isFr ?
          "L'IA analyse les URLs de vos identifiants pour suggérer des tags (banque, social, dev, etc.). Aucun mot de passe n'est envoyé." :
          "AI analyzes your credential URLs to suggest tags (banking, social, dev, etc.). No passwords are sent."}
        </p>

        {}
        {(state === "idle" || state === "error") &&
        <>
            {loginEntries.length === 0 ?
          <div
            style={{
              textAlign: "center",
              padding: "24px 0",
              color: "var(--vk-text-muted)",
              fontSize: 13
            }}>
            
                {isFr ?
            "Aucune entrée à catégoriser." :
            "No entries to categorize."}
              </div> :

          <button
            type="button"
            className="tool-card"
            onClick={handleAutoTag}
            style={{
              width: "100%",
              justifyContent: "center",
              gap: 8,
              padding: "12px 16px"
            }}>
            
                <BrainCircuit size={18} />
                <span style={{ fontWeight: 600 }}>
                  {isFr ?
              `Taguer ${loginEntries.length} entrée${loginEntries.length > 1 ? "s" : ""}` :
              `Tag ${loginEntries.length} entr${loginEntries.length > 1 ? "ies" : "y"}`}
                </span>
              </button>
          }
            {state === "error" &&
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: "#ef4444",
              fontSize: 12,
              marginTop: 8
            }}>
            
                <AlertCircle size={14} />
                {isFr ?
            "L'auto-tag a échoué. Réessayez plus tard." :
            "Auto-tag failed. Try again later."}
              </div>
          }
          </>
        }

        {}
        {state === "running" &&
        <div style={{ padding: "20px 0" }}>
            {}
            <div
            style={{
              width: "100%",
              height: 6,
              borderRadius: 999,
              background: "rgba(139,92,246,0.12)",
              overflow: "hidden",
              marginBottom: 10
            }}>
            
              <div
              style={{
                height: "100%",
                borderRadius: 999,
                background: "var(--vk-accent)",
                width: `${pct}%`,
                transition: "width 0.4s ease"
              }} />
            
            </div>
            <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
            
              <span style={{ fontSize: 12, color: "var(--vk-text-muted)" }}>
                {isFr ?
              `Analyse de ${progress.done} / ${progress.total} entrées…` :
              `Analyzing ${progress.done} / ${progress.total} entries…`}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: "var(--vk-accent)" }}>
                {pct}%
              </span>
            </div>
          </div>
        }

        {}
        {state === "done" &&
        <>
            <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: "#22c55e",
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 12
            }}>
            
              <Check size={16} />
              {isFr ?
            `${taggedCount} entrée${taggedCount > 1 ? "s" : ""} taguée${taggedCount > 1 ? "s" : ""}` :
            `${taggedCount} entr${taggedCount > 1 ? "ies" : "y"} tagged`}
            </div>

            <div className="health-entries" style={{ maxHeight: 260 }}>
              {Object.entries(preview).map(([entryId, tags]) => {
              const entry = (entries as any[]).find((e) => e.id === entryId);
              if (!entry) return null;
              return (
                <div
                  key={entryId}
                  className="health-entry-row"
                  style={{ cursor: "default" }}>
                  
                    <div className="health-entry-info">
                      <div className="health-entry-title">
                        {getSiteLabel(entry.url)}
                      </div>
                      <div
                      style={{
                        display: "flex",
                        gap: 4,
                        marginTop: 4,
                        flexWrap: "wrap"
                      }}>
                      
                        {tags.map((tag) =>
                      <span
                        key={tag}
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: `${TAG_COLORS[tag] || "#94a3b8"}18`,
                          color: TAG_COLORS[tag] || "#94a3b8",
                          border: `1px solid ${TAG_COLORS[tag] || "#94a3b8"}30`
                        }}>
                        
                            {tag}
                          </span>
                      )}
                      </div>
                    </div>
                  </div>);

            })}
            </div>
          </>
        }
      </div>

      {}
      {state === "done" && taggedCount > 0 &&
      <div
        style={{
          padding: "12px 16px",
          borderTop: "1px solid var(--vk-border)",
          background: "var(--vk-bg)"
        }}>
        
          <button
          type="button"
          onClick={handleApplyTags}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            padding: "12px 16px",
            fontSize: 13,
            fontWeight: 700,
            color: "#fff",
            background: "var(--vk-accent)",
            border: "none",
            borderRadius: 10,
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(139,92,246,0.3)"
          }}>
          
            <Check size={18} />
            {isFr ?
          `Appliquer les tags (${taggedCount})` :
          `Apply tags (${taggedCount})`}
          </button>
        </div>
      }
    </div>);

}