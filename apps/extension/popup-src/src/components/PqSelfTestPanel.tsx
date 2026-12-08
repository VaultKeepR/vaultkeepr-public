import { useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Download, FlaskConical, Play, XCircle } from "lucide-react";

import { SettingsCard, SectionTitle } from "./SettingsUI";
import {
  PQ_SELF_TEST_STEP_COUNT,
  runPqSelfTest,
  type PqSelfTestReport,
  type PqSelfTestStep
} from "../lib/pqSelfTest";
import {
  buildExtensionHybridFixture,
  openFixture,
  parseFixture,
  serializeFixture,
  type OpenedPqFixture
} from "../lib/pqFixtures";

declare const __DEV__: boolean | undefined;

/**
 * Dev-only panel. Never rendered by a packaged build: the `__DEV__` check is a
 * build-time constant, so the bundler drops this whole section from a release.
 */
export function PqSelfTestPanel() {
  if (!(typeof __DEV__ === "boolean" && __DEV__)) return null;

  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<{ index: number; id: string } | null>(null);
  const [steps, setSteps] = useState<PqSelfTestStep[]>([]);
  const [report, setReport] = useState<PqSelfTestReport | null>(null);
  const [error, setError] = useState("");

  const [fixtureText, setFixtureText] = useState("");
  const [fixturePassword, setFixturePassword] = useState("");
  const [fixtureNote, setFixtureNote] = useState("");
  const [fixtureError, setFixtureError] = useState("");
  const [verifyText, setVerifyText] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [verified, setVerified] = useState<OpenedPqFixture | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const runTest = async () => {
    setBusy(true);
    setError("");
    setSteps([]);
    setReport(null);
    setStep(null);
    try {
      const result = await runPqSelfTest({
        onStep: (entry) => setSteps((prev) => [...prev, entry]),
        onProgress: (progress) => {
          if (progress.phase === "start") setStep({ index: progress.index, id: progress.id });
        }
      });
      setReport(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setStep(null);
    }
  };

  const buildFixture = () => {
    setFixtureError("");
    try {
      const fixture = buildExtensionHybridFixture();
      setFixtureText(serializeFixture(fixture));
      setFixturePassword(fixture.password);
      setFixtureNote(fixture.origin);
    } catch (err) {
      setFixtureError(err instanceof Error ? err.message : String(err));
    }
  };

  const saveFixture = () => {
    if (!fixtureText) return;
    try {
      const blob = new Blob([fixtureText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "pq-hybrid-extension.json";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFixtureError(err instanceof Error ? err.message : String(err));
    }
  };

  const copyFixture = async () => {
    try {
      await navigator.clipboard.writeText(fixtureText);
      setFixtureError("");
    } catch {
      setFixtureError("Clipboard refused: select the text below and copy it by hand");
    }
  };

  const verifyFixture = async () => {
    setVerifyBusy(true);
    setVerifyError("");
    setVerified(null);
    try {
      const fixture = parseFixture(verifyText);
      setVerified(await openFixture(fixture));
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifyBusy(false);
    }
  };

  const summaryTone = report ? (report.failed === 0 ? "#2e9e5b" : "#d64545") : "var(--vk-text-muted)";

  return (
    <div style={{ marginTop: 20 }}>
      <SectionTitle>Post-quantum self-test (dev)</SectionTitle>
      <SettingsCard>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: 12 }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2, color: "#c98a00" }} />
          <div style={{ fontSize: 11, color: "var(--vk-text-muted)", lineHeight: 1.5 }}>
            Development build only. Runs the whole hybrid story on a disposable vault kept in
            memory: no real vault, no browser storage, no IPFS, no network. It leaves the write
            flag where it found it.
          </div>
        </div>
        <div style={{ padding: "0 12px 12px" }}>
          <button
            type="button"
            className="settings-btn settings-btn-primary"
            disabled={busy}
            onClick={runTest}
            style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Play size={13} />
            {busy && step
              ? `running ${step.index}/${PQ_SELF_TEST_STEP_COUNT} · ${step.id}`
              : "Run PQ self-test (13 steps)"}
          </button>
        </div>

        {error && (
          <div style={{ padding: "0 12px 12px", fontSize: 11, color: "#d64545" }}>{error}</div>
        )}

        {steps.length > 0 && (
          <div style={{ padding: "0 12px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
            {steps.map((entry) => (
              <div
                key={entry.id}
                style={{ display: "flex", gap: 6, fontSize: 11, alignItems: "flex-start" }}>
                {entry.status === "PASS" ? (
                  <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 1, color: "#2e9e5b" }} />
                ) : (
                  <XCircle size={13} style={{ flexShrink: 0, marginTop: 1, color: "#d64545" }} />
                )}
                <span style={{ fontWeight: 600 }}>{entry.id}</span>
                <span style={{ color: "var(--vk-text-muted)", wordBreak: "break-word" }}>
                  {entry.detail}
                </span>
              </div>
            ))}
          </div>
        )}

        {report && (
          <div style={{ padding: "0 12px 12px", fontSize: 12, fontWeight: 600, color: summaryTone }}>
            SUMMARY {report.failed === 0 ? "PASS" : "FAIL"} {report.passed}/{report.steps.length} in{" "}
            {report.durationMs} ms
            {report.slowest ? ` · slowest ${report.slowest.id} ${report.slowest.ms} ms` : ""}
            {" · KDF "}
            {report.kdf.computed} computed / {report.kdf.reused} reused
          </div>
        )}
      </SettingsCard>

      <SectionTitle>Post-quantum interop (dev)</SectionTitle>
      <SettingsCard>
        <div style={{ padding: 12, fontSize: 11, color: "var(--vk-text-muted)", lineHeight: 1.5 }}>
          Builds the exact hybrid payload this extension writes for a fresh vault, plus its
          disposable password and salt, as one JSON document. Other VaultKeepR clients can open it.
        </div>
        <div style={{ padding: "0 12px 12px", display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6 }}
            onClick={buildFixture}>
            <FlaskConical size={13} />
            Build extension fixture
          </button>
          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6 }}
            disabled={!fixtureText}
            onClick={saveFixture}>
            <Download size={13} />
            Save .json
          </button>
          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 6 }}
            disabled={!fixtureText}
            onClick={copyFixture}>
            <Copy size={13} />
            Copy JSON
          </button>
        </div>
        {fixtureNote && (
          <div style={{ padding: "0 12px 6px", fontSize: 10, color: "var(--vk-text-muted)" }}>
            {fixtureNote} · password: {fixturePassword}
          </div>
        )}
        {fixtureError && (
          <div style={{ padding: "0 12px 6px", fontSize: 11, color: "#d64545" }}>{fixtureError}</div>
        )}
        {fixtureText && (
          <textarea
            readOnly
            value={fixtureText}
            aria-label="Extension PQ fixture JSON"
            style={{
              margin: "0 12px 12px",
              width: "calc(100% - 24px)",
              height: 140,
              fontSize: 10,
              fontFamily: "monospace",
              background: "var(--vk-input-bg)",
              color: "var(--vk-text)",
              border: "1px solid var(--vk-border)",
              borderRadius: 8,
              padding: 8
            }}
          />
        )}

        <div style={{ padding: "0 12px 12px" }}>
          <div style={{ fontSize: 11, color: "var(--vk-text-muted)", marginBottom: 6 }}>
            Verify a fixture produced by another client (paste the whole JSON document):
          </div>
          <textarea
            value={verifyText}
            onChange={(e) => setVerifyText(e.target.value)}
            aria-label="Fixture JSON from another client"
            style={{
              width: "100%",
              height: 80,
              fontSize: 10,
              fontFamily: "monospace",
              background: "var(--vk-input-bg)",
              color: "var(--vk-text)",
              border: "1px solid var(--vk-border)",
              borderRadius: 8,
              padding: 8
            }}
          />
          <button
            type="button"
            className="settings-btn settings-btn-secondary"
            style={{ marginTop: 8, fontSize: 12 }}
            disabled={verifyBusy || verifyText.trim().length === 0}
            onClick={verifyFixture}>
            {verifyBusy ? "Opening…" : "Open this fixture"}
          </button>
          {verified && (
            <div style={{ marginTop: 8, fontSize: 11, color: "#2e9e5b" }}>
              Opened: v{verified.version}, {verified.algorithm ?? "no envelope"},{" "}
              {verified.entries} entry
            </div>
          )}
          {verifyError && (
            <div style={{ marginTop: 8, fontSize: 11, color: "#d64545" }}>{verifyError}</div>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
