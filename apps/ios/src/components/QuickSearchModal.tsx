import React, {
  useState,
  useMemo,
  useCallback,
  useRef,
  useEffect } from
"react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Linking } from
"react-native";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import type { VaultEntry } from "@vaultkeepr/core";
import { getTOTPCode } from "@vaultkeepr/core";
import { getEntryTitle } from "../lib/entryLabel";
import { copyWithAutoClear } from "../lib/secureClipboard";
import {
  IconCheck,
  IconSearch,
  IconKey,
  IconLock,
  IconLink,
  IconAt,
  IconStar } from
"../components/Icons";
import { SiteAvatar } from "./SiteAvatar";
import { C, R, useThemedStyles } from "../theme";
import { hapticLight, hapticSuccess } from "../lib/haptics";

function extractDomain(url: string): string {
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

type FaviconState = "loading" | "ok" | "fallbackDDG" | "error";
function SiteFaviconQS({ url, title }: {url: string;title: string;}) {
  return <SiteAvatar url={url} title={title} size={32} />;
}

interface QuickSearchProps {
  visible: boolean;
  onClose: () => void;
}

export function QuickSearchModal({ visible, onClose }: QuickSearchProps) {
  const s = useThemedStyles(() => QuickSearchStyles());
  const { vault, setSelectedEntry, setSelectedEntryId, setViewState } =
  useVault();
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);

  const entries = vault?.entries ?? [];

  useEffect(() => {
    if (visible) {
      setQuery("");
      setCopiedId(null);
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [visible]);

  const results = useMemo(() => {
    if (!query.trim()) {
      return [...entries].
      sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0)).
      slice(0, 10);
    }
    const q = query.toLowerCase();
    return entries.
    filter(
      (e) =>
      getEntryTitle(e).toLowerCase().includes(q) ||
      (e.username ?? "").toLowerCase().includes(q) ||
      (e.url ?? "").toLowerCase().includes(q) ||
      (e.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
    ).
    slice(0, 20);
  }, [entries, query]);

  const handleSelect = useCallback(
    (entry: VaultEntry) => {
      hapticLight();
      setSelectedEntry(entry);
      setSelectedEntryId(entry.id);
      setViewState("detail");
      onClose();
    },
    [setSelectedEntry, setSelectedEntryId, setViewState, onClose]
  );

  const quickCopy = useCallback(async (value: string, id: string) => {
    if (!value) return;
    hapticSuccess();
    await copyWithAutoClear(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }, []);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      
      <View style={s.container}>
        {}
        <View style={s.header}>
          <Text style={s.headerTitle}>{t("listScreen.quickSearchTitle")}</Text>
        </View>

        {}
        <View style={s.searchBar}>
          <View style={s.searchIconWrap}>
            <IconSearch size={18} color={C.textMuted} />
          </View>
          <TextInput
            ref={inputRef}
            style={s.searchInput}
            placeholder={t("listScreen.searchPlaceholder")}
            placeholderTextColor={C.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing" />
          
          <TouchableOpacity
            style={s.cancelBtn}
            onPress={onClose}
            activeOpacity={0.7}>
            
            <Text style={s.cancelText}>{t("common.cancel")}</Text>
          </TouchableOpacity>
        </View>

        {}
        {!query.trim() && <Text style={s.hint}>{t("listScreen.recent")}</Text>}

        {}
        <FlatList
          style={s.list}
          data={results}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const title = getEntryTitle(item);
            const sub =
            item.username || (item.url ? extractDomain(item.url) : null);
            const folder = item.folder ?? "identifiants";


            const actions: {
              key: string;
              icon: React.ReactNode;
              onPress: () => void;
            }[] = [];

            if (item.password && folder !== "notes") {
              actions.push({
                key: "pwd",
                icon:
                copiedId === `${item.id}-pwd` ?
                <IconCheck size={14} color={C.accent} /> :

                <IconKey size={14} color={C.text} />,

                onPress: () => quickCopy(item.password!, `${item.id}-pwd`)
              });
            }
            if (item.username) {
              actions.push({
                key: "user",
                icon:
                copiedId === `${item.id}-user` ?
                <IconCheck size={14} color={C.accent} /> :

                <IconAt size={14} color={C.text} />,

                onPress: () => quickCopy(item.username!, `${item.id}-user`)
              });
            }
            if (item.url) {
              actions.push({
                key: "url",
                icon: <IconLink size={14} color={C.text} />,
                onPress: () => {
                  const url = item.url!.startsWith("http") ?
                  item.url! :
                  `https://${item.url}`;
                  Linking.openURL(url).catch(() => {});
                  onClose();
                }
              });
            }
            if (item.totpSecret) {
              actions.push({
                key: "totp",
                icon:
                copiedId === `${item.id}-totp` ?
                <IconCheck size={14} color={C.accent} /> :

                <IconLock size={14} color={C.accent} />,

                onPress: () => {
                  const code = getTOTPCode(
                    item.totpSecret!,
                    item.totpAlgorithm as any
                  );
                  quickCopy(code, `${item.id}-totp`);
                }
              });
            }

            return (
              <TouchableOpacity
                style={s.resultRow}
                onPress={() => handleSelect(item)}
                activeOpacity={0.7}>
                
                {}
                <View style={s.resultIcon}>
                  {item.url ?
                  <SiteFaviconQS url={item.url} title={title} /> :

                  <View style={s.initialIcon}>
                      <Text style={s.initialLetter}>
                        {(title[0] ?? "?").toUpperCase()}
                      </Text>
                    </View>
                  }
                </View>

                {}
                <View style={s.resultText}>
                  <Text style={s.resultTitle} numberOfLines={1}>
                    {title}
                  </Text>
                  {sub &&
                  <Text style={s.resultSub} numberOfLines={1}>
                      {sub}
                    </Text>
                  }
                </View>

                {}
                <View style={s.actionsRow}>
                  {actions.map((action) =>
                  <TouchableOpacity
                    key={action.key}
                    style={[
                    s.actionBtn,
                    copiedId === `${item.id}-${action.key}` &&
                    s.actionBtnCopied]
                    }
                    onPress={action.onPress}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
                    
                      <View>{action.icon}</View>
                    </TouchableOpacity>
                  )}
                </View>

                {item.favorite && <IconStar size={12} color="#f59e0b" />}
              </TouchableOpacity>);

          }}
          ListEmptyComponent={
          <View style={s.emptyState}>
              <Text style={s.emptyText}>
                {query ?
              t("listScreen.noResults") :
              t("listScreen.noRecentEntries")}
              </Text>
            </View>
          } />
        
      </View>
    </Modal>);

}

const QuickSearchStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 4
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8
  },
  searchIconWrap: {
    position: "absolute",
    left: 24,
    zIndex: 1
  },
  searchInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    paddingLeft: 38,
    paddingRight: 12,
    fontSize: 16,
    color: C.text
  },
  cancelBtn: {
    paddingHorizontal: 4,
    paddingVertical: 8
  },
  cancelText: {
    fontSize: 15,
    color: C.accent,
    fontWeight: "500"
  },
  hint: {
    fontSize: 11,
    color: C.textMuted,
    fontWeight: "600",
    paddingHorizontal: 16,
    paddingBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.6
  },
  list: { flex: 1 },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.04)"
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    flexShrink: 0
  },
  initialIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center"
  },
  initialLetter: { fontSize: 15, fontWeight: "600", color: C.textMuted },
  resultText: { flex: 1, minWidth: 0 },
  resultTitle: { fontSize: 14, fontWeight: "600", color: C.text },
  resultSub: { fontSize: 11, color: C.textMuted, marginTop: 1 },
  actionsRow: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    flexShrink: 0
  },
  actionBtn: {
    width: 30,
    height: 30,
    borderRadius: R.sm,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center"
  },
  actionBtnCopied: {
    borderColor: C.accent,
    backgroundColor: C.accentSoft
  },
  actionBtnText: { fontSize: 13 },
  emptyState: { paddingVertical: 40, alignItems: "center" },
  emptyText: { fontSize: 14, color: C.textMuted }
});