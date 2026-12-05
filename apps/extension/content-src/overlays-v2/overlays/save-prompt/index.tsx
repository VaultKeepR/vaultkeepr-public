


















import { logger } from "@vaultkeepr/logger";
import { useEffect, useRef, useState } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useTimers } from "../../core/useTimers";
import { useLocale } from "../../core/useLocale";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, focusable, cardBase, easeOut } from "../../core/theme";
import { useFloaterStack, floaterStackStyle } from "../../core/useFloaterStack";
import { resumeFormSubmit } from "../../../autosave-observer";

export type SaveKind = "add" | "update";

export interface SaveData {
  url: string;
  username: string;
  password: string;








  form?: HTMLFormElement | null;
}

export interface SavePromptProps {
  kind: SaveKind;
  data: SaveData;
}

const AUTO_DISMISS_MS = 8000;

function useAutoDismiss(close: () => void, active: boolean, paused: boolean): number {
  const { setTimeout, setInterval } = useTimers();
  const closeRef = useRef(close);
  closeRef.current = close;
  const [remaining, setRemaining] = useState(AUTO_DISMISS_MS);

  useEffect(() => {





    if (!active) {
      setRemaining(AUTO_DISMISS_MS);
      return;
    }


    if (paused) return;
    const cancelTimeout = setTimeout(() => {
      closeRef.current();
    }, AUTO_DISMISS_MS);
    const start = Date.now();
    const cancelInterval = setInterval(() => {
      const elapsed = Date.now() - start;
      const left = Math.max(0, AUTO_DISMISS_MS - elapsed);
      setRemaining(left);
      if (left <= 0) cancelInterval();
    }, 200);
    return () => {
      cancelTimeout();
      cancelInterval();
    };
  }, [active, paused]);

  return remaining;
}





function PasswordStrength({ password }: {password: string;}) {
  const score = (() => {
    if (!password) return 0;
    let s = 0;
    if (password.length >= 8) s++;
    if (password.length >= 12) s++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) s++;
    if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) s++;
    return Math.min(4, s);
  })();
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  const colors = ["", "#e5484d", "#f5a524", "#46a758", "#30a46c"];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", gap: 3 }}>
        {[1, 2, 3, 4].map((i) =>
        <div
          key={i}
          style={{
            flex: 1,
            height: 3,
            borderRadius: 2,
            background: i <= score ? colors[score] : "rgba(255,255,255,0.1)"
          }} />

        )}
      </div>
      {score > 0 &&
      <div style={{ color: colors[score], fontSize: 11 }}>
          {labels[score]}
        </div>
      }
    </div>);

}

export function SavePrompt() {
  const { spec } = useOverlayState<SavePromptProps>("savePrompt");
  const { t } = useLocale();
  const stack = useFloaterStack();
  const [submitting, setSubmitting] = useState(false);

  const [editUsername, setEditUsername] = useState<string>("");
  const [editPassword, setEditPassword] = useState<string>("");

  const [showPicker, setShowPicker] = useState(false);
  const [updateCandidates, setUpdateCandidates] = useState<
    Array<{id?: string;username?: string;url?: string;}>>(
    []);


  const [editing, setEditing] = useState(false);


  useEffect(() => {
    if (spec) {
      setEditUsername(spec.props.data.username || "");
      setEditPassword(spec.props.data.password || "");
      setShowPicker(false);
    }
  }, [spec]);



  useEffect(() => {
    if (!spec || spec.props.kind !== "update") return;
    try {
      chrome.runtime.sendMessage({ type: "GET_VAULT_ENTRIES" }, (res) => {
        if (chrome.runtime.lastError) return;
        const entries =
        res && typeof res === "object" && Array.isArray((res as {entries?: unknown;}).entries) ?
        (res as {entries: Array<{id?: string;username?: string;url?: string;}>;}).entries :
        [];
        const host = (() => {
          try {
            return new URL(spec.props.data.url).hostname;
          } catch {
            return "";
          }
        })();
        const candidates = entries.filter((e) => {
          try {
            return new URL(e.url || "").hostname === host;
          } catch {
            return false;
          }
        });
        setUpdateCandidates(candidates);
      });
    } catch {}
  }, [spec]);

  useEffect(() => {
    if (spec) stack.invalidate();
  }, [spec, stack.invalidate]);






  const close = () => {
    resumeFormSubmit(spec?.props.data.form ?? null);
    overlayManager.close("savePrompt");
  };

  const dismissRemaining = useAutoDismiss(close, !!spec, editing || showPicker);

  if (!spec) return null;

  const { kind, data } = spec.props;
  const isUpdate = kind === "update";
  const title = isUpdate ?
  t("contentScript.savePrompt.updateTitle") :
  t("contentScript.savePrompt.newTitle");
  const primaryLabel = isUpdate ?
  t("contentScript.savePrompt.update") :
  t("contentScript.savePrompt.save");
  const secondaryLabel = t("contentScript.savePrompt.generate");

  const handlePrimary = async () => {
    const username = editUsername;
    const password = editPassword;
    if (submitting || !data.url || !password) {
      close();
      return;
    }
    setSubmitting(true);
    const msgType = isUpdate ? "SAVE_ENTRY" : "ADD_ENTRY";
    try {
      const res = await new Promise<{ok?: boolean;error?: string;}>(
        (resolve, reject) => {
          chrome.runtime.sendMessage(
            { type: msgType, data: { url: data.url, username, password } },
            (r) => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(r as {ok?: boolean;error?: string;} ?? {});
              }
            }
          );
        }
      );



      if (!res || res.ok !== true) {
        logger.error("[VK] savePrompt: save rejected", res?.error || "unknown");
        overlayManager.open("toast", {
          props: { message: t("contentScript.toast.saveError") }
        });
        setSubmitting(false);


        return;
      }


      document.dispatchEvent(new CustomEvent("vk-save-done"));
      overlayManager.open("toast", {
        props: { message: t("contentScript.toast." + (isUpdate ? "updated" : "saved")) }
      });
      close();
    } catch (err) {
      logger.error("[VK] savePrompt: sendMessage failed", err);
      setSubmitting(false);




      overlayManager.close("savePrompt");
    }
  };

  const handleGenerate = () => {


    import("../../../password-gen").then(({ generatePassword, addToGeneratedHistory }) => {
      const pw = generatePassword({ length: 20 });
      const input = document.querySelector<HTMLInputElement>('input[type="password"]:not([data-vk-save-filling])');
      if (input) {
        input.dataset.vkSaveFilling = "1";

        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, pw);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));

        setTimeout(() => {
          delete input.dataset.vkSaveFilling;
        }, 100);
      }
      addToGeneratedHistory(pw, 20);
    });
  };

  return (
    <div
      role="alertdialog"
      aria-live="polite"
      aria-label={title}
      aria-describedby="vk-save-host"
      data-vk-save-prompt
      data-vk-floater-kind="savePrompt"
      data-vk-kind={kind}
      style={floaterStackStyle(stack, "savePrompt", {
        ...cardBase,
        border: `1px solid ${theme.accentBorder}`,
        padding: 0,
        width: 320,
        maxWidth: 360,
        minWidth: 280,
        display: "flex",
        flexDirection: "column",
        gap: 0,
        boxSizing: "border-box"
      })}>
      
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 14px",
          borderBottom: `1px solid ${theme.border}`,
          minWidth: 0
        }}>
        
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 8,
            background: accentGradient,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: theme.accentGlow
          }}>
          
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden>
            
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: theme.fontSize,
            fontWeight: 600,
            overflowWrap: "anywhere"
          }}>
          
          {title}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label={t("common.close")}
          data-vk-save-close
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 6,
            lineHeight: 1,
            flexShrink: 0,
            borderRadius: 8,
            transition: `background 120ms ${easeOut}, color 120ms ${easeOut}`
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = theme.surfaceHover;
            e.currentTarget.style.color = theme.text;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.color = theme.textMuted;
          }}>
          
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <div
        style={{
          padding: "10px 14px",
          display: "flex",
          flexDirection: "column",
          gap: 8,
          minWidth: 0
        }}>
        
        {}
        <input
          type="text"
          value={editUsername}
          onChange={(e) => setEditUsername(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder={t("contentScript.savePrompt.username") || "Username"}
          data-vk-save-username
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${theme.border}`,
            color: theme.text,
            borderRadius: theme.radiusSm,
            padding: "6px 8px",
            fontSize: theme.fontSizeSm,
            fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
            outline: "none",
            width: "100%",
            boxSizing: "border-box"
          }} />
        
        {}
        <input
          type="password"
          value={editPassword}
          onChange={(e) => setEditPassword(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={() => setEditing(false)}
          placeholder={t("contentScript.savePrompt.password") || "Password"}
          data-vk-save-password
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${theme.border}`,
            color: theme.text,
            borderRadius: theme.radiusSm,
            padding: "6px 8px",
            fontSize: theme.fontSizeSm,
            fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
            outline: "none",
            width: "100%",
            boxSizing: "border-box"
          }} />
        
        {}
        <PasswordStrength password={editPassword} />
        <div
          style={{
            color: theme.textMuted,
            fontSize: theme.fontSizeSm,
            wordBreak: "break-all",
            overflowWrap: "anywhere",
            minWidth: 0
          }}
          id="vk-save-host">
          
          {(() => {
            try {
              return new URL(data.url).hostname;
            } catch {
              return data.url;
            }
          })()}
        </div>
        {}
        {isUpdate && updateCandidates.length > 0 &&
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ color: theme.textMuted, fontSize: theme.fontSizeSm }}>
              {t("contentScript.savePrompt.chooseEntry") || "Update which entry?"}
            </div>
            {updateCandidates.map((c) =>
          <button
            key={c.id || c.username || "?"}
            type="button"
            onClick={() => {
              setEditUsername(c.username || editUsername);
              setShowPicker(false);
            }}
            data-vk-save-pick
            style={{
              background: "rgba(255,255,255,0.04)",
              border: `1px solid ${theme.border}`,
              color: theme.text,
              borderRadius: theme.radiusSm,
              padding: "6px 8px",
              fontSize: theme.fontSizeSm,
              cursor: "pointer",
              textAlign: "left"
            }}>
            
                {c.username || "(no username)"}
              </button>
          )}
          </div>
        }
        {}
        <button
          type="button"
          onClick={() => {
            try {
              const host = new URL(data.url).hostname;
              chrome.runtime.sendMessage(
                { type: "NEVER_SAVE_SITE", host },
                () => void chrome.runtime.lastError
              );


              import("../../../autosave-observer").then((m) =>
              m.refreshNeverSaveSites()
              );
            } catch {}
            close();
          }}
          data-vk-save-never
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            fontSize: theme.fontSizeSm,
            cursor: "pointer",
            textAlign: "left",
            padding: 0,
            textDecoration: "underline"
          }}>
          
          {t("contentScript.savePrompt.neverForSite") || "Never for this site"}
        </button>
      </div>
      <div
        style={{
          display: "flex",
          gap: 8,
          justifyContent: "flex-end",
          flexWrap: "wrap",
          padding: "10px 14px 12px",
          borderTop: `1px solid ${theme.border}`
        }}>
        
        {!isUpdate &&
        <button
          type="button"
          onClick={handleGenerate}
          disabled={submitting}
          data-vk-save-generate
          style={{
            background: "rgba(255,255,255,0.04)",
            border: `1px solid ${theme.border}`,
            color: theme.textMuted,
            padding: "8px 14px",
            borderRadius: theme.radiusSm,
            cursor: "pointer",
            fontSize: theme.fontSizeSm,
            fontWeight: 500,
            minWidth: 0,
            flexShrink: 0,
            transition: `background 120ms ${easeOut}, border-color 120ms ${easeOut}`
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = theme.surfaceHover;
            e.currentTarget.style.borderColor = theme.borderStrong;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "rgba(255,255,255,0.04)";
            e.currentTarget.style.borderColor = theme.border;
          }}
          onFocus={(e) => {
            e.currentTarget.style.outline = focusable.outline;
            e.currentTarget.style.boxShadow = focusable.boxShadow;
          }}
          onBlur={(e) => {
            e.currentTarget.style.outline = "none";
            e.currentTarget.style.boxShadow = "none";
          }}>
          
            {secondaryLabel}
          </button>
        }
        <button
          type="button"
          onClick={handlePrimary}
          disabled={submitting}
          data-vk-save-primary
          style={{
            background: accentGradient,
            border: "none",
            color: "#fff",
            padding: "8px 18px",
            borderRadius: theme.radiusSm,
            cursor: submitting ? "wait" : "pointer",
            opacity: submitting ? 0.6 : 1,
            fontSize: theme.fontSizeSm,
            fontWeight: 600,
            minWidth: 0,
            flexShrink: 0,
            boxShadow: theme.accentGlow,
            transition: `transform 120ms ${easeOut}`
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "translateY(-1px)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "translateY(0)";
          }}
          onFocus={(e) => {
            e.currentTarget.style.outline = focusable.outline;
            e.currentTarget.style.boxShadow = `${focusable.boxShadow}, ${theme.accentGlow}`;
          }}
          onBlur={(e) => {
            e.currentTarget.style.outline = "none";
            e.currentTarget.style.boxShadow = theme.accentGlow;
          }}>
          
          {submitting ? "..." : primaryLabel}
        </button>
      </div>
      <div
        style={{
          height: 3,
          background: theme.border,
          position: "relative",
          overflow: "hidden"
        }}>
        
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: `${dismissRemaining / AUTO_DISMISS_MS * 100}%`,
            background: accentGradient,
            transition: "width 200ms linear"
          }} />
        
      </div>
    </div>);

}