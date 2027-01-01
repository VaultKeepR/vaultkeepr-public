import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Share,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Modal,
  ActivityIndicator } from
"react-native";
import { Check, Fingerprint, ScanFace, KeyRound, Download } from "lucide-react-native";
import * as Keychain from "react-native-keychain";
import { markBackupNudgePending, clearPendingBackupNudge } from "../../lib/encryptedBackup";
import { BackupPasswordSetupModal } from "../BackupPasswordSetupModal";
import * as DocumentPicker from "expo-document-picker";
import { readAsStringAsync } from "expo-file-system/legacy";
import { C, R, Glass, useThemedStyles } from "../../theme";
import { BackButton } from "./BackButton";
import { MethodCard } from "./MethodCard";
import { Separator } from "./Separator";
import { PillBadge, PillRow } from "./PillBadge";
import { FadeInView } from "../FadeInView";
import { ButtonPrimary } from "../ButtonPrimary";
import { PasswordStrengthBar } from "../PasswordStrengthBar";
import { PwnedPasswordHint } from "../PwnedPasswordHint";
import { OverwriteConfirmModal } from "../OverwriteConfirmModal";
import { ImportMethodModal } from "./ImportMethodModal";
import { useReduceMotion } from "../../hooks/useReduceMotion";
import { useLocale } from "../../context/LocaleContext";
import { useVault } from "../../context/VaultContext";
import { useArgon2 } from "../../sync/Argon2WebView";
import { useNfc } from "../../context/NfcContext";
import type { DeriveKeyPasswordFn } from "../../storage/vaultStorage";
import { isBiometricPrefEnabled } from "../../storage/vaultStorage";
import { resolvePostImportBiometricNotice } from "../../lib/postImportBiometric";
import { parseImportText, skippedAttachmentsWarning } from "../../lib/importText";
import { probeBiometricAuthentication } from "../../lib/biometricProbe";

interface LockCreateProps {
  onBack: () => void;
  biometryType: string | null;
  hasStoredVault: boolean;
  autoImport?: boolean;
}

export function LockCreate({ onBack, biometryType, hasStoredVault, autoImport }: LockCreateProps) {
  const s = useThemedStyles(() => LockCreateStyles());
  const { t } = useLocale();
  const reduceMotion = useReduceMotion();
  const { createVault, error, setError, loading, setBiometricEnabled, exportBackupFile } = useVault();
  const { computeArgon2 } = useArgon2();
  const { isSupported: nfcSupported } = useNfc();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOverwriteConfirm, setShowOverwriteConfirm] = useState(false);
  const [pendingCreatePwd, setPendingCreatePwd] = useState<string | null>(null);
  const [importedEntries, setImportedEntries] = useState<import("@vaultkeepr/core").VaultEntry[] | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importWarning, setImportWarning] = useState<string | null>(null);
  const [pendingEncryptedContent, setPendingEncryptedContent] = useState<string | null>(null);
  const [showDecryptPrompt, setShowDecryptPrompt] = useState(false);
  const [decryptPassword, setDecryptPassword] = useState("");
  const [showBackupSetup, setShowBackupSetup] = useState(false);
  // "create" asks for the backup password of a new biometric-only vault, "import" for the vault
  // rebuilt from a restored file: both end up with a device-only unlock, so both need one.
  const [backupSetupPurpose, setBackupSetupPurpose] = useState<"create" | "import">("create");
  // Password chosen for the vault once the backup password has been set (biometric flows only).
  const [pendingBiometricPwd, setPendingBiometricPwd] = useState<string | null>(null);
  // True while the backup is being decrypted (Argon2 takes seconds): shows a loader and blocks re-submits.
  const [decryptBusy, setDecryptBusy] = useState(false);
  // True while the imported entries are written into a new vault (second Argon2 derivation).
  const [importing, setImporting] = useState(false);
  // Real steps only: 1/2 decryption (Argon2 + AEAD in one core call), 2/2 vault creation. No fake percentage.
  const [importStep, setImportStep] = useState<1 | 2 | null>(null);

  const deriveKeyPwdViaWebView: DeriveKeyPasswordFn = useCallback(
    async (pwd, salt) => {
      const pwBytes = new TextEncoder().encode(pwd);
      return computeArgon2(pwBytes, salt, { t: 3, m: 65536, p: 4, dkLen: 32 });
    },
    [computeArgon2]
  );

  const executeCreate = async (overridePassword?: string) => {
    const finalPwd = overridePassword || password.trim();
    if (!finalPwd) return;
    await createVault(finalPwd, deriveKeyPwdViaWebView, importedEntries ?? undefined);
    if (importedEntries) setImportedEntries(null);
    markBackupNudgePending();
  };

  const handleCreatePassword = async () => {
    setError(null);
    if (!password.trim()) {setError(t("unlock.enterPassword"));return;}
    if (password !== confirmPassword) {setError(t("unlock.passwordsMismatch"));return;}
    if (password.length < 8) {setError(t("unlock.minPasswordLength"));return;}

    if (hasStoredVault) {
      setShowOverwriteConfirm(true);
      return;
    }
    await executeCreate();
  };

  const handleBiometricCreate = async () => {
    try {
      setError(null);
      if (!(await probeBiometricAuthentication(t("unlock.biometricUnlock"), t("common.cancel")))) return;

      const randomBytes = new Uint8Array(32);
      crypto.getRandomValues(randomBytes);
      const prfKey = Array.from(randomBytes).map((b) => b.toString(16).padStart(2, "0")).join("");

      // This vault will only be unlockable with this device: a backup password is required before
      // anything is written, so the backup file can always be restored on a new device.
      setPendingBiometricPwd(prfKey);
      setBackupSetupPurpose("create");
      if (hasStoredVault) {
        setPendingCreatePwd(prfKey);
        setShowOverwriteConfirm(true);
        return;
      }
      setShowBackupSetup(true);
    } catch (e: any) {
      if (e.message !== "cancelled" && !e.message?.includes("cancel")) {
        setError(e.message || t("unlock.passkeyError"));
      }
    }
  };

  const handleBackupSetupCancel = () => {
    setShowBackupSetup(false);
    setPendingBiometricPwd(null);
    setError(t("backupPassword.requiredToExport"));
  };

  const handleBackupSetupSubmit = async (backupPwd: string) => {
    const prfKey = pendingBiometricPwd;
    if (!prfKey) throw new Error(t("unlock.passkeyError"));
    if (backupSetupPurpose === "import") setShowImportModal(false);
    await createVault(prfKey, deriveKeyPwdViaWebView, importedEntries ?? undefined, backupPwd);
    if (importedEntries) setImportedEntries(null);
    await clearPendingBackupNudge();
    await setBiometricEnabled(true, prfKey);
    if (backupSetupPurpose === "import") {
      Alert.alert(t("postImportReenroll.titleBiometric"), t("postImportReenroll.doneBiometric"));
    }
    setPendingBiometricPwd(null);
    setShowBackupSetup(false);
  };

  const handleExportEncrypted = async () => {
    try {
      await exportBackupFile(t("common.backupTitle"));
    } catch (e) {
      Alert.alert(t("common.error"), (e as Error).message);
    }
  };

  // Opened from "Restore a backup": go straight to the file picker, once.
  useEffect(() => {
    if (autoImport) void handleImportFile();
  }, []);

  const handleImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/comma-separated-values", "application/json", "text/plain", "*/*"],
        copyToCacheDirectory: true
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const content = await readAsStringAsync(asset.uri);
      const trimmed = content.trim();


      if (trimmed.startsWith("{")) {
        const { isEncryptedExport } = await import("@vaultkeepr/core");
        if (isEncryptedExport(trimmed)) {
          setPendingEncryptedContent(trimmed);
          setShowDecryptPrompt(true);
          return;
        }
        try {
          const parsed = JSON.parse(trimmed);

          if (parsed.ciphertext && parsed.nonce && (parsed.saltHex || parsed.envelope)) {
            setPendingEncryptedContent(trimmed);
            setShowDecryptPrompt(true);
            return;
          }

          if (Array.isArray(parsed.entries) && ("version" in parsed || "exportedAt" in parsed)) {
            if (!parsed.entries.length) {
              Alert.alert(t("common.error"), t("common.importNoEntries"));
              return;
            }


            if (parsed.secretKey && typeof parsed.secretKey === "string") {
              const AsyncStorage = (await import("@react-native-async-storage/async-storage")).default;
              const { setStoredSecretKey } = await import("../../storage/secretKeyStorage");
              await setStoredSecretKey(parsed.secretKey);
            }
            setImportedEntries(parsed.entries);
            setImportWarning(null);
            setShowImportModal(true);
            return;
          }
        } catch {}
      }


      const parsedImport = await parseImportText(trimmed, t);
      if (!parsedImport.vault.entries.length) {
        Alert.alert(t("common.error"), t("common.importNoEntries"));
        return;
      }
      if (parsedImport.secretKey) {
        const AsyncStorage = (await import("@react-native-async-storage/async-storage")).default;
        const { setStoredSecretKey } = await import("../../storage/secretKeyStorage");
        await setStoredSecretKey(parsedImport.secretKey);
      }

      setImportedEntries(parsedImport.vault.entries);
      setImportWarning(skippedAttachmentsWarning(parsedImport.skipped, t));
      setShowImportModal(true);
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message || "Import failed");
    }
  };

  const handleDecryptImport = async () => {
    if (decryptBusy || !pendingEncryptedContent || !decryptPassword.trim()) return;
    setDecryptBusy(true);
    setImportStep(1);
    try {
      const core = await import("@vaultkeepr/core");
      const { hexToBytes } = await import("@noble/hashes/utils.js");
      let vault: import("@vaultkeepr/core").Vault;
      let importedSecretKey: string | undefined;

      if (core.isEncryptedExport(pendingEncryptedContent)) {

        // Derive the key with the WebView Argon2 (same as createVault) instead of the JS implementation in core:
        // the JS KDF blocks the JS thread for seconds and the loader never paints. Params come from the file.
        const payload = JSON.parse(pendingEncryptedContent) as { salt: string; kdf?: { t?: number; m?: number; p?: number } };
        const saltBytes = hexToBytes(payload.salt);
        const pwBytes = new TextEncoder().encode(decryptPassword);
        const key = await computeArgon2(pwBytes, saltBytes, {
          t: payload.kdf?.t ?? 3,
          m: payload.kdf?.m ?? 65536,
          p: payload.kdf?.p ?? 4,
          dkLen: 32
        });
        const result = await core.importEncryptedVault(pendingEncryptedContent, decryptPassword, undefined, { key, salt: saltBytes });
        vault = result.vault;
        importedSecretKey = result.secretKey;
      } else {

        const parsed = JSON.parse(pendingEncryptedContent);
        const salt = hexToBytes(parsed.saltHex);
        const key = await deriveKeyPwdViaWebView(decryptPassword, salt);
        const encrypted = {
          ciphertext: parsed.ciphertext,
          nonce: parsed.nonce,
          commitment: parsed.commitment,
          version: parsed.commitment ? 2 : 1
        };
        const plaintext = core.decryptVault(encrypted, key, { wipeKeyAfterUse: false });
        vault = core.parseVault(plaintext as string);
      }

      if (!vault.entries.length) {
        Alert.alert(t("common.error"), t("common.importNoEntries"));
        return;
      }



      if (importedSecretKey) {
        const AsyncStorage = (await import("@react-native-async-storage/async-storage")).default;
        const { setStoredSecretKey } = await import("../../storage/secretKeyStorage");
        await setStoredSecretKey(importedSecretKey);
      }

      setShowDecryptPrompt(false);
      setDecryptPassword("");
      setPendingEncryptedContent(null);
      setImportedEntries(vault.entries);
      setShowImportModal(true);
    } catch (e: any) {
      Alert.alert(t("common.error"), e?.message || "Decryption failed");
    } finally {
      setDecryptBusy(false);
      setImportStep(null);
    }
  };

  const handleImportBiometric = async () => {
    try {
      setError(null);
      if (!(await probeBiometricAuthentication(t("unlock.biometricUnlock"), t("common.cancel")))) return;

      const randomBytes = new Uint8Array(32);
      crypto.getRandomValues(randomBytes);
      const prfKey = Array.from(randomBytes).map((b) => b.toString(16).padStart(2, "0")).join("");

      // Same rule as creation: the restored vault will only be unlockable on this device, so it
      // needs a backup password before anything is written.
      setPendingBiometricPwd(prfKey);
      setBackupSetupPurpose("import");
      setShowBackupSetup(true);
    } catch (e: any) {
      if (e.message !== "cancelled" && !e.message?.includes("cancel")) {
        setError(e.message || t("unlock.passkeyError"));
      }
    }
  };

  const handleImportPassword = async (pwd: string) => {
    setShowImportModal(false);
    setImporting(true);
    setImportStep(2);
    try {
      await createVault(pwd, deriveKeyPwdViaWebView, importedEntries ?? undefined, undefined, "import");
    } finally {
      setImporting(false);
      setImportStep(null);
    }
    setImportedEntries(null);
    if (await isBiometricPrefEnabled()) {
      const notice = await resolvePostImportBiometricNotice(t);
      if (notice) Alert.alert(t("common.success"), notice.message);
    }
  };

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}>
      
      <ScrollView
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        
        <FadeInView delay={reduceMotion ? 0 : 40} translateY={10} style={s.full}>
          <BackButton label={t("common.back")} onPress={onBack} />

          <Text style={s.title}>{t("unlock.createVaultTitle")}</Text>
          <Text style={s.subtitle}>{t("locked.createVaultChoose")}</Text>

          {error ? <Text style={s.errorText}>{error}</Text> : null}

          {}
          {biometryType && (() => {
            const isFace = biometryType === "Face" || biometryType === "Iris";
            const bioLabel = isFace ? "Face Unlock" : "Fingerprint";
            return (
              <>
              <MethodCard
                  variant="recommended"
                  icon={
                  isFace ?
                  <ScanFace size={22} color={Glass.green} strokeWidth={1.6} /> :
                  <Fingerprint size={22} color={Glass.green} strokeWidth={1.6} />
                  }
                  title={loading ? t("common.loading") : t("sync.passkeyCreate")}
                  description={`${bioLabel} / ${t("locked.passkeyCreateSubtitlePin")}`}
                  badge={t("common.recommended")}
                  onPress={handleBiometricCreate}
                  disabled={loading}>
                  
                <PillRow>
                  <PillBadge label="Passwordless" color="green" />
                  <PillBadge label={bioLabel} color="blue" />
                </PillRow>
              </MethodCard>

              <Separator text={t("common.or").toUpperCase()} />
            </>);

          })()}

          {}
          <MethodCard
            variant="ghost"
            icon={<KeyRound size={20} color={C.accent} strokeWidth={1.8} />}
            title={t("common.masterPassword")}
            description={t("locked.masterPasswordLocal")}
            collapsible>
            
            <PillRow>
              <PillBadge label="Argon2id" color="purple" />
              <PillBadge label={t("common.ipfsSync")} color="blue" />
            </PillRow>
            <TextInput
              style={s.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="next" />
            
            <PasswordStrengthBar
              password={password}
              labels={{
                label: t("locked.passwordStrengthLabel"),
                weak: t("locked.passwordStrengthWeak"),
                medium: t("locked.passwordStrengthMedium"),
                strong: t("locked.passwordStrengthStrong")
              }} />
            
            <PwnedPasswordHint password={password} />
            <TextInput
              style={s.input}
              placeholder={t("common.confirmPassword")}
              placeholderTextColor={C.textMuted}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={handleCreatePassword} />
            
            <ButtonPrimary
              label={t("unlock.createVault")}
              onPress={handleCreatePassword}
              loading={loading}
              style={{ marginTop: 4 }} />
            
          </MethodCard>

          {}
          <Separator text={t("common.or").toUpperCase()} />

          <TouchableOpacity
            style={s.importCard}
            onPress={handleImportFile}
            activeOpacity={0.7}>
            
            <View style={s.importHeader}>
              <View style={s.importIcon}>
                <Download size={18} color={C.accent} strokeWidth={2} />
              </View>
              <View style={s.importTextWrap}>
                <Text style={s.importTitle}>{t("common.importTitle")}</Text>
                <Text style={s.importDesc}>{t("common.importDesc")}</Text>
              </View>
            </View>
            <PillRow compact>
              <PillBadge label="CSV" color="blue" small />
              <PillBadge label="Bitwarden" color="green" small />
              <PillBadge label="1Password" color="purple" small />
              <PillBadge label="ProtonPass" color="purple" small />
            </PillRow>
            {importedEntries &&
            <View style={s.importBadge}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Check size={12} color={C.success} />
                  <Text style={s.importBadgeText}>
                    {importedEntries.length} {importedEntries.length > 1 ? "entries" : "entry"}
                  </Text>
                </View>
              </View>
            }
          </TouchableOpacity>
        </FadeInView>
      </ScrollView>

      <OverwriteConfirmModal
        visible={showOverwriteConfirm}
        onCancel={() => setShowOverwriteConfirm(false)}
        onOverwrite={async () => {
          setShowOverwriteConfirm(false);
          const pwd = pendingCreatePwd;
          setPendingCreatePwd(null);
          if (pwd) {
            // Overwriting with a device-only vault: the backup password comes next.
            setPendingBiometricPwd(pwd);
            setBackupSetupPurpose("create");
            setShowBackupSetup(true);
            return;
          }
          await executeCreate();
        }}
        onExport={handleExportEncrypted} />
      

      <BackupPasswordSetupModal
        visible={showBackupSetup}
        onCancel={handleBackupSetupCancel}
        onSubmit={handleBackupSetupSubmit} />

      <ImportMethodModal
        visible={showImportModal}
        entryCount={importedEntries?.length ?? 0}
        notice={importWarning}
        biometryType={biometryType}
        loading={loading}
        onBiometric={handleImportBiometric}
        onPassword={handleImportPassword}
        onCancel={() => {setShowImportModal(false);setImportedEntries(null);setImportWarning(null);}}
        t={t} />
      

      {}
      <Modal visible={showDecryptPrompt} transparent animationType="fade" onRequestClose={() => {setShowDecryptPrompt(false);setPendingEncryptedContent(null);setDecryptPassword("");}}>
        <View style={s.decryptOverlay}>
          <View style={s.decryptModal}>
            <Text style={s.decryptTitle}>{t("common.importVaultDetected")}</Text>
            <Text style={s.decryptBody}>{t("common.importEnterOldPassword")}</Text>
            <TextInput
              style={s.input}
              placeholder={t("common.masterPassword")}
              placeholderTextColor={C.textMuted}
              value={decryptPassword}
              onChangeText={setDecryptPassword}
              editable={!decryptBusy}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleDecryptImport} />
            
            <ButtonPrimary
              label={t("unlock.unlock")}
              onPress={handleDecryptImport}
              loading={decryptBusy}
              style={{ marginTop: 4 }} />
            
            <TouchableOpacity disabled={decryptBusy} style={s.decryptCancel} onPress={() => {setShowDecryptPrompt(false);setPendingEncryptedContent(null);setDecryptPassword("");}}>
              <Text style={s.decryptCancelText}>{t("common.back")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Full-screen loader while a backup is decrypted or written: the import takes seconds. */}
      <Modal visible={decryptBusy || importing} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color="#fff" />
          <Text style={{ color: "#fff", marginTop: 16 }}>{t("common.loading")}</Text>
          {importStep !== null ? (
            <>
              <Text style={{ color: "#fff", marginTop: 12, fontSize: 13 }}>
                {importStep === 1 ? "Étape 1/2 : déchiffrement" : "Étape 2/2 : création du coffre"} · {importStep === 1 ? 50 : 100} %
              </Text>
              <View style={{ height: 6, width: 220, backgroundColor: "rgba(255,255,255,0.25)", borderRadius: 3, marginTop: 8 }}>
                <View style={{ height: 6, width: importStep === 1 ? "50%" : "100%", backgroundColor: "#fff", borderRadius: 3 }} />
              </View>
            </>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>);

}

const LockCreateStyles = () => StyleSheet.create({
  flex: { flex: 1 },
  full: { width: "100%" },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    gap: 10
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.5,
    marginBottom: 4
  },
  subtitle: {
    fontSize: 13,
    color: C.textMuted,
    lineHeight: 19,
    marginBottom: 12
  },
  errorText: {
    color: C.destructive,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    backgroundColor: `${C.destructive}12`,
    padding: 12,
    borderRadius: R.md,
    borderWidth: 1,
    borderColor: `${C.destructive}22`,
    marginBottom: 4
  },
  input: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: C.text
  },
  importCard: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    borderRadius: R.lg,
    padding: 16,
    gap: 10,
    borderStyle: "dashed" as any
  },
  importHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  importIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(167,139,250,0.12)",
    alignItems: "center",
    justifyContent: "center"
  },
  importTextWrap: {
    flex: 1,
    gap: 2
  },
  importTitle: {
    fontSize: 14,
    fontWeight: "600" as const,
    color: C.text
  },
  importDesc: {
    fontSize: 11,
    color: C.textMuted,
    lineHeight: 16
  },
  importBadge: {
    alignSelf: "flex-start" as const,
    backgroundColor: "rgba(16,185,129,0.12)",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  importBadgeText: {
    fontSize: 12,
    fontWeight: "600" as const,
    color: "#34d399"
  },
  decryptOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24
  },
  decryptModal: {
    width: "100%" as const,
    maxWidth: 400,
    backgroundColor: C.surface,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: 24,
    gap: 16
  },
  decryptTitle: {
    fontSize: 20,
    fontWeight: "700" as const,
    color: C.text,
    textAlign: "center" as const
  },
  decryptBody: {
    fontSize: 14,
    color: C.textMuted,
    textAlign: "center" as const,
    lineHeight: 20
  },
  decryptCancel: {
    height: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const
  },
  decryptCancelText: {
    color: C.textMuted,
    fontSize: 14,
    fontWeight: "500" as const
  }
});