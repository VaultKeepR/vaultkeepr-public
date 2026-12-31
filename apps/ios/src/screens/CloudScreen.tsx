import { logger } from "@vaultkeepr/logger";
import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, Alert, Platform, Image } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { C, useThemedStyles } from "../theme";
import { IconCloud, IconFolderOpen, IconFileText, IconMore, IconPlus, IconLayoutGrid, IconList, IconSort, IconChevronLeft } from "../components/Icons";
import { FileSpreadsheet, FileType, FileArchive, File as FileIcon, Image as ImageLucide } from "lucide-react-native";
import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { usePremium } from "../context/PremiumContext";
import { uploadCloudFragments } from "../storage/cloudStorage";
import { encryptCloudFile, shouldHaveThumbnail, autoDetectFolder, getCloudFolders, addCloudFolder, migrateCloudFileFolders } from "@vaultkeepr/cloud";
import { getCloudQuotaForTier } from "@vaultkeepr/premium";
import type { CloudFile } from "@vaultkeepr/core";
import { createCloudSharePayload } from "@vaultkeepr/cloud";
import { Share as RNShare, ActionSheetIOS } from "react-native";
import { CloudShareModal } from "./CloudShareModal";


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

export default function CloudScreen({ embedded }: {embedded?: boolean;} = {}) {
  const s = useThemedStyles(() => CloudStyles());
  const navigation = useNavigation();
  const { t } = useLocale();
  const { vault, setVault, getMasterPasswordForSync, persistVault } = useVault();
  const { address } = useWallet();
  const { isPremium, tier } = usePremium();
  const [uploading, setUploading] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const [sharingFile, setSharingFile] = useState<CloudFile | null>(null);
  const [sharingMasterKeyHex, setSharingMasterKeyHex] = useState<string>("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [sortMode, setSortMode] = useState<"date" | "name" | "size">("date");
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);

  const cloudFiles = vault?.cloudFiles || [];
  const folders = getCloudFolders(vault!);


  const filesInView = currentFolder ?
  cloudFiles.filter((f) => f.folder === currentFolder) :
  cloudFiles;

  const sortedFiles = [...filesInView].sort((a, b) => {
    if (sortMode === "name") return a.fileName.localeCompare(b.fileName);
    if (sortMode === "size") return b.originalSize - a.originalSize;
    return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
  });

  const folderFileCounts = folders.reduce((acc, folder) => {
    acc[folder] = cloudFiles.filter((f) => f.folder === folder).length;
    return acc;
  }, {} as Record<string, number>);


  useEffect(() => {
    if (!vault?.cloudFiles?.length) return;
    const hasOrphan = vault.cloudFiles.some((f) => !f.folder);
    if (!hasOrphan) return;
    const migrated = migrateCloudFileFolders(vault);
    if (migrated !== vault) {
      setVault(migrated);
      persistVault(migrated);
    }
  }, []);

  const handleUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true
      });

      if (result.canceled || !result.assets?.[0]) return;

      const file = result.assets[0];
      const fileSize = file.size || 0;


      if (fileSize > 25 * 1024 * 1024) {
        Alert.alert(t("cloud.errorTooLarge") || "File is too large (25 MB max)");
        return;
      }

      setUploading(true);
      setProgressMsg(t("secureDocuments.encrypting") || "Encrypting...");


      const base64Str = await FileSystem.readAsStringAsync(file.uri, { encoding: "base64" });
      const fileBytes = new Uint8Array(Buffer.from(base64Str, "base64"));
      const mimeType = file.mimeType || "application/octet-stream";


      let thumbnail: string | undefined;
      if (shouldHaveThumbnail(mimeType)) {
        try {
          const manipResult = await ImageManipulator.manipulateAsync(
            file.uri,
            [{ resize: { width: 64 } }],
            { compress: 0.1, format: ImageManipulator.SaveFormat.JPEG }
          );
          const thumbBase64 = await FileSystem.readAsStringAsync(manipResult.uri, { encoding: "base64" });
          thumbnail = `data:image/jpeg;base64,${thumbBase64}`;
        } catch (e) {
          logger.warn("Erreur miniature:", e);
        }
      }


      const actualPassword = await getMasterPasswordForSync();
      if (!actualPassword) throw new Error(t("cloud.unlockRequired") || "Please unlock your vault.");
      const masterKeyBytes = sha256(new TextEncoder().encode(actualPassword));


      const { fragments, nonce, contentHash, fragmentCount, wrappedKey } = await encryptCloudFile(fileBytes, masterKeyBytes);


      let fragmentCids: string[] = [];
      if (address) {
        fragmentCids = await uploadCloudFragments(fragments, address, (current, total) => {
          setProgressMsg(t("cloud.uploadingProgress").replace("{current}", String(current)).replace("{total}", String(total)) || `Upload ${current}/${total}`);
        });
      } else {

        fragmentCids = fragments.map((_, i) => `local-cloud-${Date.now()}-${i}`);
      }


      const detectedFolder = autoDetectFolder(mimeType);
      const newFile: CloudFile = {
        id: crypto.randomUUID(),
        fileName: file.name,
        category: mimeType.startsWith("image/") ? "photo" : "document",
        mimeType,
        originalSize: fileSize,
        fragments: fragmentCids,
        fragmentCount,
        nonce,
        wrappedKey,
        thumbnail,
        contentHash,
        folder: currentFolder || detectedFolder,
        addedAt: new Date().toISOString()
      };

      const newVault = {
        ...vault!,
        cloudFiles: [newFile, ...cloudFiles]
      };

      setVault(newVault);
      persistVault(newVault);

    } catch (e) {
      logger.error(e);
      Alert.alert(t("common.error"), e instanceof Error ? e.message : t("cloud.uploadError") || "Upload error");
    } finally {
      setUploading(false);
      setProgressMsg("");
    }
  };

  const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://app.vaultkeepr.xyz";
  const SHARE_BASE = "https://secret.vaultkeepr.xyz";

  const handleFileAction = (file: CloudFile) => {
    const showDetails = () => {
      const sizeMB = (file.originalSize / (1024 * 1024)).toFixed(2);
      const addedAt = new Date(file.addedAt).toLocaleString();
      Alert.alert(
        t("cloud.fileDetail") || "Details",
        `${t("cloud.fileName") || "Name"}: ${file.fileName}\n${t("cloud.fileSize") || "Size"}: ${sizeMB} MB\nType: ${file.mimeType}\n${t("secureDocuments.added") || "Added"}: ${addedAt}`
      );
    };

    const confirmDelete = () => {
      Alert.alert(
        t("common.delete") || "Delete",
        t("cloud.deleteConfirm") || "Delete this file permanently?",
        [
        { text: t("common.cancel") || "Cancel", style: "cancel" },
        {
          text: t("common.delete") || "Delete",
          style: "destructive",
          onPress: () => {
            const newVault = {
              ...vault!,
              cloudFiles: cloudFiles.filter((f) => f.id !== file.id)
            };
            setVault(newVault);
            persistVault(newVault);
          }
        }]

      );
    };

    const startShare = async (f: CloudFile) => {
      const pwd = await getMasterPasswordForSync();
      if (!pwd) {
        Alert.alert(t("common.error"), t("cloud.unlockRequired") || "Please unlock your vault.");
        return;
      }
      const keyHex = bytesToHex(sha256(new TextEncoder().encode(pwd)));
      setSharingMasterKeyHex(keyHex);
      setSharingFile(f);
    };

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [t("common.cancel") || "Cancel", t("cloud.fileDetail") || "Details", t("cloud.share") || "Share", t("common.delete") || "Delete"],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 3
        },
        (buttonIndex) => {
          if (buttonIndex === 1) showDetails();else
          if (buttonIndex === 2) startShare(file);else
          if (buttonIndex === 3) confirmDelete();
        }
      );
    } else {
      Alert.alert(
        file.fileName,
        "",
        [
        { text: t("cloud.fileDetail") || "Details", onPress: showDetails },
        { text: t("cloud.share") || "Share", onPress: () => startShare(file) },
        { text: t("common.delete") || "Delete", onPress: confirmDelete, style: "destructive" }],

        { cancelable: true }
      );
    }
  };

  const handleCreateFolder = () => {
    Alert.prompt(
      t("cloud.createFolder") || "New folder",
      t("cloud.createFolderHint") || "Enter folder name",
      [
      { text: t("common.cancel") || "Cancel", style: "cancel" },
      {
        text: t("common.create") || "Create",
        onPress: (name?: string) => {
          if (!name?.trim()) return;
          const newVault = addCloudFolder(vault!, name.trim());
          setVault(newVault);
          persistVault(newVault);
        }
      }],

      "plain-text"
    );
  };

  const handleSortOptions = () => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [t("common.cancel") || "Cancel", t("cloud.sortByDate") || "By Date", t("cloud.sortByName") || "By Name", t("cloud.sortBySize") || "By Size"],
          cancelButtonIndex: 0
        },
        (buttonIndex) => {
          if (buttonIndex === 1) setSortMode("date");else
          if (buttonIndex === 2) setSortMode("name");else
          if (buttonIndex === 3) setSortMode("size");
        }
      );
    } else {
      Alert.alert(
        t("cloud.sortBy") || "Sort by",
        "",
        [
        { text: t("cloud.sortByDate") || "By Date", onPress: () => setSortMode("date") },
        { text: t("cloud.sortByName") || "By Name", onPress: () => setSortMode("name") },
        { text: t("cloud.sortBySize") || "By Size", onPress: () => setSortMode("size") },
        { text: t("common.cancel") || "Cancel", style: "cancel" }],

        { cancelable: true }
      );
    }
  };

  const renderFile = ({ item }: {item: CloudFile;}) => {
    if (viewMode === "grid") {
      return (
        <TouchableOpacity
          style={s.fileCardGrid}
          activeOpacity={0.7}
          onPress={() => (navigation as any).navigate("CloudFilePreview", { fileId: item.id })}>
          
          <View style={s.fileIconWrapGrid}>
            {item.thumbnail ?
            <Image source={{ uri: item.thumbnail }} style={s.thumbnailGrid} /> :

            (() => {const { Icon, color } = getFileIconForMime(item.mimeType);return <Icon size={32} color={color} />;})()
            }
          </View>
          <View style={s.fileInfoGrid}>
            <Text style={s.fileNameGrid} numberOfLines={2}>{item.fileName}</Text>
            <Text style={s.fileMetaGrid} numberOfLines={1}>
              {(item.originalSize / (1024 * 1024)).toFixed(2)} MB
            </Text>
          </View>
        </TouchableOpacity>);

    }

    return (
      <TouchableOpacity
        style={s.fileCard}
        activeOpacity={0.7}
        onPress={() => (navigation as any).navigate("CloudFilePreview", { fileId: item.id })}>
        
        <View style={s.fileIconWrap}>
          {item.thumbnail ?
          <Image source={{ uri: item.thumbnail }} style={s.thumbnailList} /> :

          (() => {const { Icon, color } = getFileIconForMime(item.mimeType);return <Icon size={24} color={color} />;})()
          }
        </View>
        <View style={s.fileInfo}>
          <Text style={s.fileName} numberOfLines={1}>{item.fileName}</Text>
          <Text style={s.fileMeta}>
            {(item.originalSize / (1024 * 1024)).toFixed(2)} MB • {item.category}
          </Text>
        </View>
        <View style={s.moreBtn}>
          <IconMore size={20} color={C.textMuted} />
        </View>
      </TouchableOpacity>);

  };

  const totalSize = cloudFiles.reduce((acc, f) => acc + f.originalSize, 0);
  const maxQuota = getCloudQuotaForTier(tier);
  const quotaPercent = Math.min(100, totalSize / maxQuota * 100);
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const Container = embedded ? View : SafeAreaView;
  const containerProps = embedded ? { style: s.container } : { style: s.container, edges: ["top", "bottom"] as const };

  return (
    <Container {...containerProps}>
      {}
        <View style={s.header}>
          {(!embedded || currentFolder) ?
          <TouchableOpacity
          onPress={() => currentFolder ? setCurrentFolder(null) : navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <View style={s.backRow}>
              <IconChevronLeft size={22} color={C.accent} />
              <Text style={s.backText}>{t("common.back") || "Back"}</Text>
            </View>
          </TouchableOpacity> :

          <View style={{ width: 40 }} />
          }
        {!embedded || currentFolder ?
        <View style={s.headerTitleRow}>
          <IconCloud size={20} color={C.accent} />
          <Text style={s.headerTitle}>{currentFolder || t("cloud.title") || "Secure Cloud"}</Text>
        </View> :

        <View style={{ flex: 1 }} />
        }
        <View style={{ flexDirection: "row", gap: 8 }}>
          {currentFolder &&
          <>
              <TouchableOpacity onPress={handleSortOptions} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <IconSort size={22} color={C.textMuted} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setViewMode((v) => v === "list" ? "grid" : "list")} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                {viewMode === "list" ? <IconLayoutGrid size={22} color={C.textMuted} /> : <IconList size={22} color={C.textMuted} />}
              </TouchableOpacity>
            </>
          }
          <TouchableOpacity onPress={handleCreateFolder} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <IconPlus size={20} color={C.accent} />
          </TouchableOpacity>
        </View>
      </View>

      {}
      {!currentFolder && cloudFiles.length > 0 &&
      <View style={s.quotaBar}>
          <View style={s.quotaTrack}>
            <View style={[s.quotaFill, { width: `${quotaPercent}%` }]} />
          </View>
          <Text style={s.quotaText}>{formatSize(totalSize)} / {formatSize(maxQuota)}</Text>
        </View>
      }

      {}
      <View style={s.content}>
        {!currentFolder ? (

        <View style={{ flex: 1 }}>
            {}
            <View style={s.securityBadge}>
              <IconCloud size={12} color={C.accent} />
              <Text style={s.securityBadgeText}>XChaCha20-Poly1305 / IPFS</Text>
            </View>

            {cloudFiles.length === 0 ?
          <View style={s.emptyState}>
                <IconCloud size={64} color={C.border} />
                <Text style={s.placeholderTitle}>{t("cloud.emptyTitle") || "Votre Cloud est vide"}</Text>
                <Text style={s.placeholderSub}>
                  {t("cloud.emptySub") || "Upload encrypted files securely."}
                </Text>
              </View> :

          <FlatList
            data={folders}
            keyExtractor={(f) => f}
            contentContainerStyle={s.listContent}
            renderItem={({ item: folder }) =>
            <TouchableOpacity style={s.folderCardFull} activeOpacity={0.7} onPress={() => setCurrentFolder(folder)}>
                    <View style={s.folderIconWrap}>
                      <IconFolderOpen size={24} color={C.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.folderNameFull}>{folder}</Text>
                      <Text style={s.folderMeta}>{folderFileCounts[folder] || 0} {t("cloud.files") || "files"}</Text>
                    </View>
                    <Text style={s.folderArrow}>›</Text>
                  </TouchableOpacity>
            } />

          }
          </View>) : (


        sortedFiles.length === 0 ?
        <View style={s.emptyState}>
              <IconFolderOpen size={48} color={C.border} />
              <Text style={s.placeholderTitle}>{t("cloud.emptyTitle") || "Dossier vide"}</Text>
              <Text style={s.placeholderSub}>{t("cloud.emptySub") || "Add files to this folder."}</Text>
            </View> :

        <FlatList
          data={sortedFiles}
          key={viewMode + currentFolder}
          keyExtractor={(f) => f.id}
          numColumns={viewMode === "grid" ? 2 : 1}
          renderItem={renderFile}
          contentContainerStyle={s.listContent}
          columnWrapperStyle={viewMode === "grid" ? s.columnWrapper : undefined} />)


        }
      </View>

      {}
      <TouchableOpacity
        style={[s.fab, embedded && s.fabEmbedded]}
        onPress={handleUpload}
        activeOpacity={0.85}
        disabled={uploading}>
        
        <IconPlus size={26} color="#fff" />
      </TouchableOpacity>

      {}
      {uploading &&
      <View style={s.uploadOverlay}>
          <View style={s.uploadCard}>
            <ActivityIndicator size="large" color={C.accent} />
            <Text style={s.uploadTitle}>{t("cloud.sending") || "Envoi au Cloud"}</Text>
            <Text style={s.uploadSub}>{progressMsg}</Text>
          </View>
        </View>
      }

      {}
      {sharingFile &&
      <CloudShareModal
        file={sharingFile}
        masterKeyHex={sharingMasterKeyHex}
        walletAddress={address || ""}
        onClose={() => {setSharingFile(null);setSharingMasterKeyHex("");}} />

      }
    </Container>);

}

const CloudStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  backText: {
    fontSize: 16,
    fontWeight: "600",
    color: C.accent
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text
  },
  content: {
    flex: 1
  },
  listContent: {
    padding: 16,
    gap: 12
  },
  columnWrapper: {
    gap: 12
  },
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border
  },
  fileIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12
  },
  fileInfo: {
    flex: 1,
    justifyContent: "center",
    gap: 4
  },
  fileName: {
    fontSize: 16,
    fontWeight: "600",
    color: C.text
  },
  fileMeta: {
    fontSize: 13,
    color: C.textMuted
  },
  moreBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.bg
  },
  fileCardGrid: {
    flex: 1,
    backgroundColor: C.surface,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    minWidth: "47%"
  },
  fileIconWrapGrid: {
    width: 80,
    height: 80,
    borderRadius: 16,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    overflow: "hidden"
  },
  fileInfoGrid: {
    alignItems: "center",
    width: "100%"
  },
  fileNameGrid: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
    textAlign: "center",
    marginBottom: 4
  },
  fileMetaGrid: {
    fontSize: 12,
    color: C.textMuted,
    textAlign: "center"
  },
  thumbnailList: {
    width: "100%",
    height: "100%"
  },
  thumbnailGrid: {
    width: "100%",
    height: "100%"
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 16
  },
  placeholderTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    textAlign: "center"
  },
  placeholderSub: {
    fontSize: 15,
    color: C.textMuted,
    textAlign: "center",
    lineHeight: 22
  },
  fab: {
    position: "absolute",
    bottom: 24,
    left: "50%",
    transform: [{ translateX: -28 }],
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8
  },
  fabEmbedded: {
    right: 20,
    bottom: 76,
    left: "auto",
    transform: [],
    width: 52,
    height: 52,
    borderRadius: 26
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100
  },
  uploadCard: {
    backgroundColor: C.surface,
    padding: 32,
    borderRadius: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border
  },
  uploadTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    marginTop: 16,
    marginBottom: 8
  },
  uploadSub: {
    fontSize: 14,
    color: C.textMuted
  },


  breadcrumb: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  breadcrumbRoot: {
    fontSize: 13,
    fontWeight: "500",
    color: C.accent
  },
  breadcrumbSep: {
    fontSize: 16,
    color: C.textMuted
  },
  breadcrumbCurrent: {
    fontSize: 13,
    fontWeight: "700",
    color: C.text
  },


  foldersSection: {
    marginBottom: 16
  },
  foldersSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12
  },
  foldersSectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: C.textMuted
  },
  foldersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  folderCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    minWidth: "47%"
  },
  folderName: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: C.text
  },
  folderCount: {
    fontSize: 12,
    fontWeight: "700",
    color: C.textMuted,
    backgroundColor: C.bg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden"
  },


  folderCardFull: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 10
  },
  folderIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14
  },
  folderNameFull: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    marginBottom: 2
  },
  folderMeta: {
    fontSize: 13,
    color: C.textMuted
  },
  folderArrow: {
    fontSize: 22,
    color: C.textMuted,
    fontWeight: "300",
    marginLeft: 8
  },


  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    backgroundColor: C.surface,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    marginTop: 16,
    marginBottom: 8
  },
  securityBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: C.textMuted,
    letterSpacing: 0.5
  },


  quotaBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border
  },
  quotaTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    overflow: "hidden"
  },
  quotaFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: C.accent
  },
  quotaText: {
    fontSize: 11,
    fontWeight: "600",
    color: C.textMuted,
    minWidth: 90,
    textAlign: "right"
  }
});