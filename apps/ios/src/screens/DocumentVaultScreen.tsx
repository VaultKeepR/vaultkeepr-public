





import { logger } from "@vaultkeepr/logger";
import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  Alert } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../context/PremiumContext";
import { useVaultGuard } from "../hooks/useVaultGuard";
import { C, R, shadows, useThemedStyles } from "../theme";
import {
  IconChevronLeft,
  IconLock,
  IconShield } from
"../components/Icons";
import { reassembleAndDecryptDocument } from "@vaultkeepr/core";
import { getMaxSecureDocumentsForTier } from "@vaultkeepr/premium";
import { downloadDocumentFragments } from "../storage/documentStorage";
import { sha256 } from "@noble/hashes/sha2.js";
import { Buffer } from "buffer";
import type { RootStackParamList } from "../navigation/RootNavigator";
import type { SecureDocumentType, SecureDocument } from "@vaultkeepr/core";

import { ShieldCheck } from "lucide-react-native";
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


function getDocTypeLabel(type: SecureDocumentType, t: (key: string) => string): string {
  const map: Record<SecureDocumentType, string> = {
    cni: t("secureDocuments.typeCni"),
    passport: t("secureDocuments.typePassport"),
    permit: t("secureDocuments.typePermit"),
    rib: t("secureDocuments.typeRib"),
    insurance: t("secureDocuments.typeInsurance"),
    other: t("secureDocuments.typeOther")
  };
  return map[type] || type;
}

export default function DocumentVaultScreen() {
  const s = useThemedStyles(() => DocumentVaultStyles());
  const { t } = useLocale();
  const { vault } = useVault();
  const { isPremium, tier } = usePremium();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  useVaultGuard();

  const documents = vault?.documents ?? [];
  const maxDocs = getMaxSecureDocumentsForTier(tier);
  const canAdd = documents.length < maxDocs;

  const handleAdd = () => {
    if (!canAdd) {
      Alert.alert(
        isPremium ? t("secureDocuments.limitReached") : "Premium",
        isPremium ?
        t("secureDocuments.limitReached") :
        t("secureDocuments.premiumRequired") || "Passez Premium pour stocker jusqu'a 10 documents.",
        [
        { text: t("common.cancel"), style: "cancel" },
        ...(!isPremium ? [{ text: "Premium", onPress: () => navigation.navigate("Premium") }] : [])]

      );
      return;
    }
    navigation.navigate("AddDocument" as any);
  };

  const handleDocumentPress = (docId: string) => {
    navigation.navigate("DocumentDetail" as any, { documentId: docId });
  };

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={s.backBtn}>
          
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>{t("secureDocuments.title")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {}
        <View style={s.subtitleRow}>
          <View style={s.subtitleLeft}>
            <IconShield size={18} color={C.accent} />
            <Text style={s.subtitle}>{t("secureDocuments.subtitle")}</Text>
          </View>
          <Text style={s.docCount}>
            {t("secureDocuments.documentCount").replace("{count}", String(documents.length))} / {maxDocs}
          </Text>
        </View>

        {}
        <View style={s.securityBadge}>
          <IconLock size={14} color={C.textMuted} />
          <Text style={s.securityBadgeText}>XChaCha20-Poly1305 · 4-Fragment IPFS</Text>
        </View>

        {documents.length === 0 ? (

        <View style={s.emptyState}>
            <ShieldCheck size={48} color={C.accent} />
            <Text style={s.emptyTitle}>{t("secureDocuments.emptyState")}</Text>
            <Text style={s.emptyHint}>{t("secureDocuments.emptyStateHint")}</Text>
          </View>) : (


        <View style={s.grid}>
            {documents.map((doc) =>
          <TouchableOpacity
            key={doc.id}
            style={s.card}
            activeOpacity={0.7}
            onPress={() => handleDocumentPress(doc.id)}>
            
                <View style={s.cardImageWrapper}>
                  {doc.blurredThumbnail && doc.blurredThumbnail.startsWith("data:image") ?
              <Image
                source={{ uri: doc.blurredThumbnail }}
                style={s.cardImage}
                blurRadius={25}
                resizeMode="cover" /> :

              doc.blurredThumbnail && doc.blurredThumbnail.startsWith("cid:") ?
              <IpfsThumbnail doc={doc} /> :

              <View style={[s.cardImage, s.cardImagePlaceholder, { backgroundColor: C.surfaceHover }]}>
                      {(() => {
                  const Icon = DOC_TYPE_ICONS[doc.type] || FileText;
                  return <Icon size={40} color={C.text} />;
                })()}
                    </View>
              }
                  <View style={s.cardOverlay}>
                    <IconLock size={20} color="#fff" />
                  </View>
                </View>
                <View style={s.cardInfo}>
                  {(() => {
                const Icon = DOC_TYPE_ICONS[doc.type] || FileText;
                return <Icon size={20} color={C.textMuted} />;
              })()}
                  <View style={s.cardTextCol}>
                    <Text style={s.cardLabel} numberOfLines={1}>
                      {doc.label || getDocTypeLabel(doc.type, t)}
                    </Text>
                    <Text style={s.cardType}>
                      {getDocTypeLabel(doc.type, t)}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
          )}
          </View>)
        }

        {}
        <TouchableOpacity
          style={[s.addBtn, !canAdd && s.addBtnDisabled]}
          onPress={handleAdd}
          activeOpacity={0.7}>
          
          <Text style={s.addBtnText}>+ {t("secureDocuments.addDocument")}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>);

}

function IpfsThumbnail({ doc }: {doc: SecureDocument;}) {
  const s = useThemedStyles(() => DocumentVaultStyles());
  const [uri, setUri] = React.useState<string | null>(null);
  const { getMasterPasswordForSync } = useVault();

  React.useEffect(() => {
    let active = true;
    const fetchThumb = async () => {
      try {
        const parts = doc.blurredThumbnail.split("|");
        const cidPart = parts[0].replace("cid:", "");
        const noncePart = parts[1].replace("nonce:", "");

        const currentPw = await getMasterPasswordForSync();
        if (!currentPw) return;

        const masterKeyBytes = sha256(new TextEncoder().encode(currentPw));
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
    const Icon = DOC_TYPE_ICONS[doc.type] || FileText;
    return (
      <View style={[s.cardImage, s.cardImagePlaceholder, { backgroundColor: C.surfaceHover }]}>
        <Icon size={40} color={C.text} />
      </View>);

  }

  return (
    <Image
      source={{ uri }}
      style={s.cardImage}
      blurRadius={25}
      resizeMode="cover" />);


}

const DocumentVaultStyles = () => StyleSheet.create({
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
  subtitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  subtitleLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  subtitle: { fontSize: 14, color: C.textMuted, fontWeight: "500" },
  docCount: { fontSize: 12, color: C.textMuted, fontWeight: "600" },
  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: "flex-start"
  },
  securityBadgeText: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: "600",
    letterSpacing: 0.3
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 12
  },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { fontSize: 18, fontWeight: "700", color: C.text },
  emptyHint: { fontSize: 14, color: C.textMuted, textAlign: "center" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12
  },
  card: {
    width: "48%" as any,
    backgroundColor: C.surface,
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    overflow: "hidden",
    ...shadows.card
  },
  cardImageWrapper: {
    height: 100,
    backgroundColor: C.bg,
    position: "relative",
    overflow: "hidden"
  },
  cardImage: {
    width: "100%",
    height: "100%"
  },
  cardImagePlaceholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surfaceHover
  },
  cardImagePlaceholderText: { fontSize: 32 },
  cardOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center"
  },
  cardInfo: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    gap: 8
  },
  cardEmoji: { fontSize: 20 },
  cardTextCol: { flex: 1 },
  cardLabel: { fontSize: 13, fontWeight: "600", color: C.text },
  cardType: { fontSize: 11, color: C.textMuted, marginTop: 1 },
  addBtn: {
    backgroundColor: C.accent,
    borderRadius: R.pill,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
    ...shadows.card
  },
  addBtnDisabled: { opacity: 0.4 },
  addBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" }
});