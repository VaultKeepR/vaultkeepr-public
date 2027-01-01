import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  Platform,
  Modal,
  SafeAreaView as RNSafeAreaView } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { useWallet } from "../context/WalletContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";
import { showSafeError } from "../lib/showSafeError";
import { IconChevronLeft, IconLock, IconShield, IconMore, IconFileText } from "../components/Icons";
import { downloadCloudFragments, deleteCloudFragments } from "../storage/cloudStorage";
import { decryptCloudFile, getCloudFolders, getCloudFolders as addCloudFolder } from "@vaultkeepr/cloud";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { Buffer } from "buffer";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { WebView } from "react-native-webview";
import { CloudShareModal } from "./CloudShareModal";
import { FileSpreadsheet, FileType, FileArchive, File as FileIcon, Image as ImageLucide, Eye, X } from "lucide-react-native";
import { useSecureScreen } from "../hooks/useSecureScreen";

type RouteParams = {CloudFilePreview: {fileId: string;};};

function getPdfjsHtml(base64Data: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <style>
    body, html { margin: 0; padding: 0; width: 100%; height: 100%; background: #131010; display: flex; flex-direction: column; align-items: center; overflow-y: auto; }
    canvas { width: 100%; max-width: 100%; height: auto; box-shadow: 0 4px 12px rgba(0,0,0,0.5); margin-bottom: 12px; display: block; }
    #loading { color: #b5a8a8; font-family: sans-serif; font-size: 14px; text-align: center; margin-top: 50px; }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.min.js"></script>
</head>
<body>
  <div id="loading">Déchiffrement et rendu du document...</div>
  <div id="container" style="width: 100%;"></div>
  <script>
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js';
    
    function loadPdf(b64) {
      document.getElementById('loading').style.display = 'none';
      try {
        var binaryString = window.atob(b64);
        var len = binaryString.length;
        var bytes = new Uint8Array(len);
        for (var i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        pdfjsLib.getDocument({data: bytes}).promise.then(function(pdf) {
          var container = document.getElementById('container');
          var renderPage = function(pageNum) {
            pdf.getPage(pageNum).then(function(page) {
              var viewport = page.getViewport({scale: 2.0});
              var canvas = document.createElement('canvas');
              var ctx = canvas.getContext('2d');
              canvas.height = viewport.height;
              canvas.width = viewport.width;
              container.appendChild(canvas);
              
              var renderContext = {
                canvasContext: ctx,
                viewport: viewport
              };
              page.render(renderContext).promise.then(function() {
                if (pageNum < pdf.numPages) {
                  renderPage(pageNum + 1);
                }
              });
            });
          };
          renderPage(1);
        }).catch(function(error) {
          document.getElementById('loading').style.display = 'block';
          document.getElementById('loading').innerText = "Erreur de rendu PDF: " + error.message;
        });
      } catch(e) {
        document.getElementById('loading').style.display = 'block';
        document.getElementById('loading').innerText = "Erreur: " + e.message;
      }
    }

    setTimeout(function() {
      loadPdf("${base64Data}");
    }, 100);
  </script>
</body>
</html>
  `;
}

function getFileIconForMime(mimeType?: string): {Icon: any;color: string;} {
  if (!mimeType) return { Icon: FileIcon, color: "#94a3b8" };
  if (mimeType.startsWith("image/")) return { Icon: ImageLucide, color: C.textMuted };
  if (mimeType === "application/pdf") return { Icon: FileType, color: C.textMuted };
  if (mimeType.includes("word") || mimeType.includes("document")) return { Icon: IconFileText, color: "#2563eb" };
  if (mimeType.includes("sheet") || mimeType.includes("excel")) return { Icon: FileSpreadsheet, color: C.textMuted };
  if (mimeType.includes("zip") || mimeType.includes("rar") || mimeType.includes("archive")) return { Icon: FileArchive, color: C.textMuted };
  if (mimeType.startsWith("text/")) return { Icon: IconFileText, color: C.textMuted };
  return { Icon: FileIcon, color: "#94a3b8" };
}

export default function CloudFilePreviewScreen() {
  const s = useThemedStyles(() => CloudFilePreviewStyles());
  const { t } = useLocale();
  useSecureScreen();
  const { vault, setVault, getMasterPasswordForSync, persistVault } = useVault();
  const { address } = useWallet();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RouteParams, "CloudFilePreview">>();

  const fileId = route.params?.fileId;
  const file = vault?.cloudFiles?.find((f) => f.id === fileId);

  const [loading, setLoading] = useState(true);
  const [progressMsg, setProgressMsg] = useState("");
  const [localPath, setLocalPath] = useState<string | null>(null);
  const [sharingFile, setSharingFile] = useState<any | null>(null);
  const [sharingMasterKeyHex, setSharingMasterKeyHex] = useState<string>("");
  const [showViewer, setShowViewer] = useState(false);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [textContents, setTextContents] = useState<string | null>(null);

  const localPathRef = useRef<string | null>(null);


  useEffect(() => {
    if (!file) return;

    let active = true;
    const loadFile = async () => {
      try {
        setLoading(true);
        setProgressMsg(t("cloud.downloading") || "Downloading...");


        const actualPassword = await getMasterPasswordForSync();
        if (!actualPassword) throw new Error(t("cloud.unlockRequired") || "Unlock required");
        const masterKeyBytes = sha256(new TextEncoder().encode(actualPassword));


        const fragments = await downloadCloudFragments(
          file.fragments,
          (current, total) => {
            if (active) {
              setProgressMsg(t("cloud.downloadingProgress").replace("{current}", String(current)).replace("{total}", String(total)));
            }
          },
          address || undefined
        );

        if (!active) return;
        setProgressMsg(t("cloud.decrypting") || "Decrypting...");


        const decrypted = await decryptCloudFile(fragments, file.nonce, masterKeyBytes, file.wrappedKey);


        const b64 = Buffer.from(decrypted).toString("base64");
        const tempPath = FileSystem.cacheDirectory + file.fileName;
        await FileSystem.writeAsStringAsync(tempPath, b64, { encoding: "base64" });

        if (file.mimeType === "application/pdf") {
          setPdfBase64(b64);
        } else if (file.mimeType.startsWith("text/")) {
          const txt = Buffer.from(decrypted).toString("utf8");
          setTextContents(txt);
        }

        if (active) {
          setLocalPath(tempPath);
          localPathRef.current = tempPath;
          setLoading(false);
        }
      } catch (e: any) {
        if (active) {
          setLoading(false);
          Alert.alert(t("common.error"), t("common.errorOccurred"));
        }
      }
    };

    loadFile();

    return () => {
      active = false;

      if (localPathRef.current) {
        const pathToDelete = localPathRef.current;
        FileSystem.deleteAsync(pathToDelete, { idempotent: true }).catch((err) => {
          logger.warn("[CloudFilePreview] Failed to delete secure cache:", err);
        });
      }
    };
  }, [file, address, getMasterPasswordForSync, t]);

  const handleDelete = () => {
    if (!file || !vault) return;

    Alert.alert(
      t("common.delete") || "Delete",
      t("cloud.deleteConfirm") || "Delete this file permanently?",
      [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            if (address) {
              await deleteCloudFragments(file.fragments, address);
            }
            const newVault = {
              ...vault,
              cloudFiles: (vault.cloudFiles || []).filter((f) => f.id !== file.id)
            };
            setVault(newVault);
            persistVault(newVault);
            hapticSuccess();
            navigation.goBack();
          } catch (e: any) {
            Alert.alert(t("common.error"), t("common.errorOccurred"));
          }
        }
      }]

    );
  };

  const handleShareFile = async () => {
    if (!localPath) return;
    try {
      hapticLight();
      await Sharing.shareAsync(localPath);
    } catch (e: any) {
      logger.warn("Share error", e);
    }
  };

  const handleShareLink = async () => {
    if (!file) return;
    const pwd = await getMasterPasswordForSync();
    if (!pwd) {
      Alert.alert(t("common.error"), t("cloud.unlockRequired") || "Unlock required");
      return;
    }
    const keyHex = bytesToHex(sha256(new TextEncoder().encode(pwd)));
    setSharingMasterKeyHex(keyHex);
    setSharingFile(file);
  };

  const showDetails = () => {
    if (!file) return;
    const sizeMB = (file.originalSize / (1024 * 1024)).toFixed(2);
    const addedAt = new Date(file.addedAt).toLocaleString();
    Alert.alert(
      t("cloud.fileDetail") || "Details",
      `${t("cloud.fileName") || "Name"}: ${file.fileName}\n${t("cloud.fileSize") || "Size"}: ${sizeMB} MB\nType: ${file.mimeType}\n${t("secureDocuments.added") || "Added"}: ${addedAt}`
    );
  };

  if (!file) {
    return (
      <SafeAreaView style={s.container} edges={["top"]}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
            <IconChevronLeft size={20} color={C.accent} />
            <Text style={s.backBtnText}>{t("common.back")}</Text>
          </TouchableOpacity>
        </View>
        <View style={s.emptyState}>
          <Text style={s.emptyText}>{t("cloud.fileNotFound")}</Text>
        </View>
      </SafeAreaView>);

  }

  const isImage = file.mimeType.startsWith("image/");
  const { Icon, color } = getFileIconForMime(file.mimeType);

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <IconChevronLeft size={20} color={C.accent} />
          <Text style={s.backBtnText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle} numberOfLines={1}>
          {file.fileName}
        </Text>
        <TouchableOpacity onPress={showDetails} style={s.moreBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <IconMore size={20} color={C.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        {}
        <View style={s.previewCard}>
          {loading ?
          <View style={s.loadingWrap}>
              <ActivityIndicator size="large" color={C.accent} />
              <Text style={s.loadingText}>{progressMsg}</Text>
            </View> :
          localPath && isImage ?
          <Image
            source={{ uri: localPath }}
            style={s.previewImage}
            resizeMode="contain" /> :


          <View style={s.placeholderWrap}>
              <Icon size={76} color={color} />
              <Text style={s.placeholderName} numberOfLines={2}>
                {file.fileName}
              </Text>
              <Text style={s.placeholderMeta}>
                {(file.originalSize / (1024 * 1024)).toFixed(2)} MB • {file.mimeType}
              </Text>
              {localPath &&
            <TouchableOpacity style={s.viewBtn} onPress={() => setShowViewer(true)}>
                  <Eye size={18} color="#fff" />
                  <Text style={s.viewBtnText}>{t("cloud.viewDocument")}</Text>
                </TouchableOpacity>
            }
            </View>
          }
        </View>

        {}
        {!loading && localPath &&
        <View style={s.actionsContainer}>
            <TouchableOpacity style={s.actionBtn} onPress={handleShareFile}>
              <Text style={s.actionBtnText}>{t("cloud.shareFile")}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[s.actionBtn, s.actionBtnSecondary]} onPress={handleShareLink}>
              <Text style={[s.actionBtnText, { color: C.text }]}>{t("cloud.shareSecureLink")}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.deleteBtn} onPress={handleDelete}>
              <Text style={s.deleteBtnText}>{t("common.delete")}</Text>
            </TouchableOpacity>
          </View>
        }
      </ScrollView>

      {}
      <Modal visible={showViewer} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setShowViewer(false)}>
        <RNSafeAreaView style={s.modalContainer}>
          <View style={s.modalHeader}>
            <TouchableOpacity onPress={() => setShowViewer(false)} style={s.modalCloseBtn}>
              <X size={24} color={C.text} />
            </TouchableOpacity>
            <Text style={s.modalTitle} numberOfLines={1}>
              {file.fileName}
            </Text>
            <View style={{ width: 40 }} />
          </View>
          <View style={s.modalContent}>
            {file.mimeType.startsWith("image/") && localPath ?
            <Image
              source={{ uri: localPath }}
              style={s.modalImage}
              resizeMode="contain" /> :

            file.mimeType === "application/pdf" && localPath ?
            Platform.OS === "ios" ?
            <WebView
              source={{ uri: localPath }}
              style={s.webview}
              allowFileAccess
              originWhitelist={["*"]}
              scalesPageToFit
              allowingReadAccessToURL={FileSystem.cacheDirectory || undefined} /> :


            <WebView
              source={{ html: getPdfjsHtml(pdfBase64 || "") }}
              style={s.webview}
              allowFileAccess
              originWhitelist={["*"]}
              scalesPageToFit /> :


            file.mimeType.startsWith("text/") && textContents !== null ?
            <ScrollView style={s.textScroll} contentContainerStyle={s.textContainer}>
                <Text style={s.textBody}>{textContents}</Text>
              </ScrollView> :

            <View style={s.fallbackViewer}>
                <Text style={s.fallbackText}>Aperçu non disponible pour ce type de fichier.</Text>
                <TouchableOpacity style={s.viewBtn} onPress={handleShareFile}>
                  <Text style={s.viewBtnText}>{t("cloud.shareFile")}</Text>
                </TouchableOpacity>
              </View>
            }
          </View>
        </RNSafeAreaView>
      </Modal>

      {}
      {sharingFile &&
      <CloudShareModal
        file={sharingFile}
        masterKeyHex={sharingMasterKeyHex}
        walletAddress={address || ""}
        onClose={() => {
          setSharingFile(null);
          setSharingMasterKeyHex("");
        }} />

      }
    </SafeAreaView>);

}

const CloudFilePreviewStyles = () => StyleSheet.create({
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
    textAlign: "center"
  },
  moreBtn: {
    width: 80,
    alignItems: "flex-end",
    justifyContent: "center"
  },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { color: C.textMuted, fontSize: 16 },
  previewCard: {
    minHeight: 280,
    borderRadius: R.lg,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    justifyContent: "center",
    alignItems: "center",
    ...shadows.card
  },
  loadingWrap: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24
  },
  loadingText: {
    color: C.textMuted,
    fontSize: 14,
    fontWeight: "500",
    textAlign: "center"
  },
  previewImage: {
    width: "100%",
    height: 380,
    backgroundColor: "#000"
  },
  placeholderWrap: {
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    width: "100%"
  },
  placeholderName: {
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    textAlign: "center",
    marginTop: 16,
    marginBottom: 4,
    paddingHorizontal: 16
  },
  placeholderMeta: {
    fontSize: 13,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 24
  },
  viewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.accent,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: R.pill,
    ...shadows.card
  },
  viewBtnText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700"
  },
  actionsContainer: {
    gap: 12,
    marginTop: 8
  },
  actionBtn: {
    height: 52,
    borderRadius: R.pill,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card
  },
  actionBtnSecondary: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border
  },
  actionBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700"
  },
  deleteBtn: {
    height: 48,
    borderRadius: R.pill,
    backgroundColor: "rgba(239,68,68,0.1)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4
  },
  deleteBtnText: {
    color: "#ef4444",
    fontSize: 14,
    fontWeight: "600"
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#131010"
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface
  },
  modalCloseBtn: {
    width: 40,
    height: 40,
    alignItems: "flex-start",
    justifyContent: "center"
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    textAlign: "center"
  },
  modalContent: {
    flex: 1,
    backgroundColor: "#131010"
  },
  modalImage: {
    width: "100%",
    height: "100%"
  },
  webview: {
    flex: 1,
    backgroundColor: "#131010"
  },
  textScroll: {
    flex: 1,
    padding: 16
  },
  textContainer: {
    paddingBottom: 40
  },
  textBody: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 13,
    color: "#b5a8a8",
    lineHeight: 18
  },
  fallbackViewer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16
  },
  fallbackText: {
    fontSize: 14,
    color: C.textMuted,
    textAlign: "center"
  }
});