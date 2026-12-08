import { useState } from "react";
import { FlaskConical, RotateCcw, ShieldAlert } from "lucide-react";

import { SettingsCard, SectionTitle } from "./SettingsUI";
import {
  EXTENSION_PUBLISH_REFUSAL,
  describePasted,
  dryRunPayload,
  extensionConfirmationToken,
  planPayload,
  preparePayloadMigration,
  rollbackPayload
} from "../lib/pqMigration";
import { unlockPastedPayload } from "../lib/pqUnlockPayload";

declare const __DEV__: boolean | undefined;

/**
 * Dev-only "PQ migration (dev)" panel, popup side.
 *
 * It works on a payload the operator pastes (a vault exported from this or
 * another client), so a migration can be checked before any store submission.
 * APPLY prepares and saves the hybrid payload in this browser, and refuses the
 * publish with `EXTENSION_PUBLISH_REFUSAL`: the extension sync rebuilds its
 * payload in the password-key construction on every upload, so a hybrid one
 * published from here would be silently replaced on the next save.
 */
export function PqMigrationPanel() {
  const [payloadText, setPayloadText] = useState("");
  const [password, setPassword] = useState("");
  const [host, setHost] = useState("app.vaultkeepr.xyz");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [journal, setJournal] = useState<string[]>([]);

  if (!(typeof __DEV__ === "boolean" && __DEV__)) return null;

  const say = (line: string) => setJournal((lines) => [line, ...lines].slice(0, 30));

  const unlock = () => unlockPastedPayload(payloadText, password);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const onPlan = () =>
    run(async () => {
      const view = planPayload(payloadText);
      say(
        `plan version=${view.facts.payloadVersion} construction=${view.facts.construction} ` +
          `migrable=${view.plan.applicable}${view.plan.reason ? ` (${view.plan.reason})` : ""}`
      );
    });

  const onDryRun = () =>
    run(async () => {
      const { passwordKey, vaultJson } = await unlock();
      const view = await dryRunPayload(payloadText, vaultJson, passwordKey);
      say(
        `dry-run ${view.ok ? "OK" : "REFUSÉ"} ${view.from}→${view.to} entrées=${view.entries} ` +
          `bytes=${view.payloadBytes}${view.reason ? ` (${view.reason})` : ""}`
      );
    });

  const onApply = () =>
    run(async () => {
      const { passwordKey, vaultJson } = await unlock();
      const view = await preparePayloadMigration({
        payloadJson: payloadText,
        vaultJson,
        passwordKey,
        backendHost: host,
        typedConfirmation: confirmText,
        expectedCid: null,
        currentCid: null,
        publishNextSync: false,
        storage: {
          get: (keys) => chrome.storage.local.get(keys),
          set: (items) => chrome.storage.local.set(items)
        }
      });
      view.log.forEach(say);
      if (view.refusal === EXTENSION_PUBLISH_REFUSAL) {
        say("apply PRÉPARÉ (non publié) : le sync réécrirait le payload en password-key");
      } else {
        say(`apply REFUSÉ ${view.refusal ?? ""} ${view.detail ?? ""}`.trim());
      }
      setConfirmText("");
    });

  const onRollback = () =>
    run(async () => {
      const view = await rollbackPayload({ get: (keys) => chrome.storage.local.get(keys) });
      view.log.forEach(say);
      say(view.ok ? "rollback OK (payload précédent restauré localement)" : `rollback ÉCHEC ${view.detail ?? ""}`);
    });

  const token = extensionConfirmationToken(host);
  const facts = (() => {
    try {
      return payloadText.trim() ? describePasted(payloadText) : null;
    } catch {
      return null;
    }
  })();

  return (
    <SettingsCard>
      <SectionTitle>
        <FlaskConical size={16} className="inline mr-1" />
        PQ migration (dev)
      </SectionTitle>
      <p className="text-xs text-muted-foreground mb-2">
        Colle un payload de coffre (export chiffré de ce client ou d'un autre) : PLAN, DRY-RUN (ouvre
        le résultat en mémoire), APPLY (prépare et sauvegarde localement) et ROLLBACK. Aucune
        publication : le sync de l'extension réécrit son payload en password-key.
      </p>

      <textarea
        className="w-full h-24 text-xs font-mono border rounded p-2 mb-2"
        value={payloadText}
        onChange={(e) => setPayloadText(e.target.value)}
        placeholder='{"ciphertext": …, "nonce": …, "saltHex": …, "version": 5, "envelope": {…}}'
        spellCheck={false}
      />
      <input
        className="w-full text-xs border rounded p-2 mb-2"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Mot de passe du coffre"
      />
      <input
        className="w-full text-xs border rounded p-2 mb-2"
        value={host}
        onChange={(e) => setHost(e.target.value)}
        placeholder="app.vaultkeepr.xyz"
      />

      {facts && (
        <p className="text-xs font-mono mb-2">
          version={facts.payloadVersion} construction={facts.construction} bytes={facts.bytes}
        </p>
      )}

      <div className="flex flex-wrap gap-2 mb-2">
        <button className="text-xs border rounded px-2 py-1" disabled={busy || !payloadText.trim()} onClick={onPlan}>
          PLAN
        </button>
        <button
          className="text-xs border rounded px-2 py-1"
          disabled={busy || !payloadText.trim() || !password}
          onClick={onDryRun}>
          DRY-RUN
        </button>
        <button
          className="text-xs border rounded px-2 py-1"
          disabled={busy || !payloadText.trim() || !password || confirmText.trim() !== token}
          onClick={onApply}>
          APPLY (local)
        </button>
        <button className="text-xs border rounded px-2 py-1" disabled={busy} onClick={onRollback}>
          <RotateCcw size={12} className="inline mr-1" />
          ROLLBACK
        </button>
      </div>

      <p className="text-xs text-muted-foreground mb-2">
        Aucune publication depuis l'extension : le sync réécrirait le payload en password-key. La
        publication d'un v5 se fait depuis le panneau iOS.
      </p>

      <p className="text-xs mb-1">
        Tape exactement <span className="font-mono font-bold">{token}</span> pour APPLY :
      </p>
      <input
        className="w-full text-xs font-mono border rounded p-2 mb-2"
        value={confirmText}
        onChange={(e) => setConfirmText(e.target.value)}
        placeholder={token}
      />

      <p className="text-xs text-muted-foreground flex items-start gap-1 mb-2">
        <ShieldAlert size={12} className="mt-0.5 shrink-0" />
        Les clients des stores ne lisent pas v5. ROLLBACK restaure le payload d'avant (sauvegarde
        locale persistante).
      </p>

      {busy && <p className="text-xs">Travail en cours…</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
      {journal.length > 0 && (
        <pre className="text-[11px] font-mono bg-muted rounded p-2 whitespace-pre-wrap">
          {journal.join("\n")}
        </pre>
      )}
    </SettingsCard>
  );
}
