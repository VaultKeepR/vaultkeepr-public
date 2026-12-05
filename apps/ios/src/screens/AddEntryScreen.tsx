import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { usePremium } from "../context/PremiumContext";
import { useLocale } from "../context/LocaleContext";
import { generatePassword } from "../lib/password";
import { addToGeneratedHistory } from "../lib/generatedPasswordHistory";
import { cardToEntry, identityToEntry, type IdentityData } from "../lib/entryBuilders";
import { getCardBrand, formatCardNumber, suggestBip39Words } from "@vaultkeepr/core";
import type { EntryGroupId } from "@vaultkeepr/core";
import { C, R, useThemedStyles } from "../theme";
import { CheckSquare, Square, Star } from "lucide-react-native";
import { FolderIcons, IconEye, IconEyeOff, IconZap } from "../components/Icons";
import { PwnedPasswordHint } from "../components/PwnedPasswordHint";
import { PasswordStrengthBar } from "../components/PasswordStrengthBar";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { isEntryDelegated } from "../storage/issuedMandates";

const LENGTH_OPTIONS = [12, 16, 20, 24, 32];

function formatExpiryMMAA(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 4);
  if (d.length <= 2) return d;
  return d.slice(0, 2) + "/" + d.slice(2);
}

function Field({ label, children }: {label: string;children: React.ReactNode;}) {
  const s = useThemedStyles(() => AddEntryStyles());
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      {children}
    </View>);

}

export default function AddEntryScreen() {
  const s = useThemedStyles(() => AddEntryStyles());
  const { t } = useLocale();
  useSecureScreen();
  const {
    addOrUpdateEntry,
    defaultGroup,
    selectedEntry,
    setSelectedEntry,
    setSelectedEntryId,
    customFolders,
    setCustomFolders,
    vault
  } = useVault();
  const { isPremium } = usePremium();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();


  const allUsedGroups = useMemo(() => {
    if (!vault) return [];
    return [...new Set(
      vault.entries.
      filter((e) => (e.folder || "identifiants") === "identifiants" && e.customGroup).
      map((e) => e.customGroup!)
    )];
  }, [vault]);

  const onEdit = () => {

    navigation.navigate("AddEntry", { mode: "edit" });
  };
  const isEdit = !!selectedEntry;
  // Passive hint: a mandate is a sealed snapshot, so an edit made here never
  // reaches the agent that holds it. Never a modal, the save stays unblocked.
  const [delegatedToAgent, setDelegatedToAgent] = useState(false);

  useEffect(() => {
    if (!isEdit || !selectedEntry) {
      setDelegatedToAgent(false);
      return;
    }
    let active = true;
    isEntryDelegated(selectedEntry.id)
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
  const ENTRY_TYPES: {id: EntryGroupId | "seeds";label: string;Icon: React.ComponentType<{size?: number;color?: string;}>;}[] = [
  { id: "identifiants", label: t("addEntryScreen.login"), Icon: FolderIcons.identifiants },
  { id: "cartes", label: t("addEntryScreen.card"), Icon: FolderIcons.cartes },
  { id: "notes", label: t("addEntryScreen.note"), Icon: FolderIcons.notes },
  { id: "identites", label: t("addEntryScreen.identity"), Icon: FolderIcons.identites },
  { id: "api", label: t("addEntryScreen.apiKey"), Icon: FolderIcons.api },
  { id: "seeds", label: t("seed.cryptoSeedTitle") || "Crypto Seed", Icon: FolderIcons.seeds }];

  const [entryType, setEntryType] = useState<EntryGroupId | "seeds">(defaultGroup);

  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [notes, setNotes] = useState("");
  const [notesMasked, setNotesMasked] = useState(false);
  const [customGroup, setCustomGroup] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [length, setLength] = useState(20);
  const [tagsInput, setTagsInput] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);

  const [cardNumberRaw, setCardNumberRaw] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardholderName, setCardholderName] = useState("");

  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteMasked, setNoteMasked] = useState(false);

  const [seedLength, setSeedLength] = useState<12 | 24>(12);
  const [seedWords, setSeedWords] = useState<string[]>(Array(24).fill(""));
  const [seedWalletName, setSeedWalletName] = useState("");
  const [seedAppPassword, setSeedAppPassword] = useState("");
  const [focusedSeedIndex, setFocusedSeedIndex] = useState<number | null>(null);
  const seedInputRefs = useRef<(TextInput | null)[]>([]);
  const scrollRef = useRef<ScrollView>(null);
  const nextSeedFocus = useRef<number | null>(null);

  const seedSuggestions = useMemo(() => {
    if (focusedSeedIndex === null) return [];
    const word = seedWords[focusedSeedIndex] || "";
    if (!word || word.length < 1) return [];
    return suggestBip39Words(word, 4);
  }, [focusedSeedIndex, seedWords]);

  useEffect(() => {
    if (nextSeedFocus.current !== null) {
      const idx = nextSeedFocus.current;
      nextSeedFocus.current = null;
      requestAnimationFrame(() => {
        seedInputRefs.current[idx]?.focus();
      });
    }
  }, [seedWords]);

  const [idData, setIdData] = useState<IdentityData>({
    id: "",
    firstName: "",
    lastName: "",
    civility: "",
    email: "",
    phone: "",
    birthDate: "",
    address: "",
    postalCode: "",
    city: "",
    country: ""
  });

  useEffect(() => {
    // An API key is edited on its own dedicated screen, never through the
    // login form: a stale navigation to this screen is redirected.
    if (selectedEntry && (selectedEntry.folder || "") === "api") {
      navigation.goBack();
      return;
    }
    if (!selectedEntry) {
      setEntryType(defaultGroup);
      setCustomGroup("");
      return;
    }
    const f = (selectedEntry.folder || defaultGroup) as EntryGroupId | "seeds";
    setEntryType(f);
    setCustomGroup(selectedEntry.customGroup ?? "");
    setUrl(selectedEntry.url ?? "");
    setUsername(selectedEntry.username ?? "");
    setPassword(selectedEntry.password ?? "");
    setTotpSecret(selectedEntry.totpSecret ?? "");
    setNotes(selectedEntry.notes ?? "");
    setNotesMasked(!!selectedEntry.notesMasked);
    setTagsInput((selectedEntry.tags ?? []).join(", "));
    setIsFavorite(!!selectedEntry.favorite);

    if (f === "notes") {
      setNoteTitle(selectedEntry.username ?? "");
      setNoteContent(selectedEntry.notes ?? "");
      setNoteMasked(!!selectedEntry.notesMasked);
    }

    if (f === "seeds") {
      try {
        const n = selectedEntry.notes ? JSON.parse(selectedEntry.notes) : {};
        setSeedWalletName(n.walletName ?? "");
        setSeedAppPassword(n.appPassword ?? "");
      } catch {}
      const initialPwWords = selectedEntry.password ? selectedEntry.password.split(" ") : [];
      const l = initialPwWords.length > 12 ? 24 : 12;
      setSeedLength(l);
      setSeedWords([...initialPwWords, ...Array(24).fill("")].slice(0, 24));
    }

    if (f === "cartes") {
      setCardNumberRaw(selectedEntry.password ?? "");
      try {
        const n = selectedEntry.notes ? JSON.parse(selectedEntry.notes) : {};
        setCardExpiry(n.expiry ?? "");
        setCardCvv(n.cvv ?? "");
        setCardholderName(n.cardholderName ?? "");
      } catch {}
    }

    if (f === "identites") {
      try {
        const n = selectedEntry.notes ? JSON.parse(selectedEntry.notes) : {};
        setIdData({
          id: selectedEntry.id,
          firstName: n.firstName ?? "",
          lastName: n.lastName ?? "",
          civility: n.civility ?? "",
          email: n.email ?? "",
          phone: n.phone ?? "",
          birthDate: n.birthDate ?? "",
          address: n.address ?? "",
          postalCode: n.postalCode ?? "",
          city: n.city ?? "",
          country: n.country ?? ""
        });
      } catch {
        setIdData((prev) => ({ ...prev, id: selectedEntry.id }));
      }
    }
  }, [selectedEntry?.id, defaultGroup]);

  const cancel = () => {
    setSelectedEntry(null);
    setSelectedEntryId(null);
    navigation.goBack();
  };

  const handleSave = async () => {
    if (entryType === "cartes") {
      const fullNumber = cardNumberRaw.replace(/\D/g, "");
      if (fullNumber.length < 13 || fullNumber.length > 19) return;
      const id = isEdit && selectedEntry ? selectedEntry.id : "";
      const entry = cardToEntry(
        {
          fullNumber,
          expiry: cardExpiry,
          cvv: cardCvv,
          cardholderName: cardholderName.trim()
        },
        id
      );
      if (isEdit && selectedEntry) {
        addOrUpdateEntry(entry);
      } else {
        const { id: _id, ...rest } = entry;
        addOrUpdateEntry(rest);
      }
    } else if (entryType === "notes") {
      if (isEdit && selectedEntry) {
        addOrUpdateEntry({
          id: selectedEntry.id,
          folder: "notes",
          url: "",
          username: noteTitle.trim(),
          password: "",
          notes: noteContent.trim(),
          notesMasked: noteMasked
        });
      } else {
        addOrUpdateEntry({
          folder: "notes",
          url: "",
          username: noteTitle.trim(),
          password: "",
          notes: noteContent.trim(),
          notesMasked: noteMasked
        });
      }
    } else if (entryType === "identites") {
      const id = isEdit && selectedEntry ? selectedEntry.id : "";
      const entry = identityToEntry({ ...idData, id });
      if (isEdit && selectedEntry) {
        addOrUpdateEntry(entry);
      } else {
        const { id: _id, ...rest } = entry;
        addOrUpdateEntry(rest);
      }
    } else if (entryType === "seeds") {
      const rawPhrase = seedWords.slice(0, seedLength).map((w) => w.trim()).filter(Boolean).join(" ");
      const data = {
        folder: "seeds" as typeof defaultGroup,
        url: "",
        username: "",
        password: rawPhrase,
        notes: JSON.stringify({
          walletName: seedWalletName.trim(),
          appPassword: seedAppPassword
        }),
        notesMasked: true
      };
      if (isEdit && selectedEntry) {
        addOrUpdateEntry({ ...data, id: selectedEntry.id });
      } else {
        addOrUpdateEntry(data);
      }
    } else {
      if (isEdit && selectedEntry) {
        const tags = tagsInput.split(",").map((t) => t.trim()).filter(Boolean);
        addOrUpdateEntry({
          ...selectedEntry,
          folder: "identifiants",
          url: url.trim(),
          username: username.trim(),
          password: password.trim(),
          notes: notes.trim() || undefined,
          totpSecret: totpSecret.trim() || undefined,
          notesMasked: notesMasked,
          customGroup: customGroup.trim() || undefined,
          tags: tags.length > 0 ? tags : undefined,
          favorite: isFavorite || undefined
        });
      } else {
        const tags = tagsInput.split(",").map((t) => t.trim()).filter(Boolean);
        addOrUpdateEntry({
          folder: "identifiants",
          url: url.trim(),
          username: username.trim(),
          password: password.trim(),
          notes: notes.trim() || undefined,
          totpSecret: totpSecret.trim() || undefined,
          notesMasked: notesMasked,
          customGroup: customGroup.trim() || undefined,
          tags: tags.length > 0 ? tags : undefined,
          favorite: isFavorite || undefined
        });
      }
    }
    setSelectedEntry(null);
    setSelectedEntryId(null);
    navigation.goBack();
  };

  const canSave = () => {
    if (entryType === "cartes") {
      const n = cardNumberRaw.replace(/\D/g, "");
      return n.length >= 13 && n.length <= 19;
    }
    if (entryType === "notes") return noteContent.trim().length > 0;
    if (entryType === "seeds") {
      const w = seedWords.slice(0, seedLength).map((a) => a.trim()).filter(Boolean);
      return w.length > 0;
    }
    if (entryType === "identites") {
      return idData.firstName.trim() !== "" || idData.lastName.trim() !== "" || idData.email.trim() !== "";
    }
    return true;
  };

  return (
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}>
        
        <View style={s.navbar}>
          <TouchableOpacity style={s.navBtn} onPress={cancel}>
            <Text style={s.navBtnCancel}>{t("addEntryScreen.cancel")}</Text>
          </TouchableOpacity>
          <Text style={s.navTitle}>{isEdit ? t("addEntryScreen.edit") : t("addEntryScreen.newEntry")}</Text>
          <TouchableOpacity style={s.navBtn} onPress={handleSave} disabled={!canSave()}>
            <Text style={[s.navBtnSave, !canSave() && s.navBtnDisabled]}>{t("addEntryScreen.save")}</Text>
          </TouchableOpacity>
        </View>

        {!isEdit &&
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.typeRow}
          contentContainerStyle={s.typeRowContent}>
          
            {ENTRY_TYPES.map((t) =>
          <TouchableOpacity
            key={t.id}
            style={[s.typeBtn, entryType === t.id && s.typeBtnActive]}
            onPress={() => {
              // The API-key category has its own dedicated screen: never a
              // login form with hidden fields.
              if (t.id === "api") {
                setSelectedEntry(null);
                setSelectedEntryId(null);
                navigation.navigate("AddApiKey");
                return;
              }
              setEntryType(t.id);
            }}
            activeOpacity={0.7}>
            
                <View style={s.typeIcon}>
                  <t.Icon size={16} color={entryType === t.id ? C.accent : C.textMuted} />
                </View>
                <Text style={[s.typeLabel, entryType === t.id && s.typeLabelActive]}>{t.label}</Text>
              </TouchableOpacity>
          )}
          </ScrollView>
        }

        <ScrollView
          ref={scrollRef}
          style={s.scroll}
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive">

          {delegatedToAgent &&
          <View style={s.delegatedHint}>
              <Text style={s.delegatedHintText}>{t("agentMandate.delegatedEntryHint")}</Text>
            </View>
          }
          
          {entryType === "identifiants" &&
          <>
              <Field label={t("addEntryScreen.site")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.sitePlaceholder")}
                placeholderTextColor={C.placeholder}
                value={url}
                onChangeText={setUrl}
                autoCapitalize="none"
                keyboardType="url" />
              
              </Field>
              <Field label={t("addEntryScreen.username")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.usernamePlaceholder")}
                placeholderTextColor={C.placeholder}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                keyboardType="email-address" />
              
              </Field>
              <Field label={t("addEntryScreen.password")}>
                <View style={s.row}>
                  <TextInput
                  style={[s.input, s.inputFlex]}
                  placeholder={t("addEntryScreen.passwordPlaceholder")}
                  placeholderTextColor={C.placeholder}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none" />
                
                  <TouchableOpacity style={s.iconBtn} onPress={() => setShowPassword((v) => !v)}>
                    {showPassword ? <IconEyeOff size={20} color={C.textMuted} /> : <IconEye size={20} color={C.textMuted} />}
                  </TouchableOpacity>
                </View>
                <View style={[s.row, { marginTop: 8, flexWrap: "wrap", gap: 6 }]}>
                  <TouchableOpacity
                  style={s.genBtn}
                  onPress={async () => {
                    const pwd = generatePassword({ length });
                    setPassword(pwd);
                    setShowPassword(true);
                    await addToGeneratedHistory(pwd, length);
                  }}>
                  
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <IconZap size={16} color={C.accent} />
                        <Text style={s.genBtnText}>{t("common.generate")}</Text>
                      </View>
                    </TouchableOpacity>
                  {LENGTH_OPTIONS.map((n) =>
                <TouchableOpacity
                  key={n}
                  style={[s.lenBtn, length === n && s.lenBtnActive]}
                  onPress={() => setLength(n)}>
                  
                      <Text style={[s.lenBtnText, length === n && s.lenBtnTextActive]}>{n}</Text>
                    </TouchableOpacity>
                )}
                </View>
                <PasswordStrengthBar password={password} labels={{ label: t("locked.passwordStrengthLabel"), weak: t("locked.passwordStrengthWeak"), medium: t("locked.passwordStrengthMedium"), strong: t("locked.passwordStrengthStrong") }} />
                <PwnedPasswordHint password={password} />
              </Field>
              <Field label={t("addForm.customGroupLabel")}>
                <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, paddingVertical: 2 }}>
                
                  {}
                  <TouchableOpacity
                  style={[s.groupChip, !customGroup && s.groupChipActive]}
                  onPress={() => setCustomGroup("")}
                  activeOpacity={0.7}>
                  
                    <Text style={[s.groupChipText, !customGroup && s.groupChipTextActive]}>
                      {t("listPane.allGroups")}
                    </Text>
                  </TouchableOpacity>
                  {}
                  {[...new Set([...customFolders, ...allUsedGroups])].sort().map((g) =>
                <TouchableOpacity
                  key={g}
                  style={[s.groupChip, customGroup === g && s.groupChipActive]}
                  onPress={() => setCustomGroup(customGroup === g ? "" : g)}
                  activeOpacity={0.7}>
                  
                      <Text style={[s.groupChipText, customGroup === g && s.groupChipTextActive]}>{g}</Text>
                    </TouchableOpacity>
                )}
                  {}
                  <TouchableOpacity
                  style={[s.groupChip, { borderStyle: "dashed" }]}
                  onPress={() => {
                    Alert.prompt(
                      t("addForm.newGroup"),
                      t("addForm.groupNamePlaceholder"),
                      (name) => {
                        const trimmed = (name || "").trim();
                        if (!trimmed) return;
                        if (!customFolders.includes(trimmed)) {
                          setCustomFolders([...customFolders, trimmed]);
                        }
                        setCustomGroup(trimmed);
                      },
                      "plain-text",
                      "",
                      "default"
                    );
                  }}
                  activeOpacity={0.7}>
                  
                    <Text style={[s.groupChipText, { fontSize: 16 }]}>+</Text>
                  </TouchableOpacity>
                </ScrollView>
              </Field>
              <Field label={t("addEntryScreen.tags")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.tagsPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={tagsInput}
                onChangeText={setTagsInput}
                autoCapitalize="none" />
              </Field>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Star size={14} color="#f59e0b" fill="#f59e0b" />
                  <Text style={{ fontSize: 14, color: C.text }}>{t("addEntryScreen.favorite")}</Text>
                </View>
                <TouchableOpacity
                onPress={() => setIsFavorite((v) => !v)}
                activeOpacity={0.7}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: isFavorite ? "#f59e0b" : C.border,
                  backgroundColor: isFavorite ? "rgba(245,158,11,0.12)" : "transparent"
                }}>
                
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Star size={13} color={isFavorite ? "#f59e0b" : C.textMuted} fill={isFavorite ? "#f59e0b" : "none"} />
                    <Text style={{ fontSize: 13, color: isFavorite ? "#f59e0b" : C.textMuted, fontWeight: "500" }}>
                      {isFavorite ? t("addEntryScreen.favoriteYes") : t("addEntryScreen.favoriteNo")}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
              <Field label={t("addEntryScreen.totp")}>
                {isPremium ?
              <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.totpPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={totpSecret}
                onChangeText={setTotpSecret}
                secureTextEntry
                autoCapitalize="none" /> :


              <TouchableOpacity
                style={[s.input, { justifyContent: "center", backgroundColor: C.surface }]}
                onPress={() => {

                  navigation.navigate("Premium");
                }}
                activeOpacity={0.7}>
                
                    <Text style={{ color: C.textMuted, fontSize: 14 }}>
                      {t("addEntryScreen.totpPremiumRequired")}
                    </Text>
                  </TouchableOpacity>
              }
              </Field>
              <Field label={t("addEntryScreen.notes")}>
                <TextInput
                style={[s.input, s.textarea]}
                placeholder={t("addEntryScreen.notesPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={notes}
                onChangeText={setNotes}
                multiline
                textAlignVertical="top" />
              
              </Field>
            </>
          }

          {entryType === "cartes" &&
          <>
              <Field label={t("addEntryScreen.cardNumber")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.cardNumberPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={formatCardNumber(cardNumberRaw, getCardBrand(cardNumberRaw))}
                onChangeText={(t) => setCardNumberRaw(t.replace(/\D/g, "").slice(0, 19))}
                keyboardType="number-pad" />
              
              </Field>
              <View style={[s.row, { marginBottom: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Field label={t("addEntryScreen.expiry")}>
                    <TextInput
                    style={s.input}
                    placeholder={t("addEntryScreen.expiryPlaceholder")}
                    placeholderTextColor={C.placeholder}
                    value={cardExpiry}
                    onChangeText={(t) => setCardExpiry(formatExpiryMMAA(t))}
                    keyboardType="number-pad"
                    maxLength={5} />
                  
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  <Field label={t("addEntryScreen.cvv")}>
                    <TextInput
                    style={s.input}
                    placeholder={t("addEntryScreen.cvvPlaceholder")}
                    placeholderTextColor={C.placeholder}
                    value={cardCvv}
                    onChangeText={(t) => setCardCvv(t.replace(/\D/g, "").slice(0, 4))}
                    secureTextEntry
                    keyboardType="number-pad"
                    maxLength={4} />
                  
                  </Field>
                </View>
              </View>
              <Field label={t("addEntryScreen.cardholder")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.cardholderPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={cardholderName}
                onChangeText={setCardholderName} />
              
              </Field>
            </>
          }

          {entryType === "notes" &&
          <>
              <Field label={t("addEntryScreen.noteTitle")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.noteTitlePlaceholder")}
                placeholderTextColor={C.placeholder}
                value={noteTitle}
                onChangeText={setNoteTitle} />
              
              </Field>
              <Field label={t("addEntryScreen.noteContent")}>
                <TextInput
                style={[s.input, s.textarea]}
                placeholder={t("addEntryScreen.noteContentPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={noteContent}
                onChangeText={setNoteContent}
                multiline
                textAlignVertical="top" />
              
              </Field>
              <TouchableOpacity style={s.checkRow} onPress={() => setNoteMasked((v) => !v)}>
                <Text style={s.checkLabel}>{t("addEntryScreen.maskedByDefault")}</Text>
                {noteMasked ? <CheckSquare size={18} color={C.accent} /> : <Square size={18} color={C.accent} />}
              </TouchableOpacity>
            </>
          }

          {entryType === "seeds" &&
          <>
              <Field label={t("seed.walletName")}>
                <TextInput
                style={s.input}
                placeholder={t("seed.walletNamePlaceholder") || "Ex: Phantom, Metamask..."}
                placeholderTextColor={C.placeholder}
                value={seedWalletName}
                onChangeText={setSeedWalletName} />
              </Field>
              <Field label={t("seed.bip39Phrase")}>
                <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
                  <TouchableOpacity
                  style={[s.lenBtn, seedLength === 12 && s.lenBtnActive, { flex: 1, height: 40 }]}
                  onPress={() => setSeedLength(12)}>
                    <Text style={[s.lenBtnText, seedLength === 12 && s.lenBtnTextActive]}>12</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                  style={[s.lenBtn, seedLength === 24 && s.lenBtnActive, { flex: 1, height: 40 }]}
                  onPress={() => setSeedLength(24)}>
                    <Text style={[s.lenBtnText, seedLength === 24 && s.lenBtnTextActive]}>24</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
                  {seedWords.slice(0, seedLength).map((word, i) =>
                <View key={i} style={{ width: "48%", marginBottom: 12, position: "relative", justifyContent: "center" }}>
                      <Text style={{ position: "absolute", left: 10, fontSize: 11, color: C.textMuted, zIndex: 2 }}>{i + 1}.</Text>
                      <TextInput
                    ref={(el) => {seedInputRefs.current[i] = el;}}
                    style={[s.input, { paddingLeft: 30, paddingVertical: 10, fontSize: 13, height: 40 }, focusedSeedIndex === i && { borderColor: C.accent }]}
                    value={word}
                    onChangeText={(val) => {
                      if (val.includes(" ")) {
                        const parts = val.trim().split(/\s+/);
                        if (parts.length > 1) {
                          const nextWords = [...seedWords];
                          for (let k = 0; k < parts.length && i + k < seedLength; k++) {
                            nextWords[i + k] = parts[k];
                          }
                          nextSeedFocus.current = Math.min(i + parts.length, seedLength - 1);
                          setSeedWords(nextWords);
                          return;
                        }
                      }
                      const nextWords = [...seedWords];
                      nextWords[i] = val.trim();
                      setSeedWords(nextWords);
                    }}
                    onFocus={() => setFocusedSeedIndex(i)}
                    onBlur={() => {setTimeout(() => {setFocusedSeedIndex((prev) => prev === i ? null : prev);}, 150);}}
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    placeholder="..."
                    placeholderTextColor={C.placeholder} />
                  
                    </View>
                )}
                </View>
              </Field>
              <Field label={`${t("vault.password")} (${t("common.optional")})`}>
                <TextInput
                style={s.input}
                placeholder={t("seed.appPasswordPlaceholder") || "App password..."}
                placeholderTextColor={C.placeholder}
                value={seedAppPassword}
                onChangeText={setSeedAppPassword}
                secureTextEntry />
              </Field>
            </>
          }

          {entryType === "identites" &&
          <>
              <Field label={t("addEntryScreen.civility")}>
                <View style={s.row}>
                  {[
                { val: "", lab: t("identityForm.civilityNone") },
                { val: "M.", lab: t("identityForm.civilityMr") },
                { val: "Mme", lab: t("identityForm.civilityMrs") }].
                map((c) =>
                <TouchableOpacity
                  key={c.val || "x"}
                  style={[s.chip, idData.civility === c.val && s.chipActive]}
                  onPress={() => setIdData((d) => ({ ...d, civility: c.val }))}>
                      <Text style={[s.chipText, idData.civility === c.val && s.chipTextActive]}>{c.lab}</Text>
                    </TouchableOpacity>
                )}
                </View>
              </Field>
              <Field label={t("addEntryScreen.firstName")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.firstName")}
                placeholderTextColor={C.placeholder}
                value={idData.firstName}
                onChangeText={(t) => setIdData((d) => ({ ...d, firstName: t }))} />
              
              </Field>
              <Field label={t("addEntryScreen.lastName")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.lastName")}
                placeholderTextColor={C.placeholder}
                value={idData.lastName}
                onChangeText={(t) => setIdData((d) => ({ ...d, lastName: t }))} />
              
              </Field>
              <Field label={t("addEntryScreen.email")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.emailPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={idData.email}
                onChangeText={(t) => setIdData((d) => ({ ...d, email: t }))}
                keyboardType="email-address"
                autoCapitalize="none" />
              
              </Field>
              <Field label={t("addEntryScreen.phone")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.phonePlaceholder")}
                placeholderTextColor={C.placeholder}
                value={idData.phone}
                onChangeText={(t) => setIdData((d) => ({ ...d, phone: t }))}
                keyboardType="phone-pad" />
              
              </Field>
              <Field label={t("addEntryScreen.birthDate")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.birthDatePlaceholder")}
                placeholderTextColor={C.placeholder}
                value={idData.birthDate}
                onChangeText={(t) => setIdData((d) => ({ ...d, birthDate: t }))}
                keyboardType="numbers-and-punctuation" />
              
              </Field>
              <Field label={t("addEntryScreen.address")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.addressPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={idData.address}
                onChangeText={(t) => setIdData((d) => ({ ...d, address: t }))} />
              
              </Field>
              <View style={s.row}>
                <Field label={t("addEntryScreen.postalCode")}>
                  <TextInput
                  style={s.input}
                  placeholder={t("addEntryScreen.postalCodePlaceholder")}
                  placeholderTextColor={C.placeholder}
                  value={idData.postalCode}
                  onChangeText={(t) => setIdData((d) => ({ ...d, postalCode: t }))}
                  keyboardType="number-pad" />
                
                </Field>
                <Field label={t("addEntryScreen.city")}>
                  <TextInput
                  style={s.input}
                  placeholder={t("addEntryScreen.cityPlaceholder")}
                  placeholderTextColor={C.placeholder}
                  value={idData.city}
                  onChangeText={(t) => setIdData((d) => ({ ...d, city: t }))} />
                
                </Field>
              </View>
              <Field label={t("addEntryScreen.country")}>
                <TextInput
                style={s.input}
                placeholder={t("addEntryScreen.countryPlaceholder")}
                placeholderTextColor={C.placeholder}
                value={idData.country}
                onChangeText={(t) => setIdData((d) => ({ ...d, country: t }))} />
              
              </Field>
            </>
          }
        </ScrollView>
        {entryType === "seeds" && focusedSeedIndex !== null && seedSuggestions.length > 0 && seedWords[focusedSeedIndex]?.length > 0 &&
        <View style={s.suggestionsBar}>
            {seedSuggestions.map((suggestion) =>
          <TouchableOpacity
            key={suggestion}
            style={s.suggestionChip}
            onPress={() => {
              const nextWords = [...seedWords];
              nextWords[focusedSeedIndex] = suggestion;
              let nextIdx = focusedSeedIndex + 1;
              for (let k = focusedSeedIndex + 1; k < seedLength; k++) {
                if (!nextWords[k]) {nextIdx = k;break;}
              }
              if (nextIdx < seedLength) {
                nextSeedFocus.current = nextIdx;
              }
              setSeedWords(nextWords);
            }}>
                <Text style={s.suggestionChipText}>{suggestion}</Text>
              </TouchableOpacity>
          )}
          </View>
        }
      </KeyboardAvoidingView>
    </SafeAreaView>);

}

const AddEntryStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  navbar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 8,
    minHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface
  },
  navBtn: { paddingHorizontal: 10, paddingVertical: 8, minWidth: 80 },
  navBtnCancel: { fontSize: 15, color: C.textMuted, textAlign: "left" },
  navBtnSave: { fontSize: 15, color: C.accent, fontWeight: "600", textAlign: "right" },
  navBtnDisabled: { color: C.textMuted, opacity: 0.7 },
  navTitle: { flex: 1, fontSize: 16, fontWeight: "600", color: C.text, textAlign: "center" },

  typeRow: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    flexGrow: 0
  },
  typeRowContent: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8
  },
  typeBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceHover,
    gap: 6
  },
  typeBtnActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  typeIcon: { alignItems: "center", justifyContent: "center" },
  typeLabel: { fontSize: 13, fontWeight: "600", color: C.textMuted },
  typeLabelActive: { color: C.accent },

  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 300 },

  field: { marginBottom: 18 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 6
  },
  input: {
    backgroundColor: C.inputBg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: C.text
  },
  inputFlex: { flex: 1 },
  textarea: { minHeight: 80 },

  row: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    flexShrink: 0
  },
  iconBtnText: { fontSize: 18 },
  genBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border
  },
  genBtnText: { fontSize: 13, color: C.accent, fontWeight: "600" },
  lenBtn: {
    width: 36,
    height: 36,
    borderRadius: R.sm,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border
  },
  lenBtnActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  lenBtnText: { fontSize: 12, color: C.textMuted, fontWeight: "500" },
  lenBtnTextActive: { color: C.accent },

  checkRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18, paddingVertical: 4 },
  checkLabel: { fontSize: 13, color: C.textMuted },
  checkIcon: { fontSize: 18, color: C.accent },

  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: R.sm, borderWidth: 1, borderColor: C.border, backgroundColor: C.surfaceHover },
  chipActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  chipText: { fontSize: 13, color: C.textMuted },
  chipTextActive: { color: C.accent },

  groupChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceHover
  },
  groupChipActive: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft
  },
  groupChipText: {
    fontSize: 12,
    fontWeight: "500" as const,
    color: C.textMuted
  },
  groupChipTextActive: {
    color: C.accent,
    fontWeight: "600" as const
  },

  suggestionsBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  suggestionChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: R.pill,
    backgroundColor: C.accentSoft,
    borderWidth: 1,
    borderColor: C.accent
  },
  suggestionChipText: {
    fontSize: 13,
    color: C.accent,
    fontWeight: "600"
  },
  delegatedHint: {
    backgroundColor: C.accentSoft,
    borderRadius: R.sm,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    marginBottom: 12
  },
  delegatedHintText: { fontSize: 13, color: C.text, lineHeight: 18 }
});