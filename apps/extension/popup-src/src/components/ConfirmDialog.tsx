import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { useLocale } from "../context/LocaleContext";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = "default",
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const { t } = useLocale();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) cancelRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="vk-dialog-overlay" onClick={onCancel}>
      <div className="vk-dialog" onClick={(e) => e.stopPropagation()}>
        {variant === "danger" &&
        <div className="vk-dialog-icon vk-dialog-icon--danger">
            <AlertTriangle size={20} strokeWidth={1.5} />
          </div>
        }
        <h3 className="vk-dialog-title">{title}</h3>
        <p className="vk-dialog-message">{message}</p>
        <div className="vk-dialog-actions">
          <button
            ref={cancelRef}
            type="button"
            className="vk-dialog-btn vk-dialog-btn--ghost"
            onClick={onCancel}>
            
            {cancelLabel || t("common.cancel")}
          </button>
          <button
            type="button"
            className={`vk-dialog-btn ${variant === "danger" ? "vk-dialog-btn--danger" : "vk-dialog-btn--primary"}`}
            onClick={onConfirm}>
            
            {confirmLabel || t("common.save")}
          </button>
        </div>
      </div>
    </div>);

}