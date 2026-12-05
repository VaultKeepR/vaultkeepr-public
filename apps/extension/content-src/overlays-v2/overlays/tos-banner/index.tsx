



















import { useEffect, useState } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useTimers } from "../../core/useTimers";
import { useLocale } from "../../core/useLocale";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, zIndexOverlay } from "../../core/theme";

export type TosPhase = "loading" | "result" | "error";

export interface TosIndicator {
  label: string;
  severity: "safe" | "warning" | "danger";
}

export interface TosProps {
  url: string;
  phase: TosPhase;
  indicators?: TosIndicator[];
  summary?: string;

  riskScore?: number;

  matchedClauses?: string[];

  mode?: "neural" | "basic";
  complete?: boolean;






  durationMs?: number;




  noAutoDismiss?: boolean;




  error?: string;
}

const DEFAULT_TOS_DURATION_MS = 15000;



const COUNTDOWN_TICK_MS = 500;

export function TosConsent() {
  const { spec } = useOverlayState<TosProps>("tos");
  const { setTimeout: schedTimeout, setInterval: schedInterval } = useTimers();
  const { t } = useLocale();




  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!spec) {
      setSecondsLeft(null);
      return;
    }
    if (spec.props.noAutoDismiss) {
      setSecondsLeft(null);
      return;
    }
    const total = spec.props.durationMs ?? DEFAULT_TOS_DURATION_MS;
    const deadline = Date.now() + total;
    setSecondsLeft(Math.ceil(total / 1000));





    const cancelTick = schedInterval(() => {
      const remaining = deadline - Date.now();
      setSecondsLeft(remaining > 0 ? Math.ceil(remaining / 1000) : 0);
    }, COUNTDOWN_TICK_MS);


    const cancelDismiss = schedTimeout(
      () => overlayManager.close("tos"),
      total
    );
    return () => {
      cancelTick();
      cancelDismiss();
    };
  }, [spec, schedTimeout, schedInterval]);

  if (!spec) return null;

  const isLoading = spec.props.phase === "loading";
  const showCountdown =
  !spec.props.noAutoDismiss && secondsLeft != null && secondsLeft > 0;

  return (
    <div
      role="status"
      data-vk-tos
      data-vk-tos-phase={spec.props.phase}
      data-vk-tos-seconds-left={secondsLeft ?? undefined}
      style={{
        position: "fixed",
        bottom: 16,
        right: 16,
        zIndex: zIndexOverlay,
        pointerEvents: "auto",
        padding: "12px 14px",
        borderRadius: theme.radius,
        background: theme.bgGradient,
        color: theme.text,
        border: `1px solid ${theme.accentBorder}`,
        boxShadow: theme.shadow,
        fontSize: 12,
        fontFamily: theme.fontFamily,
        maxWidth: 320,
        minWidth: 220,
        display: "flex",
        flexDirection: "column",
        gap: 8,


        animation: isLoading ? "vk-pulse 1.6s ease-in-out infinite" : undefined
      }}>
      
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: 4,
            background: accentGradient,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            boxShadow: theme.accentGlow
          }}>
          
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden>
            
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
        </div>
        <div
          style={{
            fontWeight: 600,
            flex: 1,
            minWidth: 0,
            overflowWrap: "anywhere"
          }}>
          
          {t("contentScript.tos.title")}
        </div>
        {showCountdown &&
        <span
          data-vk-tos-countdown
          aria-label={`Auto-dismiss in ${secondsLeft} second${secondsLeft === 1 ? "" : "s"}`}
          style={{
            fontSize: 10,
            fontWeight: 500,
            color: theme.textMuted,
            padding: "2px 6px",
            borderRadius: 999,
            background: theme.surface,
            border: `1px solid ${theme.border}`,
            flexShrink: 0,
            fontVariantNumeric: "tabular-nums",
            minWidth: 28,
            textAlign: "center"
          }}>
          
            {secondsLeft}s
          </span>
        }
        <button
          type="button"
          onClick={() => overlayManager.close("tos")}
          aria-label="Close"
          style={{
            background: "transparent",
            border: "none",
            color: theme.textMuted,
            cursor: "pointer",
            padding: 4,
            lineHeight: 1,
            flexShrink: 0,
            borderRadius: 4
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
      </div>
      {spec.props.phase === "loading" &&
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div
          style={{
            color: theme.text,
            display: "flex",
            alignItems: "center",
            gap: 8
          }}>
          
            <Spinner />
            <span style={{ fontWeight: 500 }}>
              {t("contentScript.tos.loading")}
            </span>
          </div>
          <ProgressBar />
        </div>
      }
      {spec.props.phase === "result" &&
      <>
          {typeof spec.props.riskScore === "number" &&
        <div data-vk-tos-risk style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center"
            }}>
            
                <span style={{ color: theme.textMuted, fontSize: 11, fontWeight: 600 }}>
                  {t("contentScript.tos.riskLabel")}
                </span>
                <span
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: riskColor(spec.props.riskScore),
                fontVariantNumeric: "tabular-nums"
              }}>
              
                  {spec.props.riskScore}/100
                </span>
              </div>
              <div
            aria-hidden
            style={{
              height: 6,
              borderRadius: 999,
              overflow: "hidden",
              background: theme.border
            }}>
            
                <div
              style={{
                height: "100%",
                width: `${Math.max(0, Math.min(100, spec.props.riskScore))}%`,
                background: riskColor(spec.props.riskScore),
                transition: "width 300ms ease"
              }} />
            
              </div>
            </div>
        }
          {spec.props.mode === "basic" &&
        <div
          data-vk-tos-basic
          style={{
            color: theme.textMuted,
            fontSize: 11,
            fontStyle: "italic"
          }}>
          
              {t("contentScript.tos.basicModeHint")}
            </div>
        }
          {spec.props.mode === "neural" && spec.props.complete === false &&
        <div
          data-vk-tos-partial
          style={{
            color: theme.textMuted,
            fontSize: 11,
            fontStyle: "italic"
          }}>

              {t("contentScript.tos.partialHint")}
            </div>
        }
          {spec.props.indicators?.map((ind, i) =>
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span
            style={{
              display: "inline-block",
              width: 8,
              height: 8,
              borderRadius: 999,
              background:
              ind.severity === "danger" ?
              theme.danger :
              ind.severity === "warning" ?
              theme.warning :
              theme.success,
              flexShrink: 0
            }} />
          
              <span style={{ color: theme.textMuted }}>{ind.label}</span>
            </div>
        )}
          {spec.props.summary &&
        <div style={{ color: theme.textMuted, fontStyle: "italic", fontSize: 11 }}>
              {spec.props.summary}
            </div>
        }
          {spec.props.matchedClauses && spec.props.matchedClauses.length > 0 &&
        <div data-vk-tos-clauses style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ color: theme.textMuted, fontSize: 11, fontWeight: 600 }}>
                {t("contentScript.tos.closeClause")}
              </div>
              {spec.props.matchedClauses.slice(0, 3).map((c, i) =>
          <div
            key={i}
            style={{
              color: theme.textMuted,
              fontSize: 11,
              borderLeft: `2px solid ${theme.borderStrong}`,
              paddingLeft: 8
            }}>
            
                  "{c}"
                </div>
          )}
            </div>
        }
        </>
      }
      {spec.props.phase === "error" &&
      <div style={{ color: "#fca5a5" }}>
          {spec.props.error || t("contentScript.tos.error")}
        </div>
      }
    </div>);

}

function riskColor(score: number): string {
  if (score < 40) return theme.success;
  if (score <= 70) return theme.warning;
  return theme.danger;
}

function Spinner() {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-block",
        width: 14,
        height: 14,
        border: `2px solid ${theme.border}`,
        borderTopColor: theme.accent,
        borderRadius: "50%",
        animation: "vk-spin 0.8s linear infinite",
        flexShrink: 0
      }} />);


}

function ProgressBar() {
  return (
    <div
      aria-hidden
      style={{
        position: "relative",
        height: 3,
        width: "100%",
        background: theme.border,
        borderRadius: 999,
        overflow: "hidden"
      }}>
      
      <span
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          height: "100%",
          width: "40%",
          background: theme.accent,
          borderRadius: 999,
          animation: "vk-progress 1.4s ease-in-out infinite"
        }} />
      
    </div>);

}