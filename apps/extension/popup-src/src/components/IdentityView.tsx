import { useVault } from "../context/VaultContext";
import { User, Plus } from "lucide-react";
import { useLocale } from "../context/LocaleContext";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirmDialog } from "../hooks/useConfirmDialog";
import { isIdentityFolder } from "../lib/entries";

function nameOf(id: {firstName?: string;lastName?: string;email?: string;}, t: (k: string) => string) {
  const p = [id.firstName, id.lastName].filter(Boolean);
  return p.length ? p.join(" ") : id.email || t("common.noName");
}

export function IdentityView() {
  const { t } = useLocale();
  const v = useVault();
  const {
    identities,
    selectedIdentityIndex,
    setSelectedIdentityIndex,
    selectedIdentity,
    fillIdentity,
    beginAddIdentity,
    deleteEntry,
    entries
  } = v;
  const identityEntries = entries.filter((e) => isIdentityFolder(e.folder));
  const currentEntry = selectedIdentity ?
  identityEntries.find((e) => e.id === selectedIdentity.id) ?? identityEntries[selectedIdentityIndex] ?? null :
  null;
  const confirmDialog = useConfirmDialog();

  if (identities.length === 0) {
    return (
      <div className="main-view">
        <div className="main" style={{ height: 500 }}>
          <div className="list-pane">
            <div className="identity-list-header"><span className="list-section-title">{t("header.identities")}</span></div>
            <div className="identities-list"><div className="empty-detail" style={{ padding: 12 }}>{t("identity.noIdentityFound")}</div></div>
          </div>
          <div className="detail-pane"><div className="detail-content"><div className="empty-detail"><p>{t("identity.createFirstIdentityHint")}</p></div></div></div>
        </div>
      </div>);

  }

  const id = selectedIdentity!;
  const fullName = [id.firstName, id.lastName].filter(Boolean).join(" ") || "—";

  return (
    <div className="main-view">
      <div className="main" style={{ height: 500 }}>
        <div className="list-pane">
          <div className="identity-list-header">
            <span className="list-section-title">{t("header.identities")}</span>
            <div className="identity-actions">
              <button type="button" className="btn-export-import" style={{ display: "flex", alignItems: "center", gap: 4 }} onClick={() => beginAddIdentity(null)}>
                <Plus size={14} />
                {t("vault.newEntryShort")}
              </button>
            </div>
          </div>
          <div className="identities-list">
            {identities.map((identity, i) =>
            <div key={identity.id} className={"list-item" + (i === selectedIdentityIndex ? " selected" : "")} onClick={() => setSelectedIdentityIndex(i)} role="button" tabIndex={0}>
                <div className="list-item-icon"><User size={16} strokeWidth={2} /></div>
                <div className="list-item-text">
                  <div className="list-item-title">{nameOf(identity, t)}</div>
                  <div className="list-item-sub">{identity.email || "—"}</div>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="detail-pane">
          <div className="detail-content">
            <div className="detail-header"><div className="detail-title">{fullName}</div></div>
            <div className="detail-section">
              <div className="detail-section-title">{t("detailPane.identity")}</div>
              {id.firstName && <div className="detail-field"><div className="detail-field-content"><div className="detail-field-label">{t("identityForm.firstName")}</div><div className="detail-field-value">{id.firstName}</div></div></div>}
              {id.lastName && <div className="detail-field"><div className="detail-field-content"><div className="detail-field-label">{t("identityForm.lastName")}</div><div className="detail-field-value">{id.lastName}</div></div></div>}
              <div className="detail-field"><div className="detail-field-content"><div className="detail-field-label">{t("identityForm.email")}</div><div className="detail-field-value">{id.email || "—"}</div></div></div>
              <div className="detail-field"><div className="detail-field-content"><div className="detail-field-label">{t("identityForm.phone")}</div><div className="detail-field-value">{id.phone || "—"}</div></div></div>
              <div className="action-bar" style={{ marginTop: 20 }}>
                <button type="button" className="btn-fill" onClick={() => fillIdentity(id)}>{t("detailPane.fillForm")}</button>
              </div>
              {currentEntry &&
              <div className="detail-actions" style={{ marginTop: 12, display: "flex", gap: 8 }}>
                  <button type="button" className="btn-edit" onClick={() => beginAddIdentity(currentEntry.id)}>{t("common.edit")}</button>
                  <button type="button" className="btn-delete" onClick={() =>
                confirmDialog.ask({
                  title: t("common.delete"),
                  message: t("common.deleteConfirm"),
                  variant: "danger",
                  confirmLabel: t("common.delete"),
                  onConfirm: () => deleteEntry(currentEntry)
                })
                }>{t("common.delete")}</button>
                </div>
              }
            </div>
          </div>
        </div>
        <ConfirmDialog
          open={confirmDialog.open}
          title={confirmDialog.req?.title || ""}
          message={confirmDialog.req?.message || ""}
          variant={confirmDialog.req?.variant || "danger"}
          confirmLabel={confirmDialog.req?.confirmLabel}
          cancelLabel={confirmDialog.req?.cancelLabel}
          onConfirm={() => {
            confirmDialog.req?.onConfirm();
            confirmDialog.close();
          }}
          onCancel={confirmDialog.close} />
        
      </div>
    </div>);

}