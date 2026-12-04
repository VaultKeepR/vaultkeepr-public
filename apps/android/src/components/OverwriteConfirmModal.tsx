import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Dimensions,
  Platform } from
"react-native";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { IconTrash, IconCloud, LogoShield } from "./Icons";
import { CloudUpload, Trash2, X } from "lucide-react-native";

interface OverwriteConfirmModalProps {
  visible: boolean;
  onCancel: () => void;
  onOverwrite: () => void;
  onExport: () => void;
}

export function OverwriteConfirmModal({
  visible,
  onCancel,
  onOverwrite,
  onExport
}: OverwriteConfirmModalProps) {
  const s = useThemedStyles(() => OverwriteConfirmStyles());
  const { t } = useLocale();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}>
      
      <View style={s.overlay}>
        <View style={s.modal}>
          <View style={s.header}>
            <View style={s.iconWrap}>
              <LogoShield size={48} />
            </View>
            <TouchableOpacity style={s.closeBtn} onPress={onCancel}>
              <X size={20} color={C.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={s.content}>
            <Text style={s.title}>{t("locked.overwriteWarningTitle")}</Text>
            <Text style={s.body}>{t("locked.overwriteWarningBody")}</Text>

            <View style={s.actions}>
              <TouchableOpacity
                style={s.btnExport}
                onPress={onExport}
                activeOpacity={0.8}>
                
                <CloudUpload size={20} color="#fff" style={{ marginRight: 10 }} />
                <Text style={s.btnExportText}>{t("locked.exportAndOverwrite")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.btnOverwrite}
                onPress={onOverwrite}
                activeOpacity={0.8}>
                
                <Trash2 size={20} color={C.destructive} style={{ marginRight: 10 }} />
                <Text style={s.btnOverwriteText}>{t("locked.overwriteOnly")}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={s.btnCancel}
                onPress={onCancel}
                activeOpacity={0.7}>
                
                <Text style={s.btnCancelText}>{t("locked.cancel")}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>);

}

const { width } = Dimensions.get("window");

const OverwriteConfirmStyles = () => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24
  },
  modal: {
    width: "100%",
    maxWidth: 400,
    backgroundColor: C.surface,
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)"
  },
  header: {
    paddingTop: 32,
    paddingBottom: 20,
    alignItems: "center",
    position: "relative"
  },
  iconWrap: {
    padding: 4,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.03)"
  },
  closeBtn: {
    position: "absolute",
    top: 20,
    right: 20,
    padding: 8
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    alignItems: "center"
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    textAlign: "center",
    marginBottom: 12
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 32
  },
  actions: {
    width: "100%",
    gap: 12
  },
  btnExport: {
    height: 58,
    borderRadius: 16,
    backgroundColor: C.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.primaryBtn
  },
  btnExportText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600"
  },
  btnOverwrite: {
    height: 58,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center"
  },
  btnOverwriteText: {
    color: C.destructive,
    fontSize: 16,
    fontWeight: "600"
  },
  btnCancel: {
    height: 48,
    alignItems: "center",
    justifyContent: "center"
  },
  btnCancelText: {
    color: C.textMuted,
    fontSize: 15,
    fontWeight: "500"
  }
});