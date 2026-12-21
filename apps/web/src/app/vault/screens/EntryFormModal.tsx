"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Input, Modal } from "@vaultkeepr/ui";
import { getEntryGroupLabel, type VaultEntry } from "@vaultkeepr/core";
import { useVaultLocale } from "../i18n";
import {
  FORM_GROUP_IDS,
  FOLDER_NONE,
  entryFromForm,
  formFieldsForGroup,
  groupFromEntry,
  isBuiltinFolderId,
  localizedFolderName,
  strengthLabelKey,
  strengthScore,
  valuesFromEntry,
  type FormCustomField,
  type FormFieldDef,
  type FormSelectOption
} from "./formHelpers";
import { PasswordGeneratorField } from "./PasswordGeneratorField";

interface EntryFormModalProps {
  initial?: VaultEntry | null;
  folderOptions?: FormSelectOption[];
  defaultFolderId?: string;
  onSubmit(values: Omit<VaultEntry, "id">): void;
  onClose(): void;
}

const inputClass =
  "w-full rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-2.5 text-sm text-vk-text placeholder:text-vk-muted transition duration-200 ease-vk focus:border-vk-border-focus focus:ring-2 focus:ring-vk-accent-soft focus:outline-none";

const labelClass = "flex flex-col gap-1 text-xs font-medium text-vk-muted";

const selectClass =
  "h-9 w-full rounded-vk-sm border border-vk-border bg-vk-surface px-2.5 text-sm text-vk-text transition ease-vk focus:border-vk-border-focus focus:outline-none focus:ring-2 focus:ring-vk-accent";

const STRENGTH_COLORS = [
  "bg-vk-destructive",
  "bg-vk-destructive",
  "bg-vk-warning",
  "bg-vk-warning",
  "bg-vk-success"
];

export function EntryFormModal({ initial, folderOptions, defaultFolderId, onSubmit, onClose }: EntryFormModalProps) {
  const { t } = useVaultLocale();
  const initialGroup = groupFromEntry(initial ?? null);
  const initialFolder = initial?.folder ?? "";
  const [groupId, setGroupId] = useState<string>(initialGroup);
  const [values, setValues] = useState<Record<string, string>>(() => ({
    ...valuesFromEntry(initialGroup, initial ?? null),
    folder: initial
      ? initialFolder && !isBuiltinFolderId(initialFolder)
        ? initialFolder
        : FOLDER_NONE
      : defaultFolderId || FOLDER_NONE
  }));
  const [customFields, setCustomFields] = useState<FormCustomField[]>(() =>
    (initial?.customFields ?? []).map((field) => ({ name: field.name, value: field.value, type: field.type }))
  );

  const showCustomFields = groupId === "identifiants";
  const fields = formFieldsForGroup(groupId);
  const strength = strengthScore(values.password ?? "");

  const setValue = (key: string, next: string) =>
    setValues((prev) => ({ ...prev, [key]: next }));

  const updateCustomField = (index: number, part: "name" | "value", next: string) =>
    setCustomFields((prev) =>
      prev.map((field, i) => (i === index ? { ...field, [part]: next } : field))
    );

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(entryFromForm(groupId, values, initial ?? null, showCustomFields ? customFields : undefined));
  };

  const renderField = (field: FormFieldDef): ReactNode => {
    const value = values[field.key] ?? "";
    const id = `entry-form-${field.key}`;
    const label = t(field.labelKey ?? "titleLabel");
    const onChange = (e: { target: { value: string } }) => setValue(field.key, e.target.value);
    if (field.type === "textarea") {
      return (
        <label key={field.key} className={labelClass} htmlFor={id}>
          {label}
          <textarea
            id={id}
            rows={4}
            required={groupId === "notes" && field.key === "notes"}
            value={value}
            onChange={onChange}
            autoComplete="off"
            className={inputClass}
          />
        </label>
      );
    }
    if (field.type === "select") {
      return (
        <label key={field.key} className={labelClass} htmlFor={id}>
          {label}
          <select id={id} value={value} onChange={onChange} className={selectClass}>
            {(field.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      );
    }
    if (groupId === "identifiants" && field.key === "password") {
      return (
        <div key={field.key} className="flex flex-col gap-2">
          <span className="text-xs font-medium text-vk-muted">{label}</span>
          <PasswordGeneratorField
            value={value}
            onChange={(next) => setValue(field.key, next)}
            id={id}
            testId="entry-password"
          />
          <div data-testid="form-strength" className="flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className={`h-1.5 flex-1 rounded-full ${i < strength ? STRENGTH_COLORS[strength] : "bg-vk-border"}`}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-vk-muted">{t(strengthLabelKey(strength))}</span>
          </div>
        </div>
      );
    }
    return (
      <label key={field.key} className={labelClass} htmlFor={id}>
        {label}
        <Input
          id={id}
          type={field.type === "password" ? "password" : "text"}
          required={
            (groupId === "identifiants" && (field.key === "username" || field.key === "password")) ||
            (groupId === "cartes" && field.key === "number") ||
            (groupId === "seeds" && field.key === "seed")
          }
          data-testid={groupId === "identifiants" ? `entry-${field.key}` : undefined}
          autoComplete={field.type === "password" ? "new-password" : "off"}
          value={value}
          onChange={onChange}
        />
      </label>
    );
  };

  return (
    <Modal open onClose={onClose} title={initial ? t("editEntry") : t("addEntry")}>
      <form className="flex max-h-[calc(100vh-8.5rem)] flex-col gap-3 overflow-y-auto pr-1 scrollbar-none" onSubmit={submit}>
        <label className={labelClass} htmlFor="entry-form-type">
          {t("entryTypeLabel")}
          <select
            id="entry-form-type"
            data-testid="form-type-select"
            value={groupId}
            disabled={Boolean(initial)}
            title={initial ? t("entryTypeFixedHint") : undefined}
            onChange={(e) => setGroupId(e.target.value)}
            className={selectClass}
          >
            {FORM_GROUP_IDS.map((id) => (
              <option key={id} value={id}>
                {localizedFolderName(id, getEntryGroupLabel(id), t)}
              </option>
            ))}
          </select>
        </label>
        {folderOptions ? (
          <label className={labelClass} htmlFor="entry-form-folder">
            {t("folderLabel")}
            <select
              id="entry-form-folder"
              data-testid="form-folder-select"
              value={values.folder ?? FOLDER_NONE}
              onChange={(e) => setValue("folder", e.target.value)}
              className={selectClass}
            >
              {folderOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {fields.map(renderField)}
        {showCustomFields ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-vk-muted">{t("customFieldsLabel")}</span>
            {customFields.map((field, index) => (
              <div
                key={index}
                data-testid={`form-field-custom-${field.name}`}
                className="flex items-center gap-2"
              >
                <Input
                  type="text"
                  value={field.name}
                  onChange={(e) => updateCustomField(index, "name", e.target.value)}
                  placeholder={t("fieldNameLabel")}
                  aria-label={`${t("fieldNameLabel")} ${index + 1}`}
                  autoComplete="off"
                />
                <Input
                  type="text"
                  value={field.value}
                  onChange={(e) => updateCustomField(index, "value", e.target.value)}
                  placeholder={t("fieldValueLabel")}
                  aria-label={`${t("fieldValueLabel")} ${index + 1}`}
                  autoComplete="off"
                />
                <Button
                  type="button"
                  data-testid={`form-remove-field-${field.name}`}
                  aria-label={t("removeField")}
                  onClick={() => setCustomFields((prev) => prev.filter((_, i) => i !== index))}
                  variant="secondary"
                  className="shrink-0 px-3 py-2.5 text-vk-muted hover:text-vk-destructive"
                >
                  ×
                </Button>
              </div>
            ))}
            <Button
              type="button"
              data-testid="form-add-field"
              onClick={() => setCustomFields((prev) => [...prev, { name: "", value: "", type: "text" }])}
              variant="secondary"
              size="sm"
              className="self-start"
            >
              {t("addField")}
            </Button>
          </div>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" onClick={onClose} variant="secondary">
            {t("cancel")}
          </Button>
          <Button variant="accent-ink" type="submit" data-testid="entry-submit">
            {t("save")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
