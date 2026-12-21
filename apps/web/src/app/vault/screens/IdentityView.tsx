"use client";

import { useState } from "react";
import { useToasts } from "@vaultkeepr/ui";
import { useVaultLocale, type VaultMessageKey } from "../i18n";
import type { IdentityRow } from "./identityFields";
import { useCopyFlash } from "./useCopyFlash";

const SENSITIVE_MASK = "********";

const identityLabels: Record<string, VaultMessageKey> = {
  civility: "identityCivility",
  firstName: "identityFirstName",
  lastName: "identityLastName",
  email: "identityEmail",
  phone: "identityPhone",
  birthDate: "identityBirthDate",
  address: "identityAddress",
  postalCode: "identityPostalCode",
  city: "identityCity",
  country: "identityCountry"
};

interface IdentityViewProps {
  rows: IdentityRow[];
  onCopy?: (row: IdentityRow) => void;
}

export function IdentityView({ rows, onCopy }: IdentityViewProps) {
  const { t } = useVaultLocale();
  const { push } = useToasts();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const { copied, failed, copy } = useCopyFlash();

  const handleCopy = async (row: IdentityRow) => {
    if (await copy(row.value, row.key, { clear: row.sensitive === true })) {
      push(t("copied"), "success");
      onCopy?.(row);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map((row) => {
        const label = identityLabels[row.key];
        if (!label) return null;
        const shown = !row.sensitive || revealed[row.key];
        return (
          <div key={row.key} data-testid={`detail-identity-${row.key}`} className="flex flex-col gap-1">
            <span className="text-xs font-medium text-vk-muted">{t(label)}</span>
            <div className="flex items-center gap-2">
              <span className={`break-all text-vk-text ${row.sensitive ? "font-mono" : ""}`}>
                {shown ? row.value : SENSITIVE_MASK}
              </span>
              {row.sensitive ? (
                <button
                  type="button"
                  data-testid={`detail-identity-reveal-${row.key}`}
                  onClick={() => setRevealed((prev) => ({ ...prev, [row.key]: !prev[row.key] }))}
                  className="rounded-vk-sm border border-vk-border px-2 py-0.5 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
                >
                  {revealed[row.key] ? t("hidePassword") : t("showPassword")}
                </button>
              ) : null}
              <button
                type="button"
                data-testid={`detail-identity-copy-${row.key}`}
                onClick={() => {
                  void handleCopy(row);
                }}
                className="rounded-vk-sm border border-vk-border px-2 py-1 text-xs font-medium text-vk-muted transition ease-vk hover:bg-vk-surface-hover hover:text-vk-text"
              >
                {copied === row.key ? t("copied") : failed === row.key ? t("copyFailed") : t("copy")}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
