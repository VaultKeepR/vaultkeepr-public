/**
 * Dev-only "PQ migration (dev)" panel. Never rendered in a release build: the
 * parent guards it with `__DEV__`, and every action re-checks `__DEV__` in
 * `lib/pqMigration`.
 *
 * The operator sees the stored construction, the target backend host, the last
 * saved backup and the remote CID; then PLAN, DRY-RUN (opens the result in
 * memory), APPLY (typed confirmation) and ROLLBACK (restores the saved file).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

import {
  applyConfirmationToken,
  loadMigrationState,
  runApply,
  runDryRun,
  runRollback,
  saveBackendHost,
  type MigrationPanelState,
} from "../lib/pqMigration";
import { C, useThemedStyles } from "../theme";
import { useWallet } from "../context/WalletContext";

const short = (cid: string | null): string =>
  !cid ? "aucun" : cid.length <= 12 ? cid : `${cid.slice(0, 8)}…${cid.slice(-4)}`;

export default function PqMigrationPanel() {
  const styles = useThemedStyles(() => makeStyles());
  const { address: walletAddress } = useWallet();
  const [state, setState] = useState<MigrationPanelState | null>(null);
  const [address, setAddress] = useState("");
  const [backendDraft, setBackendDraft] = useState("");
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [journal, setJournal] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const say = (line: string) => setJournal((lines) => [line, ...lines].slice(0, 40));

  // The panel used to require the operator to paste the account address by hand,
  // and the app never shows it in full for a non-premium account. Prefill it once
  // from the current wallet; the field stays editable.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !walletAddress) return;
    prefilled.current = true;
    setAddress((current) => current || walletAddress);
  }, [walletAddress]);

  const refresh = useCallback(
    async (addr = address) => {
      setBusy(true);
      setError(null);
      try {
        const next = await loadMigrationState(addr.trim() || null);
        setState(next);
        if (!backendDraft) setBackendDraft(next.backendHost);
        if (next.error) setError(next.error);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Échec de lecture");
      } finally {
        setBusy(false);
      }
    },
    [address, backendDraft],
  );

  const saveBackend = async () => {
    setBusy(true);
    try {
      await saveBackendHost(backendDraft);
      say(`backend=${backendDraft.trim().toLowerCase() || "défaut"}`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Backend invalide");
    } finally {
      setBusy(false);
    }
  };

  const dryRun = async () => {
    setBusy(true);
    setError(null);
    try {
      const view = await runDryRun(password);
      say(
        `dry-run ${view.ok ? "OK" : "REFUSÉ"} ${view.from}→${view.to} ` +
          `entrées=${view.entries} bytes=${view.payloadBytes}` +
          (view.reason ? ` (${view.reason})` : ""),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dry-run impossible");
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const view = await runApply({
        password,
        address: address.trim(),
        typedConfirmation: confirmText,
        expectedCid: state?.remoteCid ?? null,
        currentCid: state?.remoteCid ?? null,
      });
      view.log.forEach(say);
      if (view.ok) say(`apply OK cid=${short(view.publishedCid ?? null)}`);
      else say(`apply REFUSÉ ${view.refusal ?? ""} ${view.detail ?? ""}`.trim());
      setConfirmText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Apply impossible");
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const rollback = async () => {
    setBusy(true);
    setError(null);
    try {
      const view = await runRollback(address.trim(), password);
      view.log.forEach(say);
      say(view.ok ? "rollback OK (payload précédent republié)" : `rollback ÉCHEC ${view.refusal ?? ""} ${view.detail ?? ""}`.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Rollback impossible");
    } finally {
      setBusy(false);
      setPassword("");
    }
  };

  const token = applyConfirmationToken(backendDraft || state?.backendHost || "");

  return (
    <View style={styles.group}>
      <Text style={styles.title}>PQ migration (dev)</Text>
      <Text style={styles.hint}>
        Migre le coffre RÉEL de cet appareil vers l'enveloppe hybride. Aucune écriture avant PLAN,
        DRY-RUN et la confirmation tapée. Les clients des stores ne lisent pas v5 : ROLLBACK restaure
        le coffre d'avant la migration et le republie re-scellé (il redemande le mot de passe).
      </Text>

      <View style={styles.row}>
        <Text style={styles.label}>Compte (adresse 0x…)</Text>
      </View>
      <TextInput
        style={styles.input}
        value={address}
        onChangeText={setAddress}
        placeholder="0x…"
        placeholderTextColor={C.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
      <Text style={styles.addressFull} selectable>
        {address.trim() || "aucune adresse de compte"}
      </Text>

      <View style={styles.row}>
        <Text style={styles.label}>Backend cible</Text>
      </View>
      <TextInput
        style={styles.input}
        value={backendDraft}
        onChangeText={setBackendDraft}
        placeholder="app.vaultkeepr.xyz"
        placeholderTextColor={C.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
      <TouchableOpacity style={styles.button} onPress={() => void saveBackend()} disabled={busy}>
        <Text style={styles.buttonText}>Utiliser ce backend</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={() => void refresh()} disabled={busy}>
        <Text style={styles.buttonText}>{busy ? "Lecture…" : "PLAN (lecture seule)"}</Text>
      </TouchableOpacity>

      {state && (
        <View style={styles.box}>
          <Text style={styles.mono}>
            version={state.facts?.payloadVersion ?? "?"} construction={state.facts?.construction ?? "?"}
          </Text>
          <Text style={styles.mono}>bytes={state.payloadBytes} backend={state.backendHost}</Text>
          <Text style={styles.mono}>pointeur distant={short(state.remoteCid)}</Text>
          <Text style={styles.mono}>
            sauvegarde={state.backup ? `${state.backup.savedAt} (${state.backup.construction}, ${state.backup.bytes} o)` : "aucune"}
          </Text>
          <Text style={[styles.mono, { color: state.plan?.applicable ? C.success : C.textMuted }]}>
            {state.plan ? (state.plan.applicable ? "migrable → hybrid-envelope" : `non migrable (${state.plan.reason})`) : "—"}
          </Text>
        </View>
      )}

      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="Mot de passe du coffre"
        placeholderTextColor={C.placeholder}
        secureTextEntry
        autoCapitalize="none"
        editable={!busy}
      />

      <TouchableOpacity style={styles.button} onPress={() => void dryRun()} disabled={busy || !password}>
        <Text style={styles.buttonText}>DRY-RUN (ouvre en mémoire, n'écrit rien)</Text>
      </TouchableOpacity>

      <Text style={styles.hint}>
        Pour APPLY, tape exactement : <Text style={styles.token}>{token}</Text>
      </Text>
      <TextInput
        style={styles.input}
        value={confirmText}
        onChangeText={setConfirmText}
        placeholder={token}
        placeholderTextColor={C.placeholder}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!busy}
      />
      <TouchableOpacity
        style={[styles.button, styles.danger, (busy || !password || confirmText.trim() !== token) && { opacity: 0.5 }]}
        onPress={() => void apply()}
        disabled={busy || !password || confirmText.trim() !== token}>
        <Text style={[styles.buttonText, { color: "#fff" }]}>APPLY (écrit et publie)</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={() => void rollback()} disabled={busy || !address.trim()}>
        <Text style={styles.buttonText}>ROLLBACK (restaure le payload sauvegardé)</Text>
      </TouchableOpacity>

      {busy && <ActivityIndicator />}
      {error && <Text style={[styles.mono, { color: C.destructive }]}>{error}</Text>}

      {journal.length > 0 && (
        <View style={styles.box}>
          {journal.map((line, index) => (
            <Text key={`${index}-${line.slice(0, 12)}`} style={styles.mono}>
              {line}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    group: { gap: 8, paddingVertical: 8 },
    title: { fontWeight: "700", fontSize: 15, color: C.text },
    hint: { fontSize: 11, color: C.textMuted },
    label: { fontSize: 12, color: C.text },
    row: { flexDirection: "row", justifyContent: "space-between" },
    input: {
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 12,
      color: C.text,
      backgroundColor: C.inputBg,
    },
    button: {
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 8,
      paddingVertical: 9,
      alignItems: "center",
      backgroundColor: C.surface,
    },
    danger: { backgroundColor: C.destructive, borderColor: C.destructive },
    buttonText: { fontSize: 12, fontWeight: "600", color: C.text },
    box: { backgroundColor: C.bgSubtle, borderRadius: 8, padding: 8, gap: 2 },
    addressFull: { fontSize: 10, color: C.textMuted, fontFamily: "Menlo" },
    mono: { fontSize: 11, color: C.text, fontFamily: "Menlo" },
    token: { fontWeight: "700", color: C.accent },
  });
