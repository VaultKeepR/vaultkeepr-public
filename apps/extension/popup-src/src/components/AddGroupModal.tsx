import { useState, useEffect, useRef } from "react";
import { useLocale } from "../context/LocaleContext";

interface AddGroupModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (name: string) => void;
  existingGroups: string[];
}

export function AddGroupModal({ open, onClose, onConfirm, existingGroups }: AddGroupModalProps) {
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName("");
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t("addForm.groupNameRequired"));
      return;
    }
    if (existingGroups.includes(trimmed)) {
      setError(t("addForm.groupExists") || "Ce groupe existe déjà");
      return;
    }
    onConfirm(trimmed);
    onClose();
  };

  if (!open) return null;

  return (
    <div className="locked-modal-overlay" onClick={onClose}>
      <div className="locked-modal" onClick={(e) => e.stopPropagation()}>
        <div className="locked-modal-header">
          <span>{t("addForm.newGroup")}</span>
          <button type="button" className="btn-close" onClick={onClose}>×</button>
        </div>
        <div className="locked-modal-body">
          <input
            ref={inputRef}
            type="text"
            className="add-input"
            placeholder={t("addForm.groupNamePlaceholder")}
            value={name}
            onChange={(e) => {setName(e.target.value);setError(null);}}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            autoComplete="off" />
          
          {error && <p style={{ margin: 0, fontSize: 12, color: "var(--vk-destructive)" }}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button type="button" className="settings-btn settings-btn-ghost" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="settings-btn settings-btn-primary" onClick={handleSubmit}>
              {t("common.add")}
            </button>
          </div>
        </div>
      </div>
    </div>);

}