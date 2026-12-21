import { Key, Cloud, Settings, Share2, Zap, AtSign, type LucideIcon } from "lucide-react";

export type PanelId = "vault" | "cloud" | "alias" | "share" | "tools" | "settings";

export interface PanelDef {
  id: PanelId;
  labelKey: string;
  icon: LucideIcon;
}

export const PANELS: PanelDef[] = [
  { id: "vault", labelKey: "navVault", icon: Key },
  { id: "cloud", labelKey: "navCloud", icon: Cloud },
  { id: "alias", labelKey: "navAlias", icon: AtSign },
  { id: "share", labelKey: "navShare", icon: Share2 },
  { id: "tools", labelKey: "navTools", icon: Zap },
  { id: "settings", labelKey: "navSettings", icon: Settings }
];
