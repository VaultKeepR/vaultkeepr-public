import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { CameraView, Camera } from "expo-camera";
import { logger } from "@vaultkeepr/logger";
import {
  AGENT_MANDATE_MANUAL_PRESET_ID,
  AGENT_MANDATE_PRESETS,
  DEFAULT_AGENT_MANDATE_TTL_MS,
  InterpreterBinRefusedError,
  isInterpreterBin,
  isPairSendUri,
  parsePairUri,
  type VaultEntry } from
"@vaultkeepr/core";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { C, R, shadows, useThemedStyles } from "../theme";
import { getEntryTitle } from "../lib/entryLabel";
import { recordIssuedMandate } from "../storage/issuedMandates";
import { IconCheck, IconChevronLeft, IconKey } from "../components/Icons";
import {
  canIssueMandate,
  createAgentMandate,
  defaultUrlPrefixesForEntry,
  fetchAgentMandateSession,
  mandateEntries,
  mandatePrefillFromRequest,
  mandateReviewFromPrefill,
  prefixMismatchedEntries,
  sendAgentMandate,
  toAllowedCommands,
  type AgentMandateSession,
  type AgentMandateSelection,
  type MandateRequestPrefill } from
"../lib/agentMandate";

type Props = NativeStackScreenProps<RootStackParamList, "AgentMandate">;

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TTL_DAYS = Math.round(DEFAULT_AGENT_MANDATE_TTL_MS / DAY_MS);
const MAX_TTL_DAYS = 365;

type Phase = "scan" | "configure" | "issued";

/** Days typed by the user, clamped to a sane mandate window. */
function ttlDaysToMs(raw: string): number {
  const days = Number.parseInt(raw, 10);
  if (!Number.isFinite(days) || days < 1) return DEFAULT_AGENT_MANDATE_TTL_MS;
  return Math.min(days, MAX_TTL_DAYS) * DAY_MS;
}

export default function AgentMandateScreen({ navigation }: Props) {
  const s = useThemedStyles(() => AgentMandateStyles());
  const { t, locale } = useLocale();
  const { vault } = useVault();
  useSecureScreen();
  useVaultGuard();

  const [phase, setPhase] = useState<Phase>("scan");
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<AgentMandateSession | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [ttlDays, setTtlDays] = useState(String(DEFAULT_TTL_DAYS));
  // Entry id -> command rule draft. Only selected entries live here.
  const [selections, setSelections] = useState<Record<string, AgentMandateSelection>>({});
  // The vault holds hundreds of logins: the list starts on the "api" category.
  const [showAllEntries, setShowAllEntries] = useState(false);
  // Request carried by the scanned QR (option A): counts only, for the banner.
  const [requestSummary, setRequestSummary] = useState<{ total: number; missing: number } | null>(null);
  // The request itself, kept so the review card and the emission form are built
  // from the same prefill (they can never disagree).
  const [prefill, setPrefill] = useState<MandateRequestPrefill | null>(null);
  // A request QR lands on the review card (review, then sign): the user does
  // not walk the same selections again. "Edit…" falls back to the full form.
  const [reviewMode, setReviewMode] = useState(false);
  // entryId -> the request's domains, replaced by the entry service URL because
  // they did not match it. Kept as a visible suggestion, never re-applied.
  const [prefixAdjustments, setPrefixAdjustments] = useState<Record<string, string[]>>({});
  const scannedRef = useRef(false);

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === "granted");
    })();
  }, []);

  const vaultEntries = useMemo<VaultEntry[]>(
    () => vault?.entries ?? [],
    [vault]
  );

  /**
   * Only the API-key category is listed by default; "show all" is the escape
   * hatch for power users. An entry already selected stays visible even when
   * the toggle is off, so it can always be unchecked.
   */
  const visibleEntries = useMemo<VaultEntry[]>(() => {
    const apiOnly = mandateEntries(vaultEntries, showAllEntries);
    if (showAllEntries) return apiOnly;
    const selectedIds = new Set(Object.keys(selections));
    const extra = vaultEntries.filter(
      (entry) =>
        selectedIds.has(entry.id) && !apiOnly.some((candidate) => candidate.id === entry.id)
    );
    return [...apiOnly, ...extra];
  }, [vaultEntries, showAllEntries, selections]);

  const selected = useMemo(
    () => Object.values(selections),
    [selections]
  );

  const canIssue = canIssueMandate(selected) && !busy;

  const expiryLabel = useMemo(() => {
    if (expiresAt === null) return "";
    return new Date(expiresAt).toLocaleDateString(
      locale === "fr" ? "fr-FR" : "en-US"
    );
  }, [expiresAt, locale]);

  const plannedExpiry = useMemo(() => {
    const at = Date.now() + ttlDaysToMs(ttlDays);
    return new Date(at).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US");
  }, [ttlDays, locale]);

  // Review card rows: same prefill, same fields the mandate will seal.
  const review = useMemo(
    () => (prefill === null ? null : mandateReviewFromPrefill(prefill, vaultEntries)),
    [prefill, vaultEntries]
  );

  const toggleEntry = useCallback((entry: VaultEntry) => {
    setSelections((current) => {
      if (current[entry.id]) {
        const next = { ...current };
        delete next[entry.id];
        return next;
      }
      return {
        ...current,
        [entry.id]: {
          entryId: entry.id,
          preset: AGENT_MANDATE_MANUAL_PRESET_ID,
          bin: "",
          argvPrefix: "",
          // Friction #1: the entry's own service URL becomes the default
          // allowed domain instead of an empty manual field.
          urlPrefixes: defaultUrlPrefixesForEntry(entry)
        }
      };
    });
  }, []);

  const updateSelection = useCallback(
    (entryId: string, patch: Partial<Pick<AgentMandateSelection, "preset" | "bin" | "argvPrefix" | "urlPrefixes">>) => {
      setSelections((current) => {
        const existing = current[entryId];
        if (!existing) return current;
        return { ...current, [entryId]: { ...existing, ...patch } };
      });
    },
    []
  );

  /**
   * Applies the request's replaced domains as a one-tap suggestion (and
   * reverts to the entry service URL when tapped again): the preset domains
   * stay available without ever being the silent default.
   */
  const applySuggestedPrefixes = useCallback(
    (entry: VaultEntry) => {
      const suggested = prefixAdjustments[entry.id];
      if (suggested === undefined) return;
      const suggestion = suggested.join(" ");
      setSelections((current) => {
        const existing = current[entry.id];
        if (!existing) return current;
        return {
          ...current,
          [entry.id]: {
            ...existing,
            urlPrefixes:
              existing.urlPrefixes === suggestion
                ? defaultUrlPrefixesForEntry(entry)
                : suggestion
          }
        };
      });
    },
    [prefixAdjustments]
  );

  const handleScanned = useCallback(
    async (data: string) => {
      if (scannedRef.current) return;
      scannedRef.current = true;

      if (isPairSendUri(data)) {
        Alert.alert(t("common.error"), t("sync.scannerFormatError"));
        scannedRef.current = false;
        return;
      }

      const parsed = parsePairUri(data);
      if (!parsed) {
        Alert.alert(t("common.error"), t("sync.scannerFormatError"));
        scannedRef.current = false;
        return;
      }

      setBusy(true);
      try {
        const resolved = await fetchAgentMandateSession({
          sessionId: parsed.sessionId,
          expectedPublicKeyHex: parsed.publicKeyHex
        });
        // Counts only: no key material and no entry data in the logs.
        logger.debug("[AgentMandate] pair session resolved");
        setSession(resolved);
        // Option A: a request in the session pre-fills the screen; Justin
        // still reviews and confirms, the phone remains the only signer.
        const prefill = mandatePrefillFromRequest(resolved.request, vaultEntries);
        if (prefill !== null) {
          setPrefill(prefill);
          setSelections(prefill.selections);
          setTtlDays(String(prefill.ttlDays));
          setPrefixAdjustments(
            Object.fromEntries(
              prefill.prefixAdjustments.map((adjustment) => [
                adjustment.entryId,
                adjustment.suggestedPrefixes
              ])
            )
          );
          setRequestSummary({
            total: resolved.request?.entries.length ?? 0,
            missing: prefill.missingEntryIds.length
          });
          logger.debug("[AgentMandate] mandate request prefilled from the QR");
        }
        // Review then sign: a request never re-asks the user for the same
        // selections. No request keeps the manual flow, untouched.
        setReviewMode(prefill !== null);
        setPhase("configure");
      } catch (e) {
        Alert.alert(
          t("common.error"),
          e instanceof Error ? e.message : t("sync.scannerFormatError")
        );
        scannedRef.current = false;
      } finally {
        setBusy(false);
      }
    },
    [t, vaultEntries]
  );

  const issueNow = useCallback(async () => {
    if (!session || !canIssueMandate(selected)) return;
    setBusy(true);
    try {
      const issued = createAgentMandate({
        session,
        vaultEntries,
        selections: selected,
        ttlMs: ttlDaysToMs(ttlDays)
      });
      await sendAgentMandate({ session, file: issued.file });
      logger.debug("[AgentMandate] mandate delivered for", selected.length, "entries");
      // The sealed mandate never lands on the phone; only its scope does, so
      // the entry editors can warn that an edit will not reach the agent.
      void recordIssuedMandate({
        agent: session.agentDeviceName,
        issuedAt: issued.issuedAt,
        expiresAt: issued.expiresAt,
        entryIds: selected.map((selection) => selection.entryId)
      });
      setExpiresAt(issued.expiresAt);
      setPhase("issued");
    } catch (e) {
      // An interpreter refusal carries the reason in i18n; anything else shows
      // its own message.
      const message =
        e instanceof InterpreterBinRefusedError
          ? t("agentMandate.interpreterRefused")
          : e instanceof Error
            ? e.message
            : t("common.errorOccurred");
      Alert.alert(t("common.error"), message);
    } finally {
      setBusy(false);
    }
  }, [session, selected, vaultEntries, ttlDays, t]);

  /**
   * Friction #1 guard: warn (once) when a selected entry's own service URL is
   * outside the domains the mandate will allow. The mandate is still issuable,
   * but the user is told it would be refused for that entry.
   */
  const handleIssue = useCallback(() => {
    if (!session || !canIssueMandate(selected)) return;
    const byId = new Map(vaultEntries.map((entry) => [entry.id, entry]));
    const chosen = selected
      .map((selection) => byId.get(selection.entryId))
      .filter((entry): entry is VaultEntry => entry !== undefined);
    const mismatched = prefixMismatchedEntries(chosen, toAllowedCommands(selected));
    if (mismatched.length === 0) {
      void issueNow();
      return;
    }
    const names = mismatched.map((entry) => getEntryTitle(entry)).join(", ");
    Alert.alert(
      t("agentMandate.prefixMismatchTitle"),
      t("agentMandate.prefixMismatchMessage").replace("{names}", names),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("agentMandate.issueAnyway"), style: "destructive", onPress: () => { void issueNow(); } }
      ]
    );
  }, [session, selected, vaultEntries, issueNow, t]);

  /**
   * Rotation: the relay session is single use, so a re-issue needs the fresh
   * QR printed by a new `vaultkeepr-agent init`. The selection and the
   * duration are kept, only the scan step is replayed.
   */
  const handleRotate = useCallback(() => {
    setSession(null);
    setExpiresAt(null);
    setRequestSummary(null);
    setPrefixAdjustments({});
    setPrefill(null);
    setReviewMode(false);
    scannedRef.current = false;
    setPhase("scan");
  }, []);

  if (phase === "scan") {
    if (hasPermission === null) {
      return <SafeAreaView style={s.container} />;
    }
    if (hasPermission === false) {
      return (
        <SafeAreaView style={s.container}>
          <Text style={s.permissionText}>{t("sync.scannerAccessDenied")}</Text>
        </SafeAreaView>);

    }

    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t("agentMandate.title")}</Text>
        </View>

        <View style={s.cameraContainer}>
          <CameraView
            style={StyleSheet.absoluteFillObject}
            onBarcodeScanned={busy ? undefined : ({ data }) => {
              void handleScanned(data);
            }}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }} />

          <View style={s.cameraOverlay}>
            <View style={s.scanTarget} />
            <Text style={s.scanHint}>{t("pair.scanHint")}</Text>
          </View>

          {busy &&
          <View style={s.busyOverlay}>
              <ActivityIndicator size="large" color={C.accent} />
            </View>
          }
        </View>
      </SafeAreaView>);

  }

  if (phase === "issued") {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t("agentMandate.title")}</Text>
        </View>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.issuedContent}
          alwaysBounceVertical={false}>
          <View style={s.successIcon}>
            <IconCheck size={28} color={C.success} />
          </View>
          {/* No numberOfLines: the confirmation must wrap and stay whole at the
              largest dynamic type instead of being clipped. */}
          <Text style={s.issuedText}>
            {t("agentMandate.issued").replace("{date}", expiryLabel)}
          </Text>
          <TouchableOpacity style={s.primaryBtn} onPress={handleRotate} activeOpacity={0.8}>
            <Text style={s.primaryBtnText}>{t("agentMandate.rotate")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.secondaryBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
            <Text style={s.secondaryBtnText}>{t("agentMandate.done")}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>);

  }

  // Request flow: review then sign. One row per requested entry, a single
  // primary action; "Edit…" hands back to the full emission form below.
  if (reviewMode && review !== null) {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>{t("agentMandate.title")}</Text>
        </View>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          alwaysBounceVertical={false}>

          <View style={s.card}>
            <View style={s.sectionHeader}>
              <IconKey size={18} color={C.text} />
              <Text style={s.sectionTitle}>{session?.agentDeviceName ?? ""}</Text>
            </View>
            <Text style={s.sectionTitle}>{t("agentMandate.requestTitle")}</Text>
            <Text style={s.hint}>{t("agentMandate.reviewHint")}</Text>
            <Text style={s.reviewMeta}>
              {t("agentMandate.reviewTtl").replace("{days}", String(review.ttlDays))}
            </Text>

            {/* Leads the card: the auto-adjusted domains are the only part of
                the scope the terminal did not literally ask for. */}
            {review.domainsAdjusted &&
            <View style={s.reviewNotice}>
                <Text style={s.reviewNoticeText}>{t("agentMandate.domainsAdjusted")}</Text>
              </View>
            }

            {review.rows.map((row) =>
            <View key={row.entryId} style={s.reviewRow}>
                <View style={s.reviewRowHeader}>
                  <Text style={s.entryTitle} numberOfLines={1}>{row.label}</Text>
                  <View style={s.kindBadge}>
                    <Text style={s.kindBadgeText}>
                      {row.kind === "api" ?
                    t("agentMandate.reviewKindApi") :
                    row.kind === "login" ?
                    t("agentMandate.reviewKindLogin") :
                    t("agentMandate.reviewKindOther")}
                    </Text>
                  </View>
                </View>
                {/* Non-secret scope only: label, kind, domains, binary, ttl. */}
                <Text style={s.reviewField}>
                  {t("agentMandate.reviewDomain")}
                  {row.domains === "" ? t("agentMandate.reviewDomainNone") : row.domains}
                </Text>
                <Text style={s.reviewField}>
                  {t("agentMandate.reviewBin")}
                  {row.argvPrefix === "" ? row.bin : `${row.bin} ${row.argvPrefix}`}
                </Text>
                {/* The replaced-domains suggestion is an edit affordance: it is
                    only offered in the form (via "Edit…"), where tapping it
                    updates the fields on screen. On the review card it would
                    change the sealed scope while the row still showed the
                    prefilled domains — one tap here only confirms. */}
              </View>
            )}

            {review.missingEntryIds.length > 0 &&
            <Text style={s.requestWarning}>
                {t("agentMandate.requestMissing").replace(
                "{count}",
                String(review.missingEntryIds.length)
              )}
              </Text>
            }
          </View>

          <TouchableOpacity
            style={[s.primaryBtn, !canIssue && s.primaryBtnDisabled]}
            onPress={handleIssue}
            disabled={!canIssue}
            activeOpacity={0.8}>

            {busy ?
            <ActivityIndicator size="small" color={"#fff"} /> :

            <Text style={s.primaryBtnText}>{t("agentMandate.reviewConfirm")}</Text>
            }
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.secondaryBtn, s.reviewEditBtn]}
            onPress={() => setReviewMode(false)}
            activeOpacity={0.7}>
            <Text style={s.secondaryBtnText}>{t("agentMandate.reviewEdit")}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("agentMandate.title")}</Text>
      </View>

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled">

          <View style={s.card}>
            <View style={s.sectionHeader}>
              <IconKey size={18} color={C.text} />
              <Text style={s.sectionTitle}>{session?.agentDeviceName ?? ""}</Text>
            </View>
          </View>

          {requestSummary !== null &&
          <View style={s.card}>
              <Text style={s.sectionTitle}>{t("agentMandate.requestTitle")}</Text>
              <Text style={s.hint}>
                {t("agentMandate.requestHint").replace("{count}", String(requestSummary.total))}
              </Text>
              {requestSummary.missing > 0 &&
            <Text style={s.requestWarning}>
                  {t("agentMandate.requestMissing").replace("{count}", String(requestSummary.missing))}
                </Text>
            }
            </View>
          }

          <View style={s.card}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>{t("agentMandate.entries")}</Text>
            </View>

            <TouchableOpacity
              style={s.switchRow}
              onPress={() => setShowAllEntries((value) => !value)}
              activeOpacity={0.7}>
              <Text style={s.commandLabel}>{t("agentMandate.showAllEntries")}</Text>
              <View style={[s.checkbox, showAllEntries && s.checkboxOn]}>
                {showAllEntries && <IconCheck size={14} color={"#fff"} />}
              </View>
            </TouchableOpacity>
            {!showAllEntries &&
            <Text style={s.hint}>{t("agentMandate.apiEntriesHint")}</Text>
            }

            {visibleEntries.length === 0 && showAllEntries &&
            <Text style={s.hint}>{t("agentMandate.apiEntriesHint")}</Text>
            }

            {visibleEntries.map((entry) => {
              const active = selections[entry.id] !== undefined;
              return (
                <View key={entry.id} style={s.entryBlock}>
                  <TouchableOpacity
                    style={s.entryRow}
                    onPress={() => toggleEntry(entry)}
                    activeOpacity={0.7}>

                    <View style={[s.checkbox, active && s.checkboxOn]}>
                      {active && <IconCheck size={14} color={"#fff"} />}
                    </View>
                    <Text style={s.entryTitle} numberOfLines={1}>
                      {getEntryTitle(entry)}
                    </Text>
                  </TouchableOpacity>

                  {active &&
                  <View style={s.commandBlock}>
                      <Text style={s.commandLabel}>{t("agentMandate.preset")}</Text>
                      <View style={s.presetRow}>
                        {AGENT_MANDATE_PRESETS.map((preset) => {
                        const on = selections[entry.id].preset === preset.id;
                        return (
                          <TouchableOpacity
                            key={preset.id}
                            style={[s.presetChip, on && s.presetChipOn]}
                            onPress={() => updateSelection(entry.id, { preset: preset.id })}
                            activeOpacity={0.7}>
                            <Text style={[s.presetChipText, on && s.presetChipTextOn]}>
                              {preset.label}
                            </Text>
                          </TouchableOpacity>);
                      })}
                        <TouchableOpacity
                        style={[
                        s.presetChip,
                        selections[entry.id].preset === AGENT_MANDATE_MANUAL_PRESET_ID && s.presetChipOn]
                        }
                        onPress={() => updateSelection(entry.id, { preset: AGENT_MANDATE_MANUAL_PRESET_ID })}
                        activeOpacity={0.7}>
                          <Text
                          style={[
                          s.presetChipText,
                          selections[entry.id].preset === AGENT_MANDATE_MANUAL_PRESET_ID && s.presetChipTextOn]
                          }>
                            {t("agentMandate.presetManual")}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <Text style={s.commandLabel}>{t("agentMandate.urlPrefixes")}</Text>
                      <TextInput
                        style={s.input}
                        value={selections[entry.id].urlPrefixes ?? ""}
                        onChangeText={(value) => updateSelection(entry.id, { urlPrefixes: value })}
                        placeholder={t("agentMandate.urlPrefixesPlaceholder")}
                        placeholderTextColor={C.placeholder}
                        autoCapitalize="none"
                        autoCorrect={false} />
                      <Text style={s.hint}>{t("agentMandate.urlPrefixesHint")}</Text>

                      {prefixAdjustments[entry.id] !== undefined &&
                    <>
                          <Text style={s.adjustedHint}>{t("agentMandate.domainsAdjusted")}</Text>
                          <TouchableOpacity
                        style={s.suggestionRow}
                        onPress={() => applySuggestedPrefixes(entry)}
                        activeOpacity={0.7}>
                            <Text style={s.suggestionText}>
                              {t("agentMandate.domainsSuggestion").replace(
                            "{domains}",
                            prefixAdjustments[entry.id].join(", ")
                          )}
                            </Text>
                          </TouchableOpacity>
                        </>
                    }

                      {selections[entry.id].preset === AGENT_MANDATE_MANUAL_PRESET_ID &&
                    <>
                          <Text style={s.commandLabel}>{t("agentMandate.allowedCommands")}</Text>
                          <TextInput
                          style={s.input}
                          value={selections[entry.id].bin}
                          onChangeText={(value) => updateSelection(entry.id, { bin: value })}
                          placeholder="gh"
                          placeholderTextColor={C.placeholder}
                          autoCapitalize="none"
                          autoCorrect={false} />

                          <TextInput
                          style={s.input}
                          value={selections[entry.id].argvPrefix}
                          onChangeText={(value) => updateSelection(entry.id, { argvPrefix: value })}
                          placeholder="api"
                          placeholderTextColor={C.placeholder}
                          autoCapitalize="none"
                          autoCorrect={false} />

                          {isInterpreterBin(selections[entry.id].bin) &&
                      <Text style={s.errorText}>{t("agentMandate.interpreterRefused")}</Text>
                      }
                        </>
                    }
                    </View>
                  }
                </View>);

            })}
          </View>

          <View style={s.card}>
            <Text style={s.sectionTitle}>{t("agentMandate.duration")}</Text>
            <View style={s.durationRow}>
              <TextInput
                style={[s.input, s.durationInput]}
                value={ttlDays}
                onChangeText={setTtlDays}
                keyboardType="number-pad"
                maxLength={3}
                placeholderTextColor={C.placeholder} />

              <Text style={s.hint}>{plannedExpiry}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[s.primaryBtn, !canIssue && s.primaryBtnDisabled]}
            onPress={handleIssue}
            disabled={!canIssue}
            activeOpacity={0.8}>

            {busy ?
            <ActivityIndicator size="small" color={"#fff"} /> :

            <Text style={s.primaryBtnText}>{t("agentMandate.issue")}</Text>
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>);

}

const AgentMandateStyles = () =>
StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, width: 80 },
  backBtnText: { color: C.accent, fontSize: 16, fontWeight: "500" },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: C.text, textAlign: "center", marginRight: 80 },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16 },
  card: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: C.text, letterSpacing: -0.2 },
  entryBlock: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12, marginTop: 12 },
  entryRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  checkboxOn: { backgroundColor: C.accent, borderColor: C.accent },
  entryTitle: { flex: 1, fontSize: 14, fontWeight: "600", color: C.text },
  commandBlock: { marginTop: 10, gap: 8 },
  commandLabel: { fontSize: 12, fontWeight: "600", color: C.textMuted },
  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  presetChip: {
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.inputBg,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  presetChipOn: { backgroundColor: C.accent, borderColor: C.accent },
  presetChipText: { fontSize: 13, fontWeight: "600", color: C.text },
  presetChipTextOn: { color: "#fff" },
  errorText: { fontSize: 12, color: C.textMuted },
  adjustedHint: { fontSize: 12, color: C.warning },
  suggestionRow: {
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.inputBg,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  suggestionText: { fontSize: 12, fontWeight: "600", color: C.accent },
  input: {
    backgroundColor: C.inputBg,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: C.text,
    fontSize: 14
  },
  durationRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  durationInput: { width: 88, textAlign: "center" },
  hint: { flex: 1, fontSize: 13, color: C.textMuted },
  reviewMeta: { fontSize: 13, fontWeight: "600", color: C.textMuted, marginTop: 8 },
  reviewNotice: {
    marginTop: 12,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.warning,
    backgroundColor: C.inputBg,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  reviewNoticeText: { fontSize: 13, fontWeight: "600", color: C.warning },
  reviewRow: { borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12, marginTop: 12 },
  reviewRowHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  kindBadge: {
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.inputBg,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  kindBadgeText: { fontSize: 11, fontWeight: "700", color: C.textMuted },
  reviewField: { fontSize: 13, color: C.text, marginTop: 6 },
  reviewEditBtn: { alignItems: "center" },
  requestWarning: { fontSize: 13, color: C.warning, marginTop: 8 },
  primaryBtn: {
    borderRadius: R.md,
    backgroundColor: C.accent,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  primaryBtnDisabled: { opacity: 0.4 },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  cameraContainer: { flex: 1, overflow: "hidden", borderRadius: 24, margin: 16 },
  cameraOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.4)"
  },
  scanTarget: {
    width: 250,
    height: 250,
    borderWidth: 2,
    borderColor: C.accent,
    backgroundColor: "transparent",
    borderRadius: 24
  },
  scanHint: {
    marginTop: 20,
    color: "#fff",
    fontSize: 13,
    textAlign: "center",
    paddingHorizontal: 32
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center"
  },
  permissionText: { color: C.text, textAlign: "center", marginTop: 40, paddingHorizontal: 24 },
  issuedContent: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 20 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.inputBg,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  issuedText: { fontSize: 16, fontWeight: "600", color: C.text, textAlign: "center", flexShrink: 1, alignSelf: "stretch" },
  secondaryBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: R.md },
  secondaryBtnText: { fontSize: 14, fontWeight: "600", color: C.accent }
});
