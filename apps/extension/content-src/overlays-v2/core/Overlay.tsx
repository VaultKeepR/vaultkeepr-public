








import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@vaultkeepr/ui";
import { usePosition } from "./usePosition";
import { useTimers } from "./useTimers";
import { useFocusRing } from "./useFocusRing";
import { theme, zIndexOverlay } from "./theme";
import type { OverlayPosition } from "./types";

export interface OverlayProps {
  anchor?: HTMLElement | null;
  position?: OverlayPosition;

  autofocus?: boolean;

  closeOnEscape?: boolean;

  title?: ReactNode;

  onClose: () => void;
  children: ReactNode;

  ariaLabel?: string;

  className?: string;

  sizeRef?: React.RefObject<{width: number;height: number;}>;
}

export function Overlay({
  anchor,
  position,
  autofocus = true,
  closeOnEscape = true,
  title,
  onClose,
  children,
  ariaLabel,
  className,
  sizeRef
}: OverlayProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { setTimeout, clearAll } = useTimers();


  const size = sizeRef?.current ?? null;
  const { style } = usePosition(anchor, position, size);


  useEffect(() => {
    if (!autofocus) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const cancel = setTimeout(() => {
      const closeBtn = ref.current?.querySelector<HTMLElement>(
        "[data-vk-overlay-close]"
      );
      closeBtn?.focus();
    }, 0);
    return () => {
      cancel();
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [autofocus, setTimeout]);


  useEffect(() => {
    if (!closeOnEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      clearAll();
    };
  }, [closeOnEscape, onClose, clearAll]);


  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const focusables = Array.from(
        el.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((n) => !n.hasAttribute("disabled"));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || active === el)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div
      ref={ref}
      style={style}
      role="dialog"
      aria-label={ariaLabel ?? (typeof title === "string" ? title : undefined)}
      aria-modal="true"
      data-vk-overlay
      className={cn(
        "vk-floating-root pointer-events-auto",
        "rounded-xl border border-white/10 bg-slate-900/95 text-slate-100 shadow-2xl backdrop-blur-md",
        "text-sm",
        className
      )}>
      
      {title &&
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <h2 className="text-sm font-semibold tracking-wide">{title}</h2>
          <button
          type="button"
          data-vk-overlay-close
          aria-label="Close"
          onClick={onClose}
          className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30">
          
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      }
      <div className="p-3">{children}</div>
    </div>);

}

export interface FloaterProps {

  anchor?: HTMLElement | null;

  slot?: "top" | "bottom";
  onClose: () => void;
  children: ReactNode;
  ariaLabel?: string;
  className?: string;

  edgeOffset?: number;
}





export function Floater({
  anchor,
  slot = "top",
  onClose,
  children,
  ariaLabel,
  className,
  edgeOffset = 16
}: FloaterProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { style: anchorStyle } = usePosition(anchor);


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);


  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (ref.current && ref.current.contains(t)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("touchstart", onDown, { capture: true, passive: true });
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("touchstart", onDown, { capture: true, passive: true } as EventListenerOptions);
    };
  }, [onClose]);

  const fixedStyle =
  !anchor ?
  {
    position: "fixed" as const,
    top: slot === "top" ? edgeOffset : undefined,
    bottom: slot === "bottom" ? edgeOffset : undefined,
    right: edgeOffset,
    zIndex: zIndexOverlay
  } :
  anchorStyle;

  return (
    <div
      ref={ref}
      style={fixedStyle}
      role="status"
      aria-label={ariaLabel}
      data-vk-floater
      className={cn(
        "vk-floating-root pointer-events-auto",
        "rounded-xl border border-white/10 bg-slate-900/95 text-slate-100 shadow-2xl backdrop-blur-md",
        "text-sm",
        className
      )}>
      
      <div className="flex items-start gap-2 p-3">
        <div className="flex-1">{children}</div>
        <button
          type="button"
          data-vk-floater-close
          aria-label="Close"
          onClick={onClose}
          className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/30">
          
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>);

}











export interface CloseButtonProps {
  onClose: () => void;
  label?: string;
  size?: number;
  dataAttr?: string;
}

export function CloseButton({
  onClose,
  label = "Close",
  size = 14,
  dataAttr
}: CloseButtonProps) {
  const ring = useFocusRing();
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label={label}
      data-vk-close=""
      {...dataAttr ? { [dataAttr]: "" } : {}}
      style={{
        background: "transparent",
        border: "none",
        cursor: "pointer",
        padding: 4,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        flexShrink: 0,
        lineHeight: 1,
        color: theme.textMuted,
        transition: "background 120ms, color 120ms"
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = theme.surfaceHover;
        e.currentTarget.style.color = theme.text;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
        e.currentTarget.style.color = theme.textMuted;
      }}
      {...ring}>
      
      <svg
        width={size}
        height={size}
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
    </button>);

}













export interface OverlayHeaderProps {
  icon?: React.ReactNode;
  title: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  accent?: string;


  padding?: string;
  closeDataAttr?: string;
}

export function OverlayHeader({
  icon,
  title,
  onClose,
  closeLabel,
  accent = theme.accent,
  padding = "12px 14px",
  closeDataAttr
}: OverlayHeaderProps) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding,
        minWidth: 0,
        borderBottom: `1px solid ${theme.border}`
      }}>
      
      {icon &&
      <div
        style={{
          width: 26,
          height: 26,
          borderRadius: 8,
          background: `linear-gradient(135deg, ${accent}, ${theme.accentHover})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          boxShadow: theme.accentGlow
        }}>
        
          {icon}
        </div>
      }
      <h2
        style={{
          flex: 1,
          minWidth: 0,
          margin: 0,
          fontSize: theme.fontSize,
          fontWeight: 600,
          color: theme.text,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }}>
        
        {title}
      </h2>
      <CloseButton
        onClose={onClose}
        label={closeLabel}
        size={14}
        dataAttr={closeDataAttr} />
      
    </div>);

}