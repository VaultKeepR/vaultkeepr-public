import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Switch,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform } from
"react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { copyWithAutoClear } from "../lib/secureClipboard";
import { useAlias, type AliasItem } from "../hooks/useAlias";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconCopy, IconTrash, IconSmartphone, IconPlus, IconCloud } from "../components/Icons";

const DESTINATION_KEY = "vaultKeeperAliasDestination";

interface Props {
  t: (key: string) => string;
}

export function AliasPanel({ t }: Props) {
  const s = useThemedStyles(() => AliasPanelStyles());
  const [destination, setDestination] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(DESTINATION_KEY).then((v) => {
      if (v) setDestination(v);
    });
  }, []);

  const saveDestination = useCallback((v: string) => {
    setDestination(v);
    AsyncStorage.setItem(DESTINATION_KEY, v.trim());
  }, []);

  const {
    aliases,
    mainAddress,
    mainAliasActive,
    loading,
    error,
    create,
    toggleActive,
    toggleMainAliasActive,
    remove,
    refresh,
    canUse
  } = useAlias(destination.trim() || null);

  const handleCreate = useCallback(async () => {
    if (!canUse) return;
    setCreating(true);
    try {await create();} finally {setCreating(false);}
  }, [canUse, create]);

  const handleCopy = useCallback((addr: string) => {
    void copyWithAutoClear(addr);
  }, []);

  const handleDelete = useCallback(
    (alias: AliasItem) => {
      Alert.alert(
        t("alias.deleteConfirm"),
        alias.address,
        [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("common.delete"), style: "destructive", onPress: () => remove(alias.id) }]

      );
    },
    [t, remove]
  );

  const renderItem = useCallback(
    ({ item }: {item: AliasItem;}) =>
    <View style={[s.aliasRow, !item.active && s.aliasInactive]}>
        <View style={s.aliasInfo}>
          <Text style={s.aliasAddr} numberOfLines={1}>{item.address}</Text>
          {item.siteName ? <Text style={s.aliasSite}>{item.siteName}</Text> : null}
        </View>
        <TouchableOpacity onPress={() => handleCopy(item.address)} style={s.iconBtn}>
          <IconCopy size={18} color={C.accent} />
        </TouchableOpacity>
        <Switch
        value={item.active}
        onValueChange={(v: boolean) => {
          void toggleActive(item.id, v);
        }}
        trackColor={{ false: "rgba(255,255,255,0.1)", true: C.accent }}
        thumbColor="#fff" />
      
        <TouchableOpacity onPress={() => handleDelete(item)} style={s.iconBtn}>
          <IconTrash color={C.destructive} size={18} />
        </TouchableOpacity>
      </View>,

    [handleCopy, handleDelete, toggleActive, t]
  );

  return (
    <View style={s.container}>
      <Text style={s.label}>{t("alias.destinationEmail")}</Text>
      <TextInput
        style={s.input}
        placeholder={t("alias.destinationPlaceholder")}
        placeholderTextColor={C.textMuted}
        value={destination}
        onChangeText={saveDestination}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false} />
      

      {error ? <Text style={s.error}>{error}</Text> : null}

      <View style={s.btnRow}>
        <TouchableOpacity
          style={[s.btn, (!canUse || creating) && s.btnDisabled]}
          onPress={handleCreate}
          disabled={!canUse || creating}
          activeOpacity={0.8}>
          
          {creating ?
          <ActivityIndicator size="small" color="#fff" /> :
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <IconPlus size={18} color="#fff" />
            <Text style={s.btnText}>{t("alias.create")}</Text>
          </View>
          }
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.btn, s.btnSecondary]}
          onPress={refresh}
          disabled={loading}
          activeOpacity={0.7}>
          <IconCloud size={18} color={C.textMuted} />
        </TouchableOpacity>
      </View>

      {mainAddress && mainAliasActive != null ?
      <View style={[s.mainRow, !mainAliasActive && s.aliasInactive]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.mainLabel}>{t("alias.mainAddress")}</Text>
            <Text style={s.mainAddr} numberOfLines={1}>{mainAddress}</Text>
            {!mainAliasActive ?
          <Text style={{ fontSize: 11, color: C.destructive, marginTop: 4, fontWeight: "600" }}>{t("alias.inactive")}</Text> :
          null}
          </View>
          <TouchableOpacity onPress={() => handleCopy(mainAddress)} style={s.iconBtn}>
            <IconCopy size={18} color={C.accent} />
          </TouchableOpacity>
          <Switch
          value={mainAliasActive}
          onValueChange={(v: boolean) => {
            void toggleMainAliasActive(v);
          }}
          trackColor={{ false: "rgba(255,255,255,0.1)", true: C.accent }}
          thumbColor="#fff" />
        
        </View> :
      null}

      {loading && aliases.length === 0 ?
      <ActivityIndicator color={C.accent} style={{ marginTop: 24 }} /> :
      aliases.length === 0 ?
      <View style={{ marginTop: 24, alignItems: "center", gap: 12 }}>
        <Text style={s.empty}>{t("alias.empty")}</Text>
        <TouchableOpacity
          style={{
            backgroundColor: "rgba(255,255,255,0.05)",
            paddingVertical: 8,
            paddingHorizontal: 16,
            borderRadius: R.pill,
            borderWidth: 1,
            borderColor: C.border
          }}
          onPress={() => refresh()}>
          <Text style={{ color: C.text, fontSize: 13, fontWeight: "600" }}>{t("alias.unlockAliases") || "Débloquer les alias"}</Text>
        </TouchableOpacity>
      </View> :

      <FlatList
        data={aliases}
        keyExtractor={(item: AliasItem) => item.id}
        renderItem={renderItem}
        scrollEnabled={false}
        style={s.list} />

      }
    </View>);

}

const AliasPanelStyles = () => StyleSheet.create({
  container: { gap: 12 },
  label: { fontSize: 12, color: C.textMuted, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5, fontWeight: "600" },
  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 14,
    fontSize: 15,
    color: C.text
  },
  error: { fontSize: 13, color: C.destructive, marginTop: 4, fontWeight: "600" },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  btn: {
    backgroundColor: C.accent,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: R.md,
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : {})
  },
  btnDisabled: { opacity: 0.5 },
  btnSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: C.border,
    flex: 0,
    width: 52
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  mainRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.lg,
    padding: 16,
    marginTop: 8,
    gap: 12,
    ...(Platform.OS === "ios" ? shadows.card : {})
  },
  mainLabel: { fontSize: 11, color: C.textMuted, marginBottom: 4, textTransform: "uppercase", fontWeight: "700" },
  mainAddr: { fontSize: 14, color: C.text, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontWeight: "600" },
  empty: { fontSize: 14, color: C.textMuted, marginTop: 16, textAlign: "center" },
  list: { marginTop: 8 },
  aliasRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.lg,
    padding: 16,
    marginBottom: 10,
    ...(Platform.OS === "ios" ? shadows.card : {})
  },
  aliasInactive: { opacity: 0.5 },
  aliasInfo: { flex: 1, minWidth: 0 },
  aliasAddr: { fontSize: 14, color: C.text, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontWeight: "600" },
  aliasSite: { fontSize: 12, color: C.textMuted, marginTop: 4 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center"
  }
});