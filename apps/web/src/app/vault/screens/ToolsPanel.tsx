"use client";

import { useState } from "react";
import { Tabs, type TabItem } from "@vaultkeepr/ui";
import type { VaultEntry } from "@vaultkeepr/core";
import { BreachPanel } from "./BreachPanel";
import { GeneratorPanel } from "./GeneratorPanel";
import { HealthPanel } from "./HealthPanel";
import type { GenHistoryItem } from "@/lib/vault-web/genHistory";
import { useVaultLocale } from "../i18n";

type ToolTab = "generator" | "health" | "breach";

interface ToolsPanelProps {
  entries: VaultEntry[];
}

export function ToolsPanel({ entries }: ToolsPanelProps) {
  const { t } = useVaultLocale();
  const [tab, setTab] = useState<ToolTab>("generator");
  // Memory-only generator history; lifted here so switching tabs does not wipe it.
  const [genHistory, setGenHistory] = useState<GenHistoryItem[]>([]);

  const tabs: TabItem[] = [
    { id: "generator", label: t("generatorTitle") },
    { id: "health", label: t("healthTitle") },
    { id: "breach", label: t("breachTitle") }
  ];

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-vk-text">{t("toolsTitle")}</h2>
      <Tabs tabs={tabs} active={tab} onChange={(id) => setTab(id as ToolTab)} />
      {tab === "generator" ? <GeneratorPanel history={genHistory} setHistory={setGenHistory} /> : null}
      {tab === "health" ? <HealthPanel entries={entries} /> : null}
      {tab === "breach" ? <BreachPanel entries={entries} /> : null}
    </div>
  );
}