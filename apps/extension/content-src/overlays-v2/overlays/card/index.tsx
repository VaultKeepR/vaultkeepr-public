













import { logger } from "@vaultkeepr/logger";
import { useLayoutEffect, useRef, useState } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useLocale } from "../../core/useLocale";
import { useAnchor } from "../../core/useAnchor";
import { usePosition } from "../../core/usePosition";
import type { OverlayPosition } from "../../core/types";
import { useDismissable } from "../../core/useDismissable";
import { overlayManager } from "../../core/OverlayManager";
import { theme, accentGradient, focusable } from "../../core/theme";
import { CardBrandLogo } from "../../../../popup-src/src/components/CardBrandLogo";
import { getCardBrand, type CardBrand } from "../../../../popup-src/src/lib/cards";

export interface CardEntry {
  id?: string;
  url?: string;
  username?: string;
  password?: string;
  notes?: string;
  folder?: string;
}

export interface CardData {
  brand?: string | null;
  last4?: string;
  cardholderName?: string;
  cardTitle?: string;
  expiry?: string;
  cvv?: string;
}

export interface CardOverlayProps {
  entries: CardEntry[];

  fieldType?: string | null;












  anchor?: HTMLElement | null;
}



























function resolveBrand(entry: CardEntry, cardData: CardData): CardBrand {
  const stored = (cardData.brand || "").toLowerCase().trim();
  if (stored === "visa" || stored === "mastercard" || stored === "amex" || stored === "discover") {
    return stored;
  }
  const fromBin = getCardBrand(entry.password || "");
  if (fromBin) return fromBin;
  return null;
}








function GenericCardIcon({ size = 28 }: {size?: number;}) {
  const w = size;
  const h = Math.round(size * 0.67);
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 28 19"
      style={{ flexShrink: 0, borderRadius: 3, display: "block" }}
      aria-hidden>
      
      <rect width="28" height="19" rx="3" fill="#3a3232" />
      <rect x="0" y="0" width="28" height="5" rx="3" fill="#1f1818" />
      <rect x="3" y="10" width="6" height="4" rx="1" fill="#5a4a4a" />
      <rect x="11" y="11" width="14" height="2" rx="1" fill="#5a4a4a" />
    </svg>);

}

/**
 * Position de l'overlay carte. Elle est toujours relative à l'iframe d'ancrage, puisque
 * usePosition interprète un rectangle fourni par rapport à l'ancre.
 * - Champ mesuré dans l'iframe (fieldRect) : l'overlay se place sous le champ réel.
 * - Sans mesure : le champ est estimé à partir de la hauteur de l'iframe.
 */
export function getCardOverlayPosition(
anchor: HTMLElement | null,
fieldType: string | null | undefined,
fieldRect?: {top: number;left: number;width: number;height: number;} | null)
: OverlayPosition {
  if (!anchor || anchor.tagName?.toLowerCase() !== "iframe") return {};
  if (fieldRect) return { align: "below", precomputedRect: fieldRect };
  const iframe = anchor as HTMLIFrameElement;
  const src = (iframe.src || "").toLowerCase();
  const rect = iframe.getBoundingClientRect();
  const isPaymentElement =
  /elements-inner-payment|payment-element|payment-method|__privateStripeFrame[0-9]+/.test(src) ||
  rect.height > 400;
  const isCardElement = /elements-inner-card/.test(src);
  let topOffset = 8;
  if (isPaymentElement) {
    let ratio = 0.28;
    if (fieldType === "expiry" || fieldType === "expiryMonth" || fieldType === "expiryYear") {
      ratio = 0.45;
    } else if (fieldType === "cvv") {
      ratio = 0.58;
    } else if (fieldType === "holder") {
      ratio = 0.7;
    }
    topOffset = Math.round(Math.min(Math.max(rect.height * ratio, 110), 260));
  } else if (isCardElement) {
    topOffset = 6;
  } else {
    topOffset = Math.round(Math.min(Math.max(rect.height * 0.15, 8), 80));
  }
  return { align: "below", precomputedRect: { top: topOffset, left: 0, width: rect.width, height: 0 } };
}

function parseCardData(entry: CardEntry): CardData {
  try {
    return JSON.parse(entry.notes || "{}") as CardData;
  } catch {
    return {};
  }
}

type CheckState = { spec: unknown; entry: CardEntry; kind: "stripe" | "incomplete" };

/** Vrai pour une adresse d'iframe Stripe (stripe.com ou un de ses sous-domaines). */
export function isStripeFrameUrl(src: string): boolean {
  try {
    const host = new URL(src).hostname.toLowerCase();
    return host === "stripe.com" || host.endsWith(".stripe.com");
  } catch {
    return false;
  }
}

function isStripeCardAnchor(anchor: HTMLElement | null | undefined): boolean {
  if (!anchor || anchor.tagName?.toLowerCase() !== "iframe") return false;
  return isStripeFrameUrl((anchor as HTMLIFrameElement).src || "");
}

/**
 * Nom affiché d'une carte. Ordre : le nom choisi à l'enregistrement (titre enregistré dans les
 * notes, comme le popup), puis le titulaire (comportement existant), puis le libellé de marque.
 */
export function cardDisplayName(entry: CardEntry, cardData: CardData): string {
  const chosen = (cardData.cardTitle || "").trim();
  if (chosen) return chosen;
  const holder = (cardData.cardholderName || "").trim();
  if (holder) return holder;
  return (entry.username || "").trim().replace(/\s+[•·]+\s+\d{4}$/, "");
}

/** Copie une valeur de carte, puis demande au background l'effacement du presse-papiers. */
async function copyCardValue(text: string): Promise<void> {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
  try {
    chrome.runtime.sendMessage({ type: "SCHEDULE_CLIPBOARD_CLEAR" }, () => {
      void chrome.runtime.lastError;
    });
  } catch {}
}

export function CardOverlay() {
  const { spec } = useOverlayState<CardOverlayProps>("card");
  const { t } = useLocale();



  const fallbackAnchor = useAnchor();
  const anchor = spec?.props.anchor ?? fallbackAnchor;
  const position = getCardOverlayPosition(anchor, spec?.props.fieldType, spec?.position?.precomputedRect ?? null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const { style } = usePosition(anchor, position, { width: 220, height: cardHeight });
  // Hauteur réelle de l'overlay : il se retourne au bord de la fenêtre, comme l'overlay de connexion.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const height = Math.max(root.offsetHeight, root.scrollHeight);
    setCardHeight((previous) => (previous === height ? previous : height));
  });
  useDismissable({
    enabled: Boolean(spec),
    anchor: anchor ?? null,
    overlayRef: rootRef,
    onClose: () => overlayManager.close("card", anchor ?? undefined)
  });

  const [check, setCheck] = useState<CheckState | null>(null);
  const activeCheck = check && check.spec === spec ? check : null;

  if (!spec) return null;

  const { entries = [] } = spec.props;

  const close = () => overlayManager.close("card");

  const handleClick = async (entry: CardEntry) => {
    const cardData = parseCardData(entry);
    const fullNumber = entry.password || "";
    const payload = {
      fullNumber,
      expiry: cardData.expiry || "",
      cvv: cardData.cvv || "",
      cardholderName: cardData.cardholderName || "",
      brand: cardData.brand || null
    };
    chrome.runtime.sendMessage(
      { type: "FILL_CARD", card: payload },
      () => {
        void chrome.runtime.lastError;
      }
    );

    let failed: string[] = [];
    try {
      const { fillCardFormOutcome, reautofillCardOnRefocus } = await import("../../../card-detect");
      const outcome = await fillCardFormOutcome(payload);
      failed = outcome.failed;
      reautofillCardOnRefocus(payload);
    } catch (err) {
      logger.error("[VK] card: local fill failed", err);
    }

    // Sur Stripe, le remplissage ne se confirme pas depuis l'extension : on le dit, l'utilisateur vérifie.
    if (isStripeCardAnchor(anchor)) {
      setCheck({ spec, entry, kind: "stripe" });
      return;
    }
    if (failed.length > 0) {
      setCheck({ spec, entry, kind: "incomplete" });
      return;
    }
    close();
  };

  const renderCheck = (current: CheckState) => {
    const data = parseCardData(current.entry);
    const number = current.entry.password || "";
    const buttonStyle = {
      display: "block",
      width: "100%",
      padding: "5px 6px",
      background: "transparent",
      color: theme.text,
      border: `1px solid ${theme.border}`,
      borderRadius: 6,
      fontSize: 11,
      cursor: "pointer",
      textAlign: "left" as const,
      boxSizing: "border-box" as const
    };
    return (
      <div data-vk-card-check style={{ display: "flex", flexDirection: "column", gap: 6, padding: "2px 2px 4px" }}>
        <p style={{ margin: 0, fontSize: 11, lineHeight: 1.4, color: theme.text, overflowWrap: "anywhere" }}>
          {t(current.kind === "stripe" ? "contentScript.card.stripeCheck" : "contentScript.card.fillIncomplete")}
        </p>
        <button type="button" data-vk-card-copy-number onClick={() => void copyCardValue(number)} style={buttonStyle}>
          {t("contentScript.card.copyNumber")}
        </button>
        {data.expiry ?
        <button type="button" data-vk-card-copy-expiry onClick={() => void copyCardValue(data.expiry || "")} style={buttonStyle}>
          {t("contentScript.card.copyExpiry")}
        </button> :
        null}
        {data.cvv ?
        <button type="button" data-vk-card-copy-cvv onClick={() => void copyCardValue(data.cvv || "")} style={buttonStyle}>
          {t("contentScript.card.copyCvv")}
        </button> :
        null}
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={t("contentScript.card.title")}
      data-vk-card
      style={{
        ...style,
        pointerEvents: "auto",
        background: theme.bgGradient,
        border: `1px solid ${theme.accentBorder}`,
        borderRadius: theme.radius,
        boxShadow: theme.shadow,
        color: theme.text,
        padding: "8px 8px 6px",
        width: 220,
        maxWidth: 240,
        minWidth: 220,
        fontSize: 12,
        fontFamily: theme.fontFamily,
        boxSizing: "border-box",
        overflow: "hidden",
        animation: "vk-overlay-pop 140ms cubic-bezier(0.16, 1, 0.3, 1)"
      }}>
      
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 4px 6px", minWidth: 0 }}>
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
            
            <rect x="1" y="4" width="22" height="16" rx="2" />
            <line x1="1" y1="10" x2="23" y2="10" />
          </svg>
        </div>
        <h2
          style={{
            flex: 1,
            minWidth: 0,
            margin: 0,
            fontSize: 12,
            fontWeight: 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap"
          }}>
          
          {t("contentScript.card.title")}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t("common.close")}
          data-vk-card-close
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
          
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      {activeCheck ? renderCheck(activeCheck) : entries.length === 0 ?
      <div
        data-vk-card-empty
        style={{
          color: theme.textMuted,
          textAlign: "center",
          padding: "12px 4px",
          fontSize: 11,
          overflowWrap: "anywhere"
        }}>
        
          {t("contentScript.card.empty")}
        </div> :

      entries.map((entry, i) => {
        const cardData = parseCardData(entry);
        const brand = resolveBrand(entry, cardData);
        const last4 = cardData.last4 || (entry.password || "").slice(-4) || "••••";
        const displayName = cardDisplayName(entry, cardData) || t("contentScript.card.title");
        return (
          <button
            key={entry.id ?? i}
            type="button"
            onClick={() => handleClick(entry)}
            data-vk-card-entry
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              width: "100%",
              margin: "2px 0",
              background: "transparent",
              color: theme.text,
              border: `1px solid ${theme.border}`,
              padding: "5px 6px",
              borderRadius: 6,
              fontSize: 11,
              cursor: "pointer",
              textAlign: "left",
              animationDelay: `${i * 42}ms`,
              minWidth: 0,
              boxSizing: "border-box",
              overflow: "hidden"
            }}
            onFocus={(e) => {
              e.currentTarget.style.outline = focusable.outline;
              e.currentTarget.style.boxShadow = focusable.boxShadow;
            }}
            onBlur={(e) => {
              e.currentTarget.style.outline = "none";
              e.currentTarget.style.boxShadow = "none";
            }}>
            
              {brand ?
            <CardBrandLogo brand={brand} size={28} /> :

            <GenericCardIcon size={28} />
            }
              <span style={{ flex: 1, minWidth: 0 }}>
                <span
                style={{
                  display: "block",
                  fontWeight: 500,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap"
                }}>
                
                  {displayName}
                </span>
                <span
                style={{
                  display: "block",
                  fontSize: 10,
                  color: theme.textMuted,
                  marginTop: 1
                }}>
                
                  •••• {last4}
                </span>
              </span>
              {}
              {cardData.cvv ?
            <button
              type="button"
              title={t("contentScript.card.copyCvv")}
              aria-label={t("contentScript.card.copyCvv")}
              data-vk-card-copy-cvv
              onClick={(e) => {
                e.stopPropagation();
                try {
                  void copyCardValue(cardData.cvv || "");
                } catch {}
              }}
              style={{
                background: "transparent",
                border: "none",
                color: theme.textMuted,
                cursor: "pointer",
                padding: 4,
                borderRadius: 6,
                lineHeight: 1,
                flexShrink: 0
              }}>
              
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                </button> :
            null}
            </button>);

      })
      }
    </div>);

}