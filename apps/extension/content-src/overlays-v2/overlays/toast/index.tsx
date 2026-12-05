












import { useEffect } from "react";
import { useOverlayState } from "../../core/useOverlayState";
import { useTimers } from "../../core/useTimers";
import { overlayManager } from "../../core/OverlayManager";
import { theme } from "../../core/theme";
import { useFloaterStack, floaterStackStyle } from "../../core/useFloaterStack";

export interface ToastProps {
  message: string;
  durationMs?: number;
}

export function ToastOverlay() {
  const { spec } = useOverlayState<ToastProps>("toast");
  const { setTimeout } = useTimers();
  const stack = useFloaterStack();

  useEffect(() => {
    if (!spec) return;
    const duration = spec.props.durationMs ?? 3000;
    const cancel = setTimeout(() => {
      overlayManager.close("toast");
    }, duration);
    return cancel;
  }, [spec, setTimeout]);

  useEffect(() => {
    if (spec) stack.invalidate();




  }, [spec, stack.invalidate]);

  if (!spec) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-vk-toast
      data-vk-floater-kind="toast"
      style={floaterStackStyle(stack, "toast", {
        padding: "10px 14px",
        borderRadius: theme.radius,
        background: theme.bgGradient,
        color: theme.text,
        border: `1px solid ${theme.accentBorder}`,
        boxShadow: theme.shadow,
        fontSize: theme.fontSize,
        fontFamily: theme.fontFamily,
        display: "flex",
        alignItems: "center",
        gap: 10,
        maxWidth: 360,
        minWidth: 200,
        width: "auto",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)"
      })}>
      
      <span
        style={{
          flexShrink: 0,
          width: 22,
          height: 22,
          borderRadius: 7,
          background: `linear-gradient(135deg, ${theme.accent}, ${theme.accentHover})`,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: theme.accentGlow
        }}>
        
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden>
          
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
      <span style={{ lineHeight: 1.35, minWidth: 0, overflowWrap: "anywhere", fontWeight: 500 }}>
        {spec.props.message}
      </span>
    </div>);

}