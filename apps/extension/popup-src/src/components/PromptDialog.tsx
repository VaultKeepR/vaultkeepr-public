import { useEffect, useRef, useState } from "react";
import { useLocale } from "../context/LocaleContext";

interface PromptDialogProps {
  open: boolean;
  title: string;
  message: string;
  placeholder?: string;
  inputType?: "text" | "password";
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

export function PromptDialog({
  open,
  title,
  message,
  placeholder,
  inputType = "password",
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel
}: PromptDialogProps) {
  const { t } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");

  useEffect(() => {
    if (open) {
      setValue("");
      setTimeout(() => inputRef.current?.focus(), 50);
    }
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

  const handleSubmit = () => {
    if (value.trim()) onConfirm(value.trim());
  };

  return (
    <div className="vk-dialog-overlay" onClick={onCancel}>
      <div className="vk-dialog" onClick={(e) => e.stopPropagation()}>
        <h3 className="vk-dialog-title">{title}</h3>
        <p className="vk-dialog-message">{message}</p>
        <input
          ref={inputRef}
          type={inputType}
          className="vk-dialog-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder || ""}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }} />
        
        <div className="vk-dialog-actions">
          <button
            type="button"
            className="vk-dialog-btn vk-dialog-btn--ghost"
            onClick={onCancel}>
            
            {cancelLabel || t("common.cancel")}
          </button>
          <button
            type="button"
            className="vk-dialog-btn vk-dialog-btn--primary"
            onClick={handleSubmit}
            disabled={!value.trim()}>
            
            {confirmLabel || t("common.save")}
          </button>
        </div>
      </div>
    </div>);

}