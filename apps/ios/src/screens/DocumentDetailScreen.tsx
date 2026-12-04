





import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import * as Keychain from "react-native-keychain";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { useSecureScreen } from "../hooks/useSecureScreen";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { IconChevronLeft, IconLock, IconShield } from "../components/Icons";
import type { SecureDocumentType, SecureDocument } from "@vaultkeepr/core";
import { reassembleAndDecryptDocument } from "@vaultkeepr/core";
import { downloadDocumentFragments } from "../storage/documentStorage";
import { sha256 } from "@noble/hashes/sha2.js";
import { Buffer } from "buffer";
import { useWallet } from "../context/WalletContext";

const REVEAL_DURATION_SECONDS = 15;

type RouteParams = {DocumentDetail: {documentId: string;};};

import {
  IdCard,
  Globe,
  Car,
  Landmark,
  ShieldPlus,
  FileText } from
"lucide-react-native";

const DOC_TYPE_ICONS: Record<SecureDocumentType, any> = {
  cni: IdCard,
  passport: Globe,
  permit: Car,
  rib: Landmark,
  insurance: ShieldPlus,
  other: FileText
};


export default function DocumentDetailScreen() {
  const s = useThemedStyles(() => DocumentDetailStyles());
  const { t } = useLocale();
  useSecureScreen();
  const { vault, setVault, masterPassword, getMasterPasswordForSync, persistVault } = useVault();
  const navigation = useNavigation();
  const { address } = useWallet();
  const route = useRoute<RouteProp<RouteParams, "DocumentDetail">>();
  useVaultGuard();

  const documentId = route.params?.documentId;
  const document = vault?.documents?.find((d) => d.id === documentId);

  const [revealedImage, setRevealedImage] = useState<string | null>(null);
  const [isRevealing, setIsRevealing] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);


  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleReveal = useCallback(async () => {
    if (!document) return;

    try {

      const authResult = await Keychain.getGenericPassword({
        authenticationPrompt: {
          title: t("secureDocuments.revealHint")
        },
        service: "vaultKeeperBiometric"
      });

      if (authResult === false) {


      }

      setIsRevealing(true);
      hapticLight();


      const actualPassword = await getMasterPasswordForSync();
      if (!actualPassword) throw new Error("Authentification requise");
      const masterKeyBytes = sha256(new TextEncoder().encode(actualPassword));


      const downloadedFragments = await downloadDocumentFragments(document.fragments);


      const decryptedBytes = await reassembleAndDecryptDocument(
        downloadedFragments,
        document.nonce,
        masterKeyBytes
      );


      const b64 = Buffer.from(decryptedBytes).toString("base64");
      const finalUri = `data:${document.mimeType || "image/jpeg"};base64,${b64}`;

      setRevealedImage(finalUri);
      setIsRevealing(false);
      hapticSuccess();


      setCountdown(REVEAL_DURATION_SECONDS);
      timerRef.current = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            setRevealedImage(null);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (e) {
      setIsRevealing(false);
      Alert.alert(t("common.error"), e instanceof Error ? e.message : String(e));
    }
  }, [document, t]);

  const handleDelete = () => {
    if (!document || !vault) return;

    Alert.alert(
      t("secureDocuments.deleteConfirm"),
      t("secureDocuments.deleteWarning"),
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => {
          const updatedDocs = (vault.documents ?? []).filter(
            (d) => d.id !== document.id
          );
          const newVault = { ...vault, documents: updatedDocs };
          setVault(newVault);
          persistVault(newVault);
          hapticSuccess();
          navigation.goBack();
        }
      }]

    );
  };

  if (!document) {
    return (
      <SafeAreaView style={s.container} edges={["top"]}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.emptyState}>
          <Text style={s.emptyText}>Document not found</Text>
        </View>
      </SafeAreaView>);

  }

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle} numberOfLines={1}>
          {(() => {
            const Icon = DOC_TYPE_ICONS[document.type] || FileText;
            return <Icon size={16} color={C.text} style={{ opacity: 0.8 }} />;
          })()} {document.label || t(`secureDocuments.type${document.type.charAt(0).toUpperCase() + document.type.slice(1)}`)}
        </Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {}
        <View style={s.imageCard}>
          {revealedImage ?
          <>
              <Image
              source={{ uri: revealedImage }}
              style={s.documentImage}
              resizeMode="contain" />
            
              <View style={s.countdownBar}>
                <IconShield size={14} color={C.textMuted} />
                <Text style={s.countdownText}>
                  {t("secureDocuments.autoHide").replace("{seconds}", String(countdown))}
                </Text>
              </View>
            </> :

          <>
              {document.blurredThumbnail && document.blurredThumbnail.startsWith("data:image") ?
            <Image
              source={{ uri: document.blurredThumbnail }}
              style={s.documentImage}
              blurRadius={30}
              resizeMode="cover" /> :

            document.blurredThumbnail && document.blurredThumbnail.startsWith("cid:") ?
            <IpfsThumbnail doc={document} getMasterPasswordForSync={getMasterPasswordForSync} /> :

            <View style={[s.documentImage, s.placeholderImage, { backgroundColor: C.surfaceHover }]}>
                  {(() => {
                const Icon = DOC_TYPE_ICONS[document.type] || FileText;
                return <Icon size={80} color={C.text} />;
              })()}
                </View>
            }
              <View style={s.lockOverlay}>
                <IconLock size={32} color="#fff" />
                <Text style={s.lockText}>{t("secureDocuments.revealHint")}</Text>
              </View>
            </>
          }
        </View>

        {}
        {!revealedImage &&
        <TouchableOpacity
          style={s.revealBtn}
          onPress={handleReveal}
          disabled={isRevealing}
          activeOpacity={0.7}>
          
            {isRevealing ?
          <>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={s.revealBtnText}>{t("secureDocuments.downloading")}</Text>
              </> :

          <>
                <IconLock size={16} color="#fff" />
                <Text style={s.revealBtnText}>{t("secureDocuments.reveal")}</Text>
              </>
          }
          </TouchableOpacity>
        }

        {}
        {document.ocr &&
        <View style={s.ocrCard}>
            <Text style={s.ocrTitle}>OCR</Text>
            {document.ocr.fullName &&
          <View style={s.ocrRow}>
                <Text style={s.ocrLabel}>{t("secureDocuments.ocrName")}</Text>
                <Text style={s.ocrValue}>{document.ocr.fullName}</Text>
              </View>
          }
            {document.ocr.documentNumber &&
          <View style={s.ocrRow}>
                <Text style={s.ocrLabel}>{t("secureDocuments.ocrNumber")}</Text>
                <Text style={s.ocrValue}>{document.ocr.documentNumber}</Text>
              </View>
          }
            {document.ocr.expiryDate &&
          <View style={s.ocrRow}>
                <Text style={s.ocrLabel}>{t("secureDocuments.ocrExpiry")}</Text>
                <Text style={s.ocrValue}>{document.ocr.expiryDate}</Text>
              </View>
          }
          </View>
        }

        {}
        <View style={s.metaCard}>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Type</Text>
            <Text style={s.metaValue}>{document.mimeType}</Text>
          </View>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Size</Text>
            <Text style={s.metaValue}>
              {(document.originalSize / 1024).toFixed(1)} KB
            </Text>
          </View>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Fragments</Text>
            <Text style={s.metaValue}>{document.fragments.length} chunks</Text>
          </View>
          <View style={s.metaRow}>
            <Text style={s.metaLabel}>Added</Text>
            <Text style={s.metaValue}>{document.addedAt}</Text>
          </View>
        </View>

        {}
        <TouchableOpacity
          style={s.deleteBtn}
          onPress={handleDelete}
          activeOpacity={0.7}>
          
          <Text style={s.deleteBtnText}>{t("common.delete")}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>);

}

function IpfsThumbnail({ doc, getMasterPasswordForSync }: {doc: SecureDocument;getMasterPasswordForSync: () => Promise<string | null>;}) {
  const s = useThemedStyles(() => DocumentDetailStyles());
  const [uri, setUri] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const fetchThumb = async () => {
      try {
        const parts = doc.blurredThumbnail.split("|");
        const cidPart = parts[0].replace("cid:", "");
        const noncePart = parts[1].replace("nonce:", "");

        const actualPw = await getMasterPasswordForSync();
        if (!actualPw) return;
        const masterKeyBytes = sha256(new TextEncoder().encode(actualPw));
        const frag = await downloadDocumentFragments([cidPart]);
        const decBytes = await reassembleAndDecryptDocument(frag, noncePart, masterKeyBytes);

        if (active) {
          const b64 = Buffer.from(decBytes).toString("base64");
          setUri(`data:${doc.mimeType || "image/jpeg"};base64,${b64}`);
        }
      } catch (e) {
        logger.warn("IpfsThumb err", e);
      }
    };
    fetchThumb();
    return () => {active = false;};
  }, [doc.blurredThumbnail, doc.mimeType]);

  if (!uri) {
    return (
      <View style={[s.documentImage, s.placeholderImage, { backgroundColor: C.surfaceHover }]}>
        <ActivityIndicator size="small" color={C.text} />
      </View>);

  }

  return (
    <Image
      source={{ uri }}
      style={s.documentImage}
      blurRadius={30}
      resizeMode="cover" />);


}

const DocumentDetailStyles = () => StyleSheet.create({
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
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { color: C.textMuted, fontSize: 16 },
  imageCard: {
    borderRadius: R.lg,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    ...shadows.card
  },
  documentImage: {
    width: "100%",
    height: 220
  },
  placeholderImage: {
    backgroundColor: C.surfaceHover,
    alignItems: "center",
    justifyContent: "center"
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    gap: 8
  },
  lockText: { color: "rgba(255,255,255,0.7)", fontSize: 13, fontWeight: "500" },
  countdownBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    backgroundColor: C.surfaceHover,
    borderTopWidth: 1,
    borderTopColor: C.border
  },
  countdownText: { color: C.textMuted, fontSize: 12, fontWeight: "600" },
  revealBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.accent,
    borderRadius: R.pill,
    paddingVertical: 14,
    ...shadows.card
  },
  revealBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  ocrCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
    ...shadows.card
  },
  ocrTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: C.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4
  },
  ocrRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ocrLabel: { fontSize: 14, color: C.textMuted },
  ocrValue: { fontSize: 14, color: C.text, fontWeight: "600" },
  metaCard: {
    backgroundColor: C.surface,
    borderRadius: R.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
    ...shadows.card
  },
  metaRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  metaLabel: { fontSize: 13, color: C.textMuted },
  metaValue: { fontSize: 13, color: C.text, fontWeight: "500", fontFamily: "monospace" },
  deleteBtn: {
    backgroundColor: "rgba(239,68,68,0.1)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    borderRadius: R.pill,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8
  },
  deleteBtnText: { color: "#ef4444", fontSize: 14, fontWeight: "600" }
});