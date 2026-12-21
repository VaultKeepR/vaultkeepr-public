import Link from "next/link";
import { APP_NAME } from "@/lib/branding";

interface LegalLanguageSwitchProps {
  current: "en" | "fr";
  enPath: string;
  frPath: string;
}





export function LegalLanguageSwitch({ current, enPath, frPath }: LegalLanguageSwitchProps) {
  return (
    <div className="flex items-center gap-1 text-xs">
      <Link
        href={enPath}
        className={current === "en" ? "text-vk-text font-semibold" : "text-vk-muted hover:text-vk-text transition-colors"}>

        English
      </Link>
      <span className="text-vk-muted/40">/</span>
      <Link
        href={frPath}
        className={current === "fr" ? "text-vk-text font-semibold" : "text-vk-muted hover:text-vk-text transition-colors"}>

        Français
      </Link>
    </div>);

}
