import React, { useMemo, useState, useEffect, useRef } from "react";
import { hapticLight, hapticMedium, hapticSelection } from "../lib/haptics";
import { useLocale } from "../context/LocaleContext";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Animated,
  Modal,
  Alert } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVault } from "../context/VaultContext";
import { useDemoMode, maskUsername, maskTitle, DEMO_EMAIL } from "../context/DemoContext";
import type { VaultEntry, EntryGroupId } from "@vaultkeepr/core";
import { getCardBrand, getTagColor, cleanEntryTitle } from "@vaultkeepr/core";
import { Check, ChevronDown, Clock, Star } from "lucide-react-native";
import { getEntryTitle } from "../lib/entryLabel";
import { touchRecentEntry, getRecentEntryIds, getRecentEntryTimestamps } from "../lib/recentEntries";
import { CardBrandLogo } from "../components/CardBrandLogo";
import { SiteAvatar } from "../components/SiteAvatar";
import { C, R, shadows, useThemedStyles } from "../theme";
import { APP_NAME } from "../lib/branding";
import { hapticLight as hapticLightFn } from "../lib/haptics";
import { usePremium } from "../context/PremiumContext";
import {
  IconLock,
  IconCrown,
  LogoShield,
  IconSearch,
  IconArchive,
  IconPlus,
  IconSettings,
  IconKey,
  IconZap,
  IconCloud,
  FolderIcons } from
"../components/Icons";




function extractDomain(url: string): string {
  try {
    const raw = url.startsWith("http") ? url : `https://${url}`;
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function InitialIcon({ title }: {title: string;}) {
  const s = useThemedStyles(() => ListStyles());
  const letter = (title[0] ?? "?").toUpperCase();
  return (
    <View style={s.initialIcon}>
      <Text style={s.initialLetter}>{letter}</Text>
    </View>);

}

function SiteFavicon({ url, title }: {url: string;title: string;}) {
  return <SiteAvatar url={url} title={title} size={36} />;
}



const FOLDER_ICON_ENTRIES: (EntryGroupId | "notes" | "seeds")[] = ["identites", "notes", "seeds", "api"];

const _identityCache = new Map<string, boolean>();
function isIdentityEntry(entry: VaultEntry): boolean {
  if ((entry.folder || "identifiants") === "identites") return true;
  const key = entry.id + "|" + (entry.notes?.length ?? 0);
  const cached = _identityCache.get(key);
  if (cached !== undefined) return cached;
  if (!entry.notes) {_identityCache.set(key, false);return false;}
  if (!entry.notes.trimStart().startsWith("{")) {_identityCache.set(key, false);return false;}
  try {
    const d = JSON.parse(entry.notes);
    const result = typeof d === "object" && d !== null && ("firstName" in d || "lastName" in d);
    _identityCache.set(key, result);
    return result;
  } catch {
    _identityCache.set(key, false);
    return false;
  }
}

function EntryRow({ entry, onPress, onToggleFavorite, isDemoMode }: {entry: VaultEntry;onPress: () => void;onToggleFavorite?: (id: string) => void;isDemoMode?: boolean;}) {
  const s = useThemedStyles(() => ListStyles());
  const { t } = useLocale();
  const rawTitle = getEntryTitle(entry);
  const folder = (entry.folder || "identifiants") as keyof typeof FolderIcons;
  const title = isDemoMode ? maskTitle(rawTitle, folder) : cleanEntryTitle(rawTitle, entry.url);
  const isId = isIdentityEntry(entry);
  const sub = isDemoMode ?
  isId ? DEMO_EMAIL : folder === "seeds" ? "BIP-39" : folder === "notes" ? "" : maskUsername(entry.username) :
  isId ?
  (() => {
    try {
      if (!entry.notes) return null;
      const d = JSON.parse(entry.notes);
      return d.email || null;
    } catch {
      return null;
    }
  })() :
  folder === "seeds" ? "BIP-39" :
  entry.username || (entry.url ? extractDomain(entry.url) : null);
  const isCard = (entry.folder || "identifiants") === "cartes";
  const cardBrand = isCard ? getCardBrand(entry.password || "") : null;
  const IconComponent = isId ? FolderIcons.identites : FOLDER_ICON_ENTRIES.includes(folder) ? FolderIcons[folder as "identites" | "notes" | "seeds"] : null;

  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={0.7}>
      <View style={s.rowIcon}>
        {isCard && cardBrand ?
        <CardBrandLogo brand={cardBrand} size={32} /> :
        IconComponent ?
        <IconComponent size={20} color={C.textMuted} /> :
        entry.url && !isId ?
        <SiteFavicon url={entry.url} title={title} /> :

        <InitialIcon title={title} />
        }
      </View>
      <View style={s.rowText}>
        <Text style={s.rowTitle} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={s.rowSub} numberOfLines={1}>{sub}</Text> : null}
        {entry.tags && entry.tags.length > 0 &&
        <View style={s.tagsRow}>
            {entry.tags.slice(0, 3).map((tag) => {
            const color = getTagColor(tag);
            return (
              <View key={tag} style={[s.tagBadge, { backgroundColor: `${color}15`, borderColor: `${color}30` }]}>
                  <Text style={[s.tagBadgeText, { color }]}>{tag}</Text>
                </View>);

          })}
          </View>
        }
      </View>
      {onToggleFavorite &&
      <TouchableOpacity
        onPress={() => {
          hapticLightFn();
          onToggleFavorite(entry.id);
        }}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.6}
        style={{ padding: 6 }}>
        
          <Star size={16} color={entry.favorite ? "#f59e0b" : C.textMuted} fill={entry.favorite ? "#f59e0b" : "none"} />
        </TouchableOpacity>
      }
      {entry.totpSecret ?
      <View style={s.totpBadge} accessibilityRole="image" accessibilityLabel={t("listScreen.totpBadge")}>
        <Clock size={14} color={C.textMuted} />
      </View>
      : null}
      <Text style={s.chevron}>›</Text>
    </TouchableOpacity>);

}

const EntryRowMemo = React.memo(EntryRow, (prev, next) => {
  return (
    prev.entry.id === next.entry.id &&
    prev.entry.favorite === next.entry.favorite &&
    prev.entry.url === next.entry.url &&
    prev.entry.username === next.entry.username &&
    prev.entry.notes === next.entry.notes &&
    prev.entry.totpSecret === next.entry.totpSecret &&
    prev.isDemoMode === next.isDemoMode &&
    prev.entry.tags?.join() === next.entry.tags?.join());

});



function TabBarItem({
  icon: Icon, label, active, onPress
}: {icon: React.ComponentType<{size?: number;color?: string;}>;label: string;active: boolean;onPress: () => void;}) {
  const s = useThemedStyles(() => ListStyles());
  return (
    <TouchableOpacity style={s.tabBarItem} onPress={onPress} activeOpacity={0.7}>
      <Icon size={20} color={active ? C.accent : C.textMuted} />
      <Text style={[s.tabBarLabel, active && s.tabBarLabelActive]}>{label}</Text>
    </TouchableOpacity>);

}



type ListScreenProps = {embedded?: boolean;fabRef?: React.RefObject<View | null>;onFabLayout?: () => void;};

function PremiumBadge({ onPress }: {onPress: () => void;}) {
  const scale = useRef(new Animated.Value(0.5)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 140, friction: 7 }),
    Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true })]
    ).start();
  }, []);

  return (
    <Animated.View style={{ transform: [{ scale }], opacity }}>
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.6}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        
        <IconCrown size={18} color={C.accent} />
      </TouchableOpacity>
    </Animated.View>);

}


export default function ListScreen({ embedded, fabRef, onFabLayout }: ListScreenProps) {
  const s = useThemedStyles(() => ListStyles());
  const { t } = useLocale();
  const { isPremium } = usePremium();
  const { isDemoMode, demoEntries } = useDemoMode();
  const GROUP_LABELS: Record<string, string> = {
    identifiants: t("listScreen.login"),
    cartes: t("listScreen.cards"),
    notes: t("listScreen.notes"),
    identites: t("listScreen.identities"),
    api: t("listScreen.apiKeys"),
    seeds: t("seed.cryptoSeedTitle")
  };
  const {
    groupIds,
    vault,
    setViewState,
    setSelectedEntry,
    setSelectedEntryId,
    lock,
    saveVault,
    addOrUpdateEntry,
    customFolders,
    setCustomFolders
  } = useVault();

  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState<EntryGroupId | null>(null);
  const [sortOrder, setSortOrder] = useState<"az" | "za" | "domain" | "lastUsed">("az");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [lastUsedMap, setLastUsedMap] = useState<Record<string, number>>({});
  const [showFavorites, setShowFavorites] = useState(false);
  const [customGroupFilter, setCustomGroupFilter] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const allEntries: VaultEntry[] = useMemo(
    () => isDemoMode ? demoEntries : vault?.entries ?? [],
    [vault, isDemoMode, demoEntries]
  );

  const [recentIds, setRecentIds] = useState<string[]>([]);
  const recents = useMemo(
    () => recentIds
      .map((id) => allEntries.find((e) => e.id === id))
      .filter((e): e is VaultEntry => Boolean(e))
      .slice(0, 3),
    [recentIds, allEntries]
  );
  useEffect(() => {
    const ids = allEntries.map((e) => e.id);
    getRecentEntryIds(ids).then(setRecentIds).catch(() => {});
    getRecentEntryTimestamps(ids).then(setLastUsedMap).catch(() => {});
  }, [allEntries]);

  const identifiantsEntries = useMemo(
    () => allEntries.filter((e) => (e.folder || "identifiants") === "identifiants" && !isIdentityEntry(e)),
    [allEntries]
  );
  const usedCustomGroups = useMemo(
    () => [...new Set(identifiantsEntries.map((e) => e.customGroup).filter(Boolean))] as string[],
    [identifiantsEntries]
  );
  const showCustomGroupFilter = activeGroup === "identifiants" && (usedCustomGroups.length > 0 || customFolders.length > 0);

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    allEntries.forEach((e) => (e.tags || []).forEach((t) => tagSet.add(t)));
    return [...tagSet].sort();
  }, [allEntries]);


  const sortedAll = useMemo(() => {
    return [...allEntries].sort((a, b) => {
      if (a.favorite && !b.favorite) return -1;
      if (!a.favorite && b.favorite) return 1;
      if (sortOrder === "lastUsed") {
        const la = lastUsedMap[a.id] ?? 0;
        const lb = lastUsedMap[b.id] ?? 0;
        if (la !== lb) return lb - la;
        return getEntryTitle(a).toLowerCase().localeCompare(getEntryTitle(b).toLowerCase());
      }
      if (sortOrder === "domain") {
        const da = extractDomain(a.url ?? "").toLowerCase();
        const db = extractDomain(b.url ?? "").toLowerCase();
        if (da !== db) return da.localeCompare(db);
        return (a.username ?? "").toLowerCase().localeCompare((b.username ?? "").toLowerCase());
      }
      const ta = getEntryTitle(a).toLowerCase();
      const tb = getEntryTitle(b).toLowerCase();
      return sortOrder === "az" ? ta.localeCompare(tb) : tb.localeCompare(ta);
    });
  }, [allEntries, sortOrder, lastUsedMap]);

  const filtered = useMemo(() => {
    let base: VaultEntry[];
    if (!activeGroup) {
      base = sortedAll;
    } else if (activeGroup === "identites") {
      base = sortedAll.filter((e) => (e.folder || "identifiants") === "identites" || isIdentityEntry(e));
    } else if (activeGroup === "identifiants") {
      base = sortedAll.filter((e) => (e.folder || "identifiants") === "identifiants" && !isIdentityEntry(e));
      if (customGroupFilter) base = base.filter((e) => (e.customGroup || "") === customGroupFilter);
    } else {
      base = sortedAll.filter((e) => (e.folder || "identifiants") === activeGroup);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      base = base.filter(
        (e) =>
        getEntryTitle(e).toLowerCase().includes(q) ||
        (e.username ?? "").toLowerCase().includes(q) ||
        (e.url ?? "").toLowerCase().includes(q) ||
        (e.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
      );
    }
    if (showFavorites) {
      base = base.filter((e) => e.favorite);
    }
    if (selectedTag) {
      base = base.filter((e) => (e.tags || []).includes(selectedTag));
    }
    return base;
  }, [sortedAll, activeGroup, customGroupFilter, query, showFavorites, selectedTag]);

  const handleGroupPress = (id: EntryGroupId | null) => {
    hapticSelection();
    setActiveGroup(id);
    if (id !== "identifiants") setCustomGroupFilter("");
  };

  const handleSelect = React.useCallback((entry: VaultEntry) => {
    hapticLight();
    touchRecentEntry(entry.id);
    setSelectedEntry(entry);
    setSelectedEntryId(entry.id);
    setViewState("detail");
  }, [setSelectedEntry, setSelectedEntryId, setViewState]);

  const handleToggleFavorite = React.useCallback((id: string) => {
    const entry = allEntries.find((e) => e.id === id);
    if (entry) {
      addOrUpdateEntry({ ...entry, favorite: !entry.favorite });
    }
  }, [allEntries, addOrUpdateEntry]);

  const keyExtractor = React.useCallback((item: VaultEntry) => item.id, []);

  const ITEM_HEIGHT = 68;
  const getItemLayout = React.useCallback((_: unknown, index: number) => ({
    length: ITEM_HEIGHT,
    offset: ITEM_HEIGHT * index,
    index
  }), []);

  const renderItem = React.useCallback(({ item }: {item: VaultEntry;}) =>
  <EntryRowMemo
    entry={item}
    onPress={() => handleSelect(item)}
    onToggleFavorite={isDemoMode ? undefined : handleToggleFavorite}
    isDemoMode={isDemoMode} />,

  [handleSelect, handleToggleFavorite, isDemoMode]);

  const content =
  <>
      {}
      <View style={s.searchWrap}>
        <View style={{ marginRight: 6 }}>
          <IconSearch />
        </View>
        <TextInput
        style={s.searchInput}
        placeholder={t("listScreen.searchPlaceholder")}
        placeholderTextColor={C.textMuted}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing" />
      
      </View>

      {}
      <View style={s.filterBar}>
        <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.tabsScroll}
        contentContainerStyle={s.tabsContent}>
        
          <TouchableOpacity
          style={[s.groupTab, activeGroup === null && s.groupTabActive]}
          onPress={() => handleGroupPress(null)}>
          
            <Text style={[s.groupTabText, activeGroup === null && s.groupTabTextActive]}>{t("listScreen.all")}</Text>
          </TouchableOpacity>
          {groupIds.map((id) =>
        <TouchableOpacity
          key={id}
          style={[s.groupTab, activeGroup === id && s.groupTabActive]}
          onPress={() => handleGroupPress(id as EntryGroupId)}>
          
              <Text style={[s.groupTabText, activeGroup === id && s.groupTabTextActive]}>
                {GROUP_LABELS[id] ?? id}
              </Text>
            </TouchableOpacity>
        )}
        </ScrollView>
        {showCustomGroupFilter &&
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.customGroupScroll}
        contentContainerStyle={s.customGroupContent}>
        
            <TouchableOpacity
          style={[s.customGroupTab, !customGroupFilter && s.customGroupTabActive]}
          onPress={() => setCustomGroupFilter("")}>
          
              <Text style={[s.customGroupText, !customGroupFilter && s.customGroupTextActive]}>
                {t("listPane.allGroups")}
              </Text>
            </TouchableOpacity>
            {usedCustomGroups.sort().map((g) =>
        <TouchableOpacity
          key={g}
          style={[s.customGroupTab, customGroupFilter === g && s.customGroupTabActive]}
          onPress={() => setCustomGroupFilter(g)}>
          
                <Text style={[s.customGroupText, customGroupFilter === g && s.customGroupTextActive]}>{g}</Text>
              </TouchableOpacity>
        )}
            {}
            <TouchableOpacity
          style={[s.customGroupTab, { borderStyle: "dashed" as const }]}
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
                setCustomGroupFilter(trimmed);
              },
              "plain-text",
              "",
              "default"
            );
          }}
          activeOpacity={0.7}>
          
              <Text style={s.customGroupText}>+</Text>
            </TouchableOpacity>
          </ScrollView>
      }
        <View style={s.filterMeta}>
          <Text style={s.filterCount}>
            {filtered.length} {filtered.length === 1 ? t("listScreen.entry") : t("listScreen.entries")}
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <TouchableOpacity
            style={[s.sortBtn, showFavorites && { backgroundColor: "rgba(245,158,11,0.15)", borderColor: "rgba(245,158,11,0.3)" }]}
            onPress={() => {hapticLightFn();setShowFavorites((v) => !v);}}
            activeOpacity={0.7}>
            
              <Star size={14} color="#f59e0b" fill={showFavorites ? "#f59e0b" : "none"} />
            </TouchableOpacity>
            <TouchableOpacity
            style={s.sortBtn}
            onPress={() => {hapticLightFn(); setSortMenuOpen(true);}}
            activeOpacity={0.7}>

              <Text style={s.sortBtnText}>{sortOrder === "az" ? t("listScreen.sortAz") : sortOrder === "za" ? t("listScreen.sortZa") : sortOrder === "domain" ? t("listScreen.sortDomain") : t("listScreen.sortLastUsed")}</Text>
              <ChevronDown size={12} color={C.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {}
      {allTags.length > 0 &&
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.tagFilterScroll}
      contentContainerStyle={s.tagFilterContent}>
      
          {allTags.map((tag) => {
        const color = getTagColor(tag);
        const isActive = selectedTag === tag;
        return (
          <TouchableOpacity
            key={tag}
            style={[
            s.tagFilterChip,
            {
              backgroundColor: isActive ? `${color}25` : `${color}10`,
              borderColor: isActive ? color : `${color}30`
            }]
            }
            onPress={() => {
              hapticSelection();
              setSelectedTag(isActive ? null : tag);
            }}
            activeOpacity={0.7}>
            
                <Text style={[s.tagFilterText, { color }]}>{tag}</Text>
              </TouchableOpacity>);

      })}
        </ScrollView>
    }

      {}
      {!activeGroup && !query.trim() && !showFavorites && !selectedTag && recents.length > 0 &&
      <View style={s.recentsWrap}>
        <Text style={s.recentsTitle}>{t("listScreen.recent")}</Text>
        {recents.map((entry) =>
        <EntryRowMemo
          key={entry.id}
          entry={entry}
          onPress={() => handleSelect(entry)}
          onToggleFavorite={isDemoMode ? undefined : handleToggleFavorite}
          isDemoMode={isDemoMode} />
        )}
      </View>
      }
      <FlatList
      style={s.list}
      contentContainerStyle={s.listContent}
      data={filtered}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      initialNumToRender={12}
      maxToRenderPerBatch={8}
      windowSize={3}
      removeClippedSubviews
      updateCellsBatchingPeriod={50}
      ListEmptyComponent={
      <View style={s.empty}>
            <IconArchive size={36} color={C.textMuted} />
            <Text style={s.emptyText}>
              {query ? t("listScreen.noResult") : t("listScreen.emptyHint")}
            </Text>
          </View>
      } />
    

      {}
      <TouchableOpacity
      ref={fabRef}
      onLayout={onFabLayout}
      style={s.fab}
      accessibilityLabel={t("addEntryScreen.newEntry")}
      onPress={() => {hapticMedium();setSelectedEntry(null);setSelectedEntryId(null);setViewState("add");}}
      activeOpacity={0.85}>
      
        <IconPlus />
      </TouchableOpacity>
      <Modal transparent visible={sortMenuOpen} animationType="fade" onRequestClose={() => setSortMenuOpen(false)}>
        <TouchableOpacity style={s.sortMenuOverlay} activeOpacity={1} onPress={() => setSortMenuOpen(false)}>
          <View style={s.sortMenuCard}>
            {([
              ["az", t("listScreen.sortAz")],
              ["za", t("listScreen.sortZa")],
              ["domain", t("listScreen.sortDomain")],
              ["lastUsed", t("listScreen.sortLastUsed")]
            ] as Array<["az" | "za" | "domain" | "lastUsed", string]>).map(([value, label]) =>
              <TouchableOpacity
              key={value}
              style={s.sortMenuItem}
              onPress={() => {hapticSelection(); setSortOrder(value); setSortMenuOpen(false);}}>
                <Text style={[s.sortMenuLabel, sortOrder === value && s.sortMenuLabelActive]}>{label}</Text>
                {sortOrder === value && <Check size={14} color={C.accent} />}
              </TouchableOpacity>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </>;


  if (embedded) {
    return <View style={s.container}>{content}</View>;
  }

  return (
    <SafeAreaView style={s.container} edges={["top", "left", "right"]}>
      <View style={s.header}>
        <View style={s.logo}>
          <LogoShield size={28} />
        </View>
        <Text style={s.headerTitle}>{APP_NAME}</Text>
        {isPremium &&
        <PremiumBadge onPress={() => setViewState("premium")} />
        }
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          style={s.iconBtn}
          onPress={async () => {await saveVault();lock();}}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          
          <IconLock size={15} color={C.textMuted} />
        </TouchableOpacity>
      </View>
      {content}
      <View style={s.tabBar}>
        <TabBarItem icon={IconLock} label={t("tabs.vault")} active={true} onPress={() => {}} />
        <TabBarItem icon={IconKey} label={t("tabs.totp")} active={false} onPress={() => setViewState("totp")} />
        <TabBarItem icon={IconZap} label={t("tabs.generator")} active={false} onPress={() => setViewState("generator")} />
        <TabBarItem icon={IconSettings} label={t("tabs.settings")} active={false} onPress={() => setViewState("settings")} />
      </View>
    </SafeAreaView>);

}



const ListStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  recentsWrap: { paddingHorizontal: 14, marginTop: 2, marginBottom: 6 },
  recentsTitle: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: C.textMuted,
    marginBottom: 4
  },


  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...shadows.header
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: R.sm,
    alignItems: "center",
    justifyContent: "center"
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    letterSpacing: -0.3
  },
  iconBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 10,
    marginVertical: 6,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.pill,
    paddingHorizontal: 12,
    paddingVertical: 0,
    minHeight: 36
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: C.text,
    paddingVertical: 8
  },


  filterBar: {
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface
  },
  tabsScroll: { flexGrow: 0 },
  tabsContent: {
    gap: 4,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 4,
    alignItems: "center"
  },
  groupTab: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceHover
  },
  groupTabActive: { backgroundColor: C.accent, borderColor: C.accent },
  groupTabText: { fontSize: 11, fontWeight: "500", color: C.textMuted },
  groupTabTextActive: { color: "#fff" },
  customGroupScroll: { flexGrow: 0, maxHeight: 36 },
  customGroupContent: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingBottom: 6,
    alignItems: "center"
  },
  customGroupTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surfaceHover
  },
  customGroupTabActive: { backgroundColor: C.accent, borderColor: C.accent },
  customGroupText: { fontSize: 11, fontWeight: "500", color: C.textMuted },
  customGroupTextActive: { color: "#fff" },
  filterMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 6,
    paddingBottom: 8
  },
  filterCount: { fontSize: 12, color: C.textMuted },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border
  },
  sortBtnText: { fontSize: 11, fontWeight: "600", color: C.textMuted },
  sortMenuOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  sortMenuCard: {
    position: "absolute",
    top: 185,
    right: 14,
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 4,
    minWidth: 175,
    ...shadows.header
  },
  sortMenuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12
  },
  sortMenuLabel: { fontSize: 13, color: C.text },
  sortMenuLabelActive: { color: C.accent, fontWeight: "600" },


  list: { flex: 1 },
  listContent: { paddingTop: 4, paddingBottom: 72 },


  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginHorizontal: 8,
    marginBottom: 3,
    borderRadius: R.sm,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: "rgba(54, 40, 40, 0.6)",
    gap: 10,
    ...shadows.card
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: R.sm,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0
  },
  premiumBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#fef3c7",
    borderColor: "#fcd34d",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  premiumBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#92400e",
    letterSpacing: 0.8
  },
  initialIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center"
  },
  initialLetter: {
    fontSize: 16,
    fontWeight: "600",
    color: C.textMuted
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: {
    fontSize: 14,
    fontWeight: "500",
    color: C.text,
    lineHeight: 20
  },
  rowSub: {
    fontSize: 12,
    color: C.textMuted,
    marginTop: 1
  },
  chevron: { fontSize: 18, color: C.border, flexShrink: 0 },
  totpBadge: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: R.pill,
    backgroundColor: C.surfaceHover,
    borderWidth: 1,
    borderColor: C.border,
    flexShrink: 0
  },


  empty: { alignItems: "center", justifyContent: "center", paddingVertical: 32, gap: 8 },
  emptyText: {
    color: C.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20
  },


  fab: {
    position: "absolute",
    right: 20,
    bottom: 76,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: C.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8
  },

  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.surface,
    paddingBottom: 16,
    paddingTop: 8
  },
  tabBarItem: { flex: 1, alignItems: "center", gap: 3 },
  tabBarLabel: { fontSize: 10, color: C.textMuted, fontWeight: "500" },
  tabBarLabelActive: { color: C.accent },
  tagsRow: {
    flexDirection: "row",
    gap: 4,
    marginTop: 3,
    flexWrap: "wrap"
  },
  tagBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: "rgba(212,77,77,0.12)"
  },
  tagBadgeText: {
    fontSize: 9,
    color: C.accent,
    fontWeight: "500"
  },
  tagFilterScroll: { flexGrow: 0, maxHeight: 36 },
  tagFilterContent: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  tagFilterChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: R.pill,
    borderWidth: 1
  },
  tagFilterText: {
    fontSize: 11,
    fontWeight: "600"
  }
});