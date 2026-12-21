"use client";

import { useEffect, useRef, useState } from "react";
import { Banner, Button, Input, useToasts } from "@vaultkeepr/ui";
import {
  checkEmailBreaches,
  checkVaultBreaches,
  type BreachReport,
  type BreachResult,
  type EmailBreachResult,
  type VaultEntry
} from "@vaultkeepr/core";
import { useVault } from "@/lib/vault-web/useVault";
import { useVaultLocale } from "../i18n";
import { PANIC_BLUR_CLASS, useSettings } from "./settingsStore";

const EMAIL_CHECK_DELAY_MS = 500;

interface BreachPanelProps {
  entries: VaultEntry[];
}

function BreachResultList({ results }: { results: BreachResult[] }) {
  const { settings } = useSettings();
  const blurClass = settings.panicMode ? PANIC_BLUR_CLASS : "";
  return (
    <ul className="flex flex-col gap-2">
      {results.map((result) => (
        <li
          key={result.entryId}
          tabIndex={0}
          className={`group rounded-vk-sm border p-3 ${
            result.breachCount > 0
              ? "border-vk-destructive bg-vk-destructive-soft"
              : "border-vk-border bg-vk-surface"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`truncate text-sm text-vk-text ${blurClass}`}>{result.url || result.username}</span>
            <span
              title={result.error ?? undefined}
              className={
                !result.checked
                  ? "text-xs text-vk-warning"
                  : result.breachCount > 0
                    ? "text-xs font-semibold text-vk-destructive"
                    : "text-xs text-vk-success"
              }
            >
              {result.checked ? result.breachCount : "?"}
            </span>
          </div>
          {result.username ? (
            <span className={`block truncate text-xs text-vk-muted ${blurClass}`}>{result.username}</span>
          ) : null}
          {result.error ? (
            <span className="block truncate text-xs text-vk-warning">{result.error}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function BreachPanel({ entries }: BreachPanelProps) {
  const { t } = useVaultLocale();
  const { state, saveVault } = useVault();
  const { push } = useToasts();
  const vault = state.vault;
  const monitoredEmails = vault?.monitoredEmails ?? [];
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<BreachResult[]>([]);
  const [report, setReport] = useState<BreachReport | null>(null);
  const [error, setError] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [monitorInput, setMonitorInput] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailResults, setEmailResults] = useState<EmailBreachResult[]>([]);
  const [emailError, setEmailError] = useState(false);
  const emailAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      emailAbortRef.current?.abort();
    };
  }, []);

  const startScan = () => {
    if (scanning) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setScanning(true);
    setError(false);
    setReport(null);
    setResults([]);
    setProgress({ done: 0, total: 0 });
    void (async () => {
      try {
        const result = await checkVaultBreaches(entries, {
          delayMs: 400,
          signal: controller.signal,
          onProgress: (item, index, total) => {
            if (controller.signal.aborted) return;
            setProgress({ done: index + 1, total });
            setResults((prev) => [...prev, item]);
          }
        });
        if (controller.signal.aborted) return;
        setReport(result);
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
      } finally {
        if (!controller.signal.aborted) setScanning(false);
      }
    })();
  };

  const commitMonitoredEmails = async (emails: string[]): Promise<void> => {
    if (!vault) return;
    try {
      await saveVault({ ...vault, monitoredEmails: emails });
    } catch {
      push(t("saveFailedToast"), "danger");
    }
  };

  const addMonitoredEmail = (): void => {
    const value = monitorInput.trim().toLowerCase();
    if (!value || !value.includes("@") || monitoredEmails.includes(value)) return;
    setMonitorInput("");
    void commitMonitoredEmails([...monitoredEmails, value]);
  };

  const removeMonitoredEmail = (email: string): void => {
    void commitMonitoredEmails(monitoredEmails.filter((e) => e !== email));
  };

  const runEmailCheck = (): void => {
    if (emailBusy || monitoredEmails.length === 0) return;
    const controller = new AbortController();
    emailAbortRef.current = controller;
    setEmailBusy(true);
    setEmailError(false);
    setEmailResults([]);
    void (async () => {
      const collected: EmailBreachResult[] = [];
      try {
        for (let i = 0; i < monitoredEmails.length; i += 1) {
          if (controller.signal.aborted) return;
          const single = await checkEmailBreaches([monitoredEmails[i]], { signal: controller.signal });
          if (controller.signal.aborted) return;
          const result = single.results[0];
          if (result) {
            collected.push(result);
            setEmailResults([...collected]);
          }
          if (i < monitoredEmails.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, EMAIL_CHECK_DELAY_MS));
          }
        }
      } catch {
        if (!controller.signal.aborted) setEmailError(true);
      } finally {
        if (!controller.signal.aborted) setEmailBusy(false);
        if (emailAbortRef.current === controller) emailAbortRef.current = null;
      }
    })();
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-vk-text">{t("breachTitle")}</h2>
      <p className="text-xs text-vk-muted">{t("hibpNote")}</p>
      {error ? <Banner tone="danger">{t("errorGeneric")}</Banner> : null}
      <Button variant="accent-ink"
        type="button"
        data-testid="start-breach-scan"
        onClick={startScan}
        disabled={scanning}
      >
        {scanning ? t("scanning") : t("startScan")}
      </Button>
      {scanning ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-vk-warning">
            {t("scanning")}
            {progress.total > 0 ? ` ${progress.done} / ${progress.total}` : ""}
          </p>
          {results.length > 0 ? <BreachResultList results={results} /> : null}
        </div>
      ) : null}
      {report ? (
        <div data-testid="breach-report" className="flex flex-col gap-2">
          <p
            className={`text-sm font-semibold ${
              report.breachedCount > 0 ? "text-vk-destructive" : "text-vk-success"
            }`}
          >
            {report.breachedCount > 0
              ? `${report.breachedCount} ${t("breachesFound")}`
              : t("noBreaches")}
          </p>
          {report.results.length > 0 ? <BreachResultList results={report.results} /> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 border-t border-vk-border pt-4">
        <span className="text-sm font-semibold text-vk-text">{t("emailMonitorTitle")}</span>
        <p className="text-xs text-vk-muted">{t("emailMonitorNote")}</p>
        <div className="flex gap-2">
          <Input
            type="email"
            data-testid="email-monitor-input"
            value={monitorInput}
            placeholder={t("emailMonitorPlaceholder")}
            onChange={(e) => setMonitorInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addMonitoredEmail();
            }}
            className="min-w-0 flex-1 px-3 py-1.5"
          />
          <Button
            type="button"
            data-testid="email-monitor-add"
            onClick={addMonitoredEmail}
            variant="secondary"
            size="sm"
            className="text-sm"
          >
            {t("emailMonitorAdd")}
          </Button>
        </div>
        {monitoredEmails.length > 0 ? (
          <ul data-testid="email-monitor-list" className="flex flex-col gap-1">
            {monitoredEmails.map((email) => {
              const result = emailResults.find((r) => r.email === email);
              return (
                <li
                  key={email}
                  className="flex items-center justify-between gap-2 rounded-vk-sm border border-vk-border bg-vk-surface px-3 py-1.5 text-sm"
                >
                  <span className="truncate text-vk-text">{email}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {result ? (
                      result.checked ? (
                        <span
                          className={
                            result.found
                              ? "text-xs font-semibold text-vk-destructive"
                              : "text-xs text-vk-success"
                          }
                        >
                          {result.found ? `${result.breachCount} ${t("emailMonitorBreaches")}` : t("noBreaches")}
                        </span>
                      ) : (
                        <span title={result.error} className="text-xs text-vk-warning">
                          ?
                        </span>
                      )
                    ) : null}
                    <button
                      type="button"
                      data-testid={`email-monitor-remove-${email}`}
                      onClick={() => removeMonitoredEmail(email)}
                      className="text-xs text-vk-muted transition ease-vk hover:text-vk-destructive"
                    >
                      {t("emailMonitorRemove")}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {monitoredEmails.length > 0 ? (
          <Button
            type="button"
            data-testid="email-monitor-check"
            onClick={runEmailCheck}
            disabled={emailBusy}
            variant="secondary"
            className="self-start"
          >
            {emailBusy ? t("emailMonitorChecking") : t("emailMonitorCheck")}
          </Button>
        ) : null}
        {emailError ? <Banner tone="danger">{t("errorGeneric")}</Banner> : null}
        {emailResults.length > 0 ? (
          <div data-testid="email-check-result" className="flex flex-col gap-2">
            {emailResults.map((result) => (
              <div
                key={result.email}
                className={`rounded-vk-sm border p-3 ${
                  result.found ? "border-vk-destructive bg-vk-destructive-soft" : "border-vk-border bg-vk-surface"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-vk-text">{result.email}</span>
                  <span
                    className={
                      !result.checked
                        ? "text-xs text-vk-warning"
                        : result.found
                          ? "text-xs font-semibold text-vk-destructive"
                          : "text-xs text-vk-success"
                    }
                  >
                    {result.checked ? result.breachCount : "?"}
                  </span>
                </div>
                {result.breaches.length > 0 ? (
                  <span className="block truncate text-xs text-vk-muted">
                    {result.breaches.map((b) => b.name).join(", ")}
                  </span>
                ) : null}
                {result.error ? (
                  <span className="block truncate text-xs text-vk-warning">{result.error}</span>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
