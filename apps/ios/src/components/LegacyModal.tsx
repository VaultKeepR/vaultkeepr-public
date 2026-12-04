import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Platform } from
"react-native";
import { useLocale } from "../context/LocaleContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import { X, CheckCircle2, AlertTriangle, Info, HelpCircle } from "lucide-react-native";

export interface LegacyModalProps {
  visible: boolean;
  type: "success" | "error" | "confirm" | "confirm_destructive" | "info";
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function LegacyModal({
  visible,
  type,
  title,
  message,
  confirmText,
  cancelText,
  loading = false,
  onConfirm,
  onCancel
}: LegacyModalProps) {
  const s = useThemedStyles(() => LegacyModalStyles());
  const { t } = useLocale();

  const getIcon = () => {
    switch (type) {
      case "success":
        return <CheckCircle2 size={40} color="#34d399" />;
      case "error":
        return <AlertTriangle size={40} color="#ef4444" />;
      case "confirm_destructive":
        return <AlertTriangle size={40} color="#ef4444" />;
      case "confirm":
        return <HelpCircle size={40} color={C.accent} />;
      default:
        return <Info size={40} color={C.textMuted} />;
    }
  };

  const isDialog = type === "success" || type === "error" || type === "info";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={isDialog ? onConfirm : onCancel}>
      
      <View style={s.overlay}>
        <View style={s.modal}>
          <View style={s.header}>
            <View style={s.iconWrap}>
              {getIcon()}
            </View>
            {!isDialog &&
            <TouchableOpacity style={s.closeBtn} onPress={onCancel} disabled={loading}>
                <X size={20} color={C.textMuted} />
              </TouchableOpacity>
            }
          </View>

          <View style={s.content}>
            <Text style={s.title}>{title}</Text>
            <Text style={s.body}>{message}</Text>

            <View style={s.actions}>
              {!isDialog ?
              <>
                  <TouchableOpacity
                  style={[
                  s.btnPrimary,
                  type === "confirm_destructive" && s.btnDestructive]
                  }
                  onPress={onConfirm}
                  activeOpacity={0.8}
                  disabled={loading}>
                  
                    {loading ?
                  <ActivityIndicator color="#fff" size="small" /> :

                  <Text style={s.btnPrimaryText}>
                        {confirmText || t("common.confirm")}
                      </Text>
                  }
                  </TouchableOpacity>

                  <TouchableOpacity
                  style={s.btnCancel}
                  onPress={onCancel}
                  activeOpacity={0.7}
                  disabled={loading}>
                  
                    <Text style={s.btnCancelText}>
                      {cancelText || t("common.cancel")}
                    </Text>
                  </TouchableOpacity>
                </> :

              <TouchableOpacity
                style={s.btnPrimary}
                onPress={onConfirm}
                activeOpacity={0.8}>
                
                  <Text style={s.btnPrimaryText}>
                    {confirmText || t("common.ok") || "OK"}
                  </Text>
                </TouchableOpacity>
              }
            </View>
          </View>
        </View>
      </View>
    </Modal>);

}

const LegacyModalStyles = () => StyleSheet.create({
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
    borderColor: "rgba(255,255,255,0.08)",
    ...shadows.card
  },
  header: {
    paddingTop: 32,
    paddingBottom: 16,
    alignItems: "center",
    position: "relative"
  },
  iconWrap: {
    padding: 12,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.02)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.04)"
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
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: C.textMuted,
    textAlign: "center",
    marginBottom: 24
  },
  actions: {
    width: "100%",
    gap: 10
  },
  btnPrimary: {
    height: 52,
    borderRadius: 14,
    backgroundColor: C.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.primaryBtn
  },
  btnDestructive: {
    backgroundColor: "#ef4444"
  },
  btnPrimaryText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600"
  },
  btnCancel: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.02)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)"
  },
  btnCancelText: {
    color: C.textMuted,
    fontSize: 14,
    fontWeight: "500"
  }
});