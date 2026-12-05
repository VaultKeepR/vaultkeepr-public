




import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator,
  Platform } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import { Buffer } from "buffer";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconChevronLeft, IconShield } from "../components/Icons";
import {
  Camera,
  ImagePlus,
  IdCard,
  Car,
  Landmark,
  FileText,
  FolderOpen,
  Check,
  Nfc } from
"lucide-react-native";
import { readPassportNfc, initNfc, diagnosticNfc } from "../lib/nfc";
import {
  generateDocumentId,
  encryptAndFragmentDocument,
  type SecureDocumentType,
  type SecureDocument } from
"@vaultkeepr/core";
import { getMaxSecureDocumentsForTier } from "@vaultkeepr/premium";
import { uploadDocumentFragments, uploadFragment } from "../storage/documentStorage";
import { useWallet } from "../context/WalletContext";
import { usePremium } from "../context/PremiumContext";
import { hexToBytes } from "@noble/hashes/utils.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { analyzeDocument } from "../lib/documentOcr";
import type { DocumentOcrData } from "@vaultkeepr/core";

type Step = "type" | "format" | "capture" | "camera" | "preview";

const DOC_TYPES: {type: SecureDocumentType;icon: any;labelKey: string;}[] = [
{ type: "cni", icon: IdCard, labelKey: "secureDocuments.typeCni" },
{ type: "permit", icon: Car, labelKey: "secureDocuments.typePermit" },
{ type: "rib", icon: Landmark, labelKey: "secureDocuments.typeRib" },
{ type: "other", icon: FileText, labelKey: "secureDocuments.typeOther" }];


export default function AddDocumentScreen() {
  const s = useThemedStyles(() => AddDocumentStyles());
  const { t } = useLocale();
  useSecureScreen();
  const { vault, setVault, getMasterPasswordForSync, persistVault } = useVault();
  const navigation = useNavigation();
  const { address } = useWallet();
  const { isPremium, tier } = usePremium();
  useVaultGuard();

  const [step, setStep] = useState<Step>("type");
  const [selectedType, setSelectedType] = useState<SecureDocumentType | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [docFormat, setDocFormat] = useState<"new" | "old" | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [ocrData, setOcrData] = useState<DocumentOcrData | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrName, setOcrName] = useState("");
  const [ocrNumber, setOcrNumber] = useState("");
  const [ocrExpiry, setOcrExpiry] = useState("");
  const [ocrBirthDate, setOcrBirthDate] = useState("");
  const [ocrGender, setOcrGender] = useState("");
  const [ocrFirstName, setOcrFirstName] = useState("");
  const [ocrLastName, setOcrLastName] = useState("");
  const [ocrNationality, setOcrNationality] = useState("");
  const [ocrDocumentType, setOcrDocumentType] = useState("");
  const [ocrIssuingAuthority, setOcrIssuingAuthority] = useState("");
  const [ocrFaceImage, setOcrFaceImage] = useState<string | null>(null);
  const [nfcLoading, setNfcLoading] = useState(false);

  const documents = vault?.documents ?? [];


  useEffect(() => {
    if (step === "preview" && imageUri && selectedType) {
      logger.debug("[AddDoc] OCR useEffect triggered. imageUri:", imageUri, "type:", selectedType);
      setOcrLoading(true);
      analyzeDocument(imageUri, selectedType).
      then((result) => {
        logger.debug("[AddDoc] OCR analyzeDocument result:", result ? "GOT DATA" : "null");
        if (result) {
          setOcrData(result);
          setOcrName(result.fullName || "");
          setOcrNumber(result.documentNumber || "");
          setOcrExpiry(result.expiryDate || "");
          setOcrBirthDate(result.birthDate || "");
        }
      }).
      catch((e) => {
        logger.error("[AddDoc] OCR analyzeDocument FAILED:", e);
      }).
      finally(() => setOcrLoading(false));
    }
  }, [step, imageUri, selectedType]);


  useEffect(() => {
    initNfc().then((supported: boolean) => {
      logger.debug("[AddDoc] NFC Support checked:", supported);
    });
  }, []);

  const handleSelectType = (type: SecureDocumentType) => {
    setSelectedType(type);
    hapticLight();
    if (type === "cni" || type === "permit") {
      setStep("format");
    } else {
      setStep("capture");
    }
  };

  const handleCamera = async () => {
    let perm = permission;
    if (!perm?.granted) {
      perm = await requestPermission();
    }
    if (!perm?.granted) {
      Alert.alert(t("common.error"), t("unlock.cameraPermissionRequired"));
      return;
    }
    setStep("camera");
  };

  const handleImport = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.2,
      base64: false
    });
    if (!result.canceled && result.assets?.[0]) {
      const normalized = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      setImageUri(normalized.uri);
      setStep("preview");
    }
  };

  const handleFiles = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "image/*",
        copyToCacheDirectory: true
      });
      if (!result.canceled && result.assets?.[0]) {
        const normalized = await ImageManipulator.manipulateAsync(
          result.assets[0].uri,
          [],
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
        );
        setImageUri(normalized.uri);
        setStep("preview");
      }
    } catch (e) {
      logger.warn("Doc picker", e);
    }
  };

  const handleNfcScan = async () => {
    if (nfcLoading) return;
    if (!ocrNumber) {
      Alert.alert("NFC", t("secureDocuments.nfcScanFirst"));
      return;
    }
    setNfcLoading(true);
    try {
      hapticLight();
      const res = await readPassportNfc({
        documentNumber: ocrNumber,
        birthDate: ocrBirthDate,
        expiryDate: ocrExpiry
      });


      if (typeof __DEV__ !== "undefined" && __DEV__) {
        logger.debug("[NFC-Scan] Result: <redacted: PII>");
      }
      if (res?.success) {
        hapticSuccess();
        const infos = [
        `Nom: ${res.firstName} ${res.lastName}`,
        `Doc: ${res.documentNumber}`,
        `Sexe: ${res.gender}`,
        `Nationalité: ${res.nationality}`].
        join('\n');


        setOcrName(`${res.firstName || ""} ${res.lastName || ""}`.trim());
        setOcrFirstName(res.firstName || "");
        setOcrLastName(res.lastName || "");
        setOcrNumber(res.documentNumber);
        if (res.dateOfBirth) setOcrBirthDate(res.dateOfBirth);
        if (res.expiryDate) setOcrExpiry(res.expiryDate);
        if (res.gender) setOcrGender(res.gender);
        if (res.nationality) setOcrNationality(res.nationality);
        if (res.documentType) setOcrDocumentType(res.documentType);
        if (res.issuingAuthority) setOcrIssuingAuthority(res.issuingAuthority);
        if (res.photoBase64) setOcrFaceImage(res.photoBase64);

        Alert.alert(t("secureDocuments.nfcSuccessTitle"), `${infos}\n\n${t("secureDocuments.nfcSuccessMsg")}`);
      } else {
        Alert.alert("NFC", JSON.stringify(res));
      }
    } catch (e: any) {
      logger.warn("[NFC-Scan] Error:", e);
      if (e.message !== "User cancel") {
        Alert.alert(t("secureDocuments.nfcErrorTitle"), t("secureDocuments.nfcErrorMsgNoChip"));
      }
    } finally {
      setNfcLoading(false);
    }
  };

  const handleSave = async () => {
    if (!imageUri || !selectedType || !vault) return;
    const maxDocs = getMaxSecureDocumentsForTier(tier);
    if (documents.length >= maxDocs) {
      Alert.alert(t("secureDocuments.limitReached"));
      return;
    }

    setSaving(true);
    hapticLight();

    try {
      logger.debug("[DEBUG-AddDoc] 1. Manipulation Image (Resize/Compress) ...");
      const manipResult = await ImageManipulator.manipulateAsync(
        imageUri,
        [{ resize: { width: 1600 } }],
        { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG }
      );

      logger.debug("[DEBUG-AddDoc] 1b. Lecture Base64...");

      const base64Str = await FileSystem.readAsStringAsync(manipResult.uri, {
        encoding: "base64"
      });

      const imageBytes = new Uint8Array(Buffer.from(base64Str, "base64"));



      const info = await FileSystem.getInfoAsync(imageUri);
      const fileSize = (info as any).size || imageBytes.length;


      const actualPassword = await getMasterPasswordForSync();
      if (!actualPassword) {
        throw new Error(t("vaultAlerts.autoSaveError") || "Master password missing");
      }
      const masterKeyBytes = sha256(new TextEncoder().encode(actualPassword));


      logger.debug("[DEBUG-AddDoc] 2a. Encryption thumbnail...");
      const { fragments: thumbFrag, nonce: thumbNonce } = await encryptAndFragmentDocument(
        imageBytes,
        masterKeyBytes,
        1
      );

      logger.debug("[DEBUG-AddDoc] 2b. Upload thumbnail fragment IPFS...");
      const thumbCid = await uploadFragment(thumbFrag[0], address || "");
      const thumbnailBase64 = `cid:${thumbCid}|nonce:${thumbNonce}`;


      setProgressMsg(t("secureDocuments.encrypting"));
      const { fragments, nonce } = await encryptAndFragmentDocument(
        imageBytes,
        masterKeyBytes,
        4
      );


      let fragmentCids: string[];
      if (address) {
        fragmentCids = await uploadDocumentFragments(
          fragments,
          address,
          (current, total) => {
            setProgressMsg(
              t("secureDocuments.fragmenting").
              replace("{n}", String(current)).
              replace("{total}", String(total))
            );
          }
        );
      } else {

        fragmentCids = fragments.map(
          (_, i) => `local-${generateDocumentId()}-${i}`
        );
      }


      let nfcFaceFragments: string[] | undefined;
      let nfcFaceNonce: string | undefined;

      if (ocrFaceImage) {
        setProgressMsg(t("secureDocuments.encryptingNfcPhoto"));

        const faceBytes = new Uint8Array(Buffer.from(ocrFaceImage, "base64"));
        const faceEncResult = await encryptAndFragmentDocument(faceBytes, masterKeyBytes, 2);
        nfcFaceNonce = faceEncResult.nonce;

        if (address) {
          nfcFaceFragments = await uploadDocumentFragments(
            faceEncResult.fragments,
            address,
            (current, total) => {
              setProgressMsg(
                t("secureDocuments.uploadNfcPhoto").
                replace("{current}", String(current)).
                replace("{total}", String(total))
              );
            }
          );
        } else {
          nfcFaceFragments = faceEncResult.fragments.map((_, i) => `local-face-${generateDocumentId()}-${i}`);
        }
      }


      const ocrResult: DocumentOcrData | undefined =
      ocrName || ocrNumber || ocrExpiry ?
      {
        fullName: ocrName || undefined,
        firstName: ocrFirstName || undefined,
        lastName: ocrLastName || undefined,
        documentNumber: ocrNumber || undefined,
        expiryDate: ocrExpiry || undefined,
        birthDate: ocrBirthDate || undefined,
        gender: ocrGender || undefined,
        nationality: ocrNationality || undefined,
        documentType: ocrDocumentType || undefined,
        issuingAuthority: ocrIssuingAuthority || undefined,
        rawText: ocrData?.rawText


      } :
      undefined;

      const newDoc: SecureDocument = {
        id: generateDocumentId(),
        type: selectedType,
        label: label.trim() || "",
        fragments: fragmentCids,
        nonce,
        nfcFaceFragments,
        nfcFaceNonce,
        blurredThumbnail: thumbnailBase64,
        ocr: ocrResult,
        originalSize: fileSize,
        mimeType: "image/jpeg",
        addedAt: new Date().toISOString().split("T")[0],
        modifiedAt: Date.now()
      };

      const updatedDocs = [...documents, newDoc];
      const newVault = { ...vault, documents: updatedDocs };
      setVault(newVault);
      persistVault(newVault);

      hapticSuccess();
      Alert.alert(t("common.success"), t("secureDocuments.saved"));
      navigation.goBack();
    } catch (e) {
      Alert.alert(
        t("common.error"),
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setSaving(false);
      setProgressMsg("");
    }
  };

  const goBack = () => {
    if (step === "preview") {
      setStep("capture");
      setImageUri(null);
    } else if (step === "capture") {
      if (selectedType === "cni" || selectedType === "permit") {
        setStep("format");
      } else {
        setStep("type");
        setSelectedType(null);
      }
    } else if (step === "format") {
      setStep("type");
      setSelectedType(null);
      setDocFormat(null);
    } else {
      navigation.goBack();
    }
  };

  if (step === "camera") {
    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <CameraView style={{ flex: 1 }} facing="back" ref={cameraRef} autofocus="on">
          <SafeAreaView style={{ flex: 1, justifyContent: "space-between" }} edges={["top", "bottom"]}>
            <View style={{ padding: 20, alignItems: "flex-start" }}>
              <TouchableOpacity onPress={() => setStep("capture")} style={{ padding: 10, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 8 }}>
                <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>{t("common.cancel") || "Annuler"}</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
              <View
                style={{
                  width: "90%",
                  height: selectedType === "cni" || selectedType === "permit" ? 240 : 450,
                  borderWidth: 3,
                  borderColor: C.accent,
                  borderRadius: 16,
                  backgroundColor: "transparent",
                  justifyContent: "flex-end",
                  overflow: "hidden"
                }}>
                
                {(selectedType === "cni" || selectedType === "permit") &&
                <View style={{ height: 60, backgroundColor: C.accentGlow, justifyContent: "center", alignItems: "center" }}>
                    <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>{t("secureDocuments.mrzTargetHint")}</Text>
                  </View>
                }
              </View>
            </View>

            <View style={{ paddingBottom: 40, alignItems: "center" }}>
              <TouchableOpacity
                onPress={async () => {
                  if (cameraRef.current) {
                    hapticLight();
                    const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
                    if (photo) {
                      const normalized = await ImageManipulator.manipulateAsync(
                        photo.uri,
                        [],
                        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
                      );
                      setImageUri(normalized.uri);
                      setStep("preview");
                    }
                  }
                }}
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 40,
                  backgroundColor: "rgba(255,255,255,0.3)",
                  justifyContent: "center",
                  alignItems: "center"
                }}>
                
                <View style={{ width: 66, height: 66, borderRadius: 33, backgroundColor: "#fff" }} />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </CameraView>
      </View>);

  }

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity onPress={goBack} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("secureDocuments.addDocument")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {}
        {step === "type" &&
        <>
            <Text style={s.stepTitle}>{t("secureDocuments.chooseType")}</Text>
            <View style={s.typeGrid}>
              {DOC_TYPES.map((dt) => {
              const IconComp = dt.icon;
              return (
                <TouchableOpacity
                  key={dt.type}
                  style={[
                  s.typeCard,
                  selectedType === dt.type && s.typeCardSelected]
                  }
                  onPress={() => handleSelectType(dt.type)}
                  activeOpacity={0.7}>
                  
                    <IconComp size={32} color={C.accent} style={{ marginBottom: 8 }} />
                    <Text style={s.typeLabel}>{t(dt.labelKey)}</Text>
                  </TouchableOpacity>);

            })}
            </View>
          </>
        }

        {}
        {step === "format" &&
        <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
              {(() => {
              const doc = DOC_TYPES.find((d) => d.type === selectedType);
              if (!doc) return null;
              const IconComp = doc.icon;
              return <IconComp size={24} color={C.text} style={{ marginRight: 8 }} />;
            })()}
              <Text style={{ fontSize: 24, fontWeight: "700", color: C.text }}>
                {t(`secureDocuments.type${(selectedType || "other").charAt(0).toUpperCase() + (selectedType || "other").slice(1)}`)}
              </Text>
            </View>
            <Text style={s.stepTitle}>{t("secureDocuments.formatPrompt")}</Text>
            <View style={{ gap: 16, marginTop: 8 }}>
              <TouchableOpacity
              style={[s.typeCard, { width: "100%", flexDirection: "row", alignItems: "center", padding: 16, justifyContent: "flex-start" }]}
              onPress={() => {
                setDocFormat("new");
                hapticLight();
                setStep("capture");
              }}
              activeOpacity={0.7}>
              
                <Nfc size={36} color={C.accent} style={{ marginRight: 16 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.typeLabel, { textAlign: "left", fontSize: 15 }]}>{t("secureDocuments.formatNew")}</Text>
                  <Text style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>{t("secureDocuments.formatNewSub")}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
              style={[s.typeCard, { width: "100%", flexDirection: "row", alignItems: "center", padding: 16, justifyContent: "flex-start" }]}
              onPress={() => {
                setDocFormat("old");
                hapticLight();
                setStep("capture");
              }}
              activeOpacity={0.7}>
              
                <IdCard size={36} color={C.accent} style={{ marginRight: 16 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.typeLabel, { textAlign: "left", fontSize: 15 }]}>{t("secureDocuments.formatOld")}</Text>
                  <Text style={{ fontSize: 12, color: C.textMuted, marginTop: 4 }}>{t("secureDocuments.formatOldSub")}</Text>
                </View>
              </TouchableOpacity>
            </View>
          </>
        }

        {}
        {step === "capture" &&
        <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
              {(() => {
              const doc = DOC_TYPES.find((d) => d.type === selectedType);
              if (!doc) return null;
              const IconComp = doc.icon;
              return <IconComp size={24} color={C.text} style={{ marginRight: 8 }} />;
            })()}
              <Text style={{ fontSize: 24, fontWeight: "700", color: C.text }}>
                {t(`secureDocuments.type${(selectedType || "other").charAt(0).toUpperCase() + (selectedType || "other").slice(1)}`)}
              </Text>
            </View>

            {(selectedType === "cni" || selectedType === "permit") &&
          <View style={{ backgroundColor: C.surfaceHover, padding: 12, borderRadius: R.md, marginBottom: 16 }}>
                <Text style={{ color: C.textMuted, fontSize: 14, fontWeight: "500", textAlign: "center" }}>
                  {t("secureDocuments.captureVersoHint")}
                </Text>
              </View>
          }

            <View style={s.captureOptions}>
              {Platform.OS !== "web" &&
            <TouchableOpacity style={s.captureBtn} onPress={handleCamera} activeOpacity={0.7}>
                  <Camera size={28} color={C.accent} style={{ marginBottom: 12 }} />
                  <Text style={s.captureBtnText}>{t("secureDocuments.captureCamera")}</Text>
                </TouchableOpacity>
            }
              <TouchableOpacity style={s.captureBtn} onPress={handleImport} activeOpacity={0.7}>
                <ImagePlus size={28} color={C.accent} style={{ marginBottom: 12 }} />
                <Text style={s.captureBtnText}>{t("secureDocuments.captureImport")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.captureBtn} onPress={handleFiles} activeOpacity={0.7}>
                <FolderOpen size={28} color={C.accent} style={{ marginBottom: 12 }} />
                <Text style={s.captureBtnText}>{t("secureDocuments.captureFiles") || "Fichiers"}</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ textAlign: "center", color: C.textMuted, marginTop: 12, fontSize: 13, fontWeight: "500" }}>{t("secureDocuments.maxSizeHint")}</Text>
          </>
        }

        {}
        {step === "preview" && imageUri &&
        <>
            <View style={s.previewCard}>
              <Image
              source={{ uri: imageUri }}
              style={s.previewImage}
              resizeMode="contain" />
            
            </View>

            <TextInput
            style={s.labelInput}
            value={label}
            onChangeText={setLabel}
            placeholder={t("secureDocuments.labelPlaceholder")}
            placeholderTextColor={C.textMuted} />
          

            {}
            <View style={s.ocrCard}>
              <View style={s.ocrHeader}>
                <Text style={s.ocrHeaderTitle}>OCR</Text>
                {ocrLoading &&
              <View style={s.ocrLoading}>
                    <ActivityIndicator size="small" color={C.accent} />
                    <Text style={s.ocrLoadingText}>{t("secureDocuments.ocrProcessing")}</Text>
                  </View>
              }
              </View>
              {selectedType !== "rib" &&
            <>
                  <View style={s.ocrField}>
                    <Text style={s.ocrFieldLabel}>{t("secureDocuments.ocrName")}</Text>
                    <TextInput
                  style={s.ocrFieldInput}
                  value={ocrName}
                  onChangeText={setOcrName}
                  placeholder="—"
                  placeholderTextColor={C.textMuted} />
                
                  </View>
                  <View style={s.ocrField}>
                    <Text style={s.ocrFieldLabel}>{t("secureDocuments.ocrNumber")}</Text>
                    <TextInput
                  style={s.ocrFieldInput}
                  value={ocrNumber}
                  onChangeText={setOcrNumber}
                  placeholder="—"
                  placeholderTextColor={C.textMuted} />
                
                  </View>
                  <View style={s.ocrField}>
                    <Text style={s.ocrFieldLabel}>{t("secureDocuments.ocrExpiry")}</Text>
                    <TextInput
                  style={s.ocrFieldInput}
                  value={ocrExpiry}
                  onChangeText={setOcrExpiry}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={C.textMuted} />
                
                  </View>
                  <View style={s.ocrField}>
                    <Text style={s.ocrFieldLabel}>{t("secureDocuments.ocrBirthDateReq")}</Text>
                    <TextInput
                  style={s.ocrFieldInput}
                  value={ocrBirthDate}
                  onChangeText={setOcrBirthDate}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={C.textMuted} />
                
                  </View>
                  
                  {ocrFaceImage &&
              <View style={{ alignItems: "center", marginVertical: 12 }}>
                      <Image
                  source={{ uri: `data:image/jpeg;base64,${ocrFaceImage}` }}
                  style={{ width: 100, height: 125, borderRadius: R.md, borderWidth: 1, borderColor: C.border }} />
                
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
                        <Check size={13} color="#22c55e" />
                        <Text style={{ fontSize: 13, color: "#22c55e", fontWeight: "600" }}>{t("secureDocuments.ocrPhotoExtracted")}</Text>
                      </View>
                    </View>
              }
                  
                  {ocrNumber && docFormat === "new" &&
              <TouchableOpacity
                style={[s.nfcButton, { marginTop: 16 }, nfcLoading && { opacity: 0.6 }]}
                onPress={handleNfcScan}
                disabled={nfcLoading}
                activeOpacity={0.8}>
                
                      {nfcLoading ?
                <ActivityIndicator size="small" color="#fff" /> :

                <Nfc size={20} color="#fff" />
                }
                      <Text style={s.nfcButtonText}>
                        {nfcLoading ? t("secureDocuments.nfcScanLoading") : t("secureDocuments.nfcScanVerify")}
                      </Text>
                    </TouchableOpacity>
              }
                </>
            }
            </View>

            {}
            <View style={s.securityInfo}>
              <IconShield size={16} color={C.textMuted} />
              <Text style={s.securityInfoText}>
                XChaCha20-Poly1305 · 4 fragments IPFS
              </Text>
            </View>

            <TouchableOpacity
            style={[s.saveBtn, saving && s.saveBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.7}>
            
              {saving ?
            <>
                  <ActivityIndicator size="small" color="#fff" />
                  <Text style={s.saveBtnText}>{progressMsg || t("secureDocuments.encrypting")}</Text>
                </> :

            <Text style={s.saveBtnText}>{t("secureDocuments.addDocument")}</Text>
            }
            </TouchableOpacity>
          </>
        }
      </ScrollView>
    </SafeAreaView>);

}

const AddDocumentStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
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
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    color: C.text,
    textAlign: "center",
    marginRight: 80
  },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  stepTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    marginBottom: 4
  },
  typeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12
  },
  typeCard: {
    width: "47%" as any,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 20,
    alignItems: "center",
    gap: 8,
    ...shadows.card
  },
  typeCardSelected: {
    borderColor: C.accent,
    backgroundColor: "rgba(196,74,74,0.06)"
  },
  typeEmoji: { fontSize: 32 },
  typeLabel: { fontSize: 13, fontWeight: "600", color: C.text, textAlign: "center" },
  captureOptions: { gap: 12 },
  captureBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    ...shadows.card
  },
  captureBtnEmoji: { fontSize: 24 },
  captureBtnText: { fontSize: 16, fontWeight: "600", color: C.text },
  previewCard: {
    borderRadius: R.lg,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },
  previewImage: {
    width: "100%",
    height: 250
  },
  labelInput: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.lg,
    padding: 14,
    fontSize: 15,
    color: C.text
  },
  securityInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8
  },
  securityInfoText: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: "600"
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.accent,
    borderRadius: R.pill,
    paddingVertical: 14,
    ...shadows.card
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  ocrCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    gap: 12,
    ...shadows.card
  },
  ocrHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  ocrHeaderTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1
  },
  ocrLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  ocrLoadingText: {
    fontSize: 12,
    color: C.textMuted
  },
  ocrField: { gap: 4 },
  ocrFieldLabel: {
    fontSize: 12,
    color: C.textMuted,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5
  },
  ocrFieldInput: {
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: C.text,
    fontWeight: "500"
  },
  nfcButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.surfaceHover,
    borderRadius: R.md,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: C.border
  },
  nfcButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600"
  }
});