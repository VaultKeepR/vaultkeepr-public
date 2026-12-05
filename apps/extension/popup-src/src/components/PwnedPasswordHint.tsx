import { useLocale } from "../context/LocaleContext";
import { usePwnedPasswordCheck } from "../hooks/usePwnedPasswordCheck";

function interpolate(template: string, count: number): string {
  return template.replace(/\{\{count\}\}/g, String(count));
}

export function PwnedPasswordHint({ password }: {password: string;}) {
  const { t } = useLocale();
  const state = usePwnedPasswordCheck(password);

  if (state.kind === "error") {
    return (
      <p className="detail-field-label" style={{ marginTop: 4, marginBottom: 0, color: "var(--vk-text-muted)", fontSize: 11 }}>
        {t("pwnedPassword.checkFailed")}
      </p>);

  }

  if (state.kind === "pwned") {
    return (
      <p className="detail-field-label" style={{ marginTop: 4, marginBottom: 0, color: "#f87171", fontSize: 11, fontWeight: 600 }}>
        {interpolate(t("pwnedPassword.found"), state.count)}
      </p>);

  }

  return null;
}