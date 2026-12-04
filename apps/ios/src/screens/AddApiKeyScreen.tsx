import React, { useEffect, useState } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import {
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
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { apiKeyDaysLeft, apiKeyToEntry } from "../lib/entryBuilders";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconCopy, IconEye, IconEyeOff } from "../components/Icons";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { isEntryDelegated } from "../storage/issuedMandates";
import type { RootStackParamList } from "../navigation/RootNavigator";

/**
 * Dedicated "API key" entry screen (add and edit).
 *
 * Deliberately NOT the login form: no username, no password confirmation, no
 * generator. Fields: label, the key value (hidden by default, reveal/copy),
 * an optional service base URL, an optional note and an optional expiry in
 * days. The service URL is free text and never fetched: it only feeds the
 * default allowed domain when an agent mandate is issued.
 */
export default function AddApiKeyScreen() {
  const s = useThemedStyles(() => ApiKeyStyles());
  const { t, locale } = useLocale();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { addOrUpdateEntry, selectedEntry, setSelectedEntry, setSelectedEntryId } = useVault();
  useSecureScreen();

  const isEdit = !!selectedEntry && (selectedEntry.folder || "") === "api";
  const [label, setLabel] = useState(isEdit ? selectedEntry?.title ?? selectedEntry?.username ?? "" : "");
  const [value, setValue] = useState(isEdit ? selectedEntry?.password ?? "" : "");
  const [serviceUrl, setServiceUrl] = useState(isEdit ? selectedEntry?.url ?? "" : "");
  const [note, setNote] = useState(isEdit ? selectedEntry?.notes ?? "" : "");
  const [expiresDays, setExpiresDays] = useState(() => {
    if (!isEdit || !selectedEntry) return "";
    const left = apiKeyDaysLeft(selectedEntry);
    return left === null ? "" : String(left);
  });
  const [showValue, setShowValue] = useState(false);
  // A mandate is a sealed snapshot: editing a delegated entry does not reach
  // the agent. Passive hint only, never a modal blocking the save.
  const [delegatedToAgent, setDelegatedToAgent] = useState(false);

  useEffect(() => {
    if (!isEdit || !selectedEntry) {
      setDelegatedToAgent(false);
      return;
    }
    let active = true;
    void isEntryDelegated(selectedEntry.id)
      .then((delegated) => {
        if (active) setDelegatedToAgent(delegated);
      })
      .catch(() => {
        if (active) setDelegatedToAgent(false);
      });
    return () => {
      active = false;
    };
  }, [isEdit, selectedEntry?.id]);

  const canSave = label.trim().length > 0 && value.trim().length > 0;

  const handleSave = () => {
    if (!canSave) {
      Alert.alert(t("common.error"), t("apiEntry.errorRequired"));
      return;
    }
    const parsedDays = /^\d+$/.test(expiresDays.trim())
      ? Number.parseInt(expiresDays.trim(), 10)
      : null;
    const entry = apiKeyToEntry(
      {
        id: isEdit && selectedEntry ? selectedEntry.id : "",
        label,
        value,
        serviceUrl,
        note,
        expiresInDays: parsedDays !== null && parsedDays > 0 ? parsedDays : null
      },
      Date.now()
    );
    if (isEdit && selectedEntry) {
      addOrUpdateEntry({ ...entry, id: selectedEntry.id });
    } else {
      const { id: _id, ...rest } = entry;
      addOrUpdateEntry(rest);
    }
    setSelectedEntry(null);
    setSelectedEntryId(null);
    navigation.goBack();
  };

  const handleCopy = () => {
    if (!value) return;
    void copyWithAutoClear(value);
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>
          {isEdit ? t("apiEntry.editTitle") : t("apiEntry.newTitle")}
        </Text>
        <TouchableOpacity style={s.saveBtn} onPress={handleSave} disabled={!canSave}>
          <Text style={[s.saveBtnText, !canSave && s.saveBtnDisabled]}>
            {t("common.save")}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive">

          {delegatedToAgent &&
            <View style={s.delegatedHint}>
              <Text style={s.delegatedHintText}>{t("agentMandate.delegatedEntryHint")}</Text>
            </View>
          }

          <View style={s.field}>
            <Text style={s.fieldLabel}>{t("apiEntry.label")}</Text>
            <TextInput
              style={s.input}
              value={label}
              onChangeText={setLabel}
              placeholder={t("apiEntry.labelPlaceholder")}
              placeholderTextColor={C.placeholder}
              autoCapitalize="sentences" />
          </View>

          <View style={s.field}>
            <Text style={s.fieldLabel}>{t("apiEntry.key")}</Text>
            <View style={s.row}>
              <TextInput
                style={[s.input, s.inputFlex]}
                value={value}
                onChangeText={setValue}
                placeholder={t("apiEntry.keyPlaceholder")}
                placeholderTextColor={C.placeholder}
                secureTextEntry={!showValue}
                autoCapitalize="none"
                autoCorrect={false} />
              <TouchableOpacity
                style={s.iconBtn}
                onPress={() => setShowValue((previous) => !previous)}>
                {showValue ?
                  <IconEyeOff size={20} color={C.textMuted} /> :
                  <IconEye size={20} color={C.textMuted} />}
              </TouchableOpacity>
              <TouchableOpacity style={s.iconBtn} onPress={handleCopy}>
                <IconCopy size={20} color={C.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.field}>
            <Text style={s.fieldLabel}>{t("apiEntry.serviceUrl")}</Text>
            <TextInput
              style={s.input}
              value={serviceUrl}
              onChangeText={setServiceUrl}
              placeholder={t("apiEntry.serviceUrlPlaceholder")}
              placeholderTextColor={C.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url" />
            <Text style={s.hint}>{t("apiEntry.serviceUrlHint")}</Text>
          </View>

          <View style={s.field}>
            <Text style={s.fieldLabel}>{t("apiEntry.note")}</Text>
            <TextInput
              style={[s.input, s.multiline]}
              value={note}
              onChangeText={setNote}
              placeholder={t("apiEntry.notePlaceholder")}
              placeholderTextColor={C.placeholder}
              multiline />
          </View>

          <View style={s.field}>
            <Text style={s.fieldLabel}>{t("apiEntry.expirationDays")}</Text>
            <TextInput
              style={s.input}
              value={expiresDays}
              onChangeText={(text) => setExpiresDays(text.replace(/\D/g, "").slice(0, 4))}
              placeholder={t("apiEntry.expirationDaysPlaceholder")}
              placeholderTextColor={C.placeholder}
              keyboardType="number-pad" />
            {expiresDays.trim().length > 0 &&
              <Text style={s.hint}>
                {t("apiEntry.expiresOn").replace(
                  "{date}",
                  new Date(
                    Date.now() + Number.parseInt(expiresDays.trim() || "0", 10) * 24 * 60 * 60 * 1000
                  ).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US")
                )}
              </Text>
            }
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const ApiKeyStyles = () =>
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
  headerTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: C.text, textAlign: "center" },
  saveBtn: { width: 80, alignItems: "flex-end" },
  saveBtnText: { color: C.accent, fontSize: 16, fontWeight: "600" },
  saveBtnDisabled: { opacity: 0.4 },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: "600", color: C.textMuted },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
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
  inputFlex: { flex: 1 },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  iconBtn: { padding: 6 },
  hint: { fontSize: 12, color: C.textMuted },
  delegatedHint: {
    backgroundColor: C.accentSoft,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12
  },
  delegatedHintText: { fontSize: 13, color: C.text, lineHeight: 18 }
});