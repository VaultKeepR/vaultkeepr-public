import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, type ViewStyle } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { C, R, Glass, useThemedStyles } from "../../theme";

type Variant = "recommended" | "ghost";

interface MethodCardProps {
  variant: Variant;
  icon: React.ReactNode;
  title: string;
  description?: string;
  badge?: string;

  onPress?: () => void;

  collapsible?: boolean;

  initialExpanded?: boolean;
  disabled?: boolean;
  children?: React.ReactNode;
  style?: ViewStyle;
}

export function MethodCard({
  variant,
  icon,
  title,
  description,
  badge,
  onPress,
  collapsible,
  initialExpanded = false,
  disabled,
  children,
  style
}: MethodCardProps) {
  const s = useThemedStyles(() => MethodCardStyles());
  const [expanded, setExpanded] = useState(initialExpanded);
  const isRecommended = variant === "recommended";

  const cardStyle = [
  s.card,
  isRecommended ? s.cardRecommended : s.cardGhost,
  disabled && s.disabled,
  style];



  const iconStyle = [
  s.iconBox,
  isRecommended ? s.iconGreen : s.iconMuted];



  if (isRecommended && onPress) {
    return (
      <TouchableOpacity
        style={cardStyle}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}>
        
        <View style={s.topRow}>
          <View style={iconStyle}>{icon}</View>
          <View style={s.textCol}>
            <Text style={s.title}>{title}</Text>
            {description ? <Text style={s.desc}>{description}</Text> : null}
          </View>
          {badge ?
          <View style={s.badgeInline}>
              <Text style={s.badgeInlineText}>{badge}</Text>
            </View> :
          null}
        </View>
        {children}
      </TouchableOpacity>);

  }


  if (collapsible) {
    return (
      <View style={cardStyle}>
        <TouchableOpacity
          style={s.toggleHeader}
          onPress={() => setExpanded((v) => !v)}
          activeOpacity={0.8}>
          
          <View style={iconStyle}>{icon}</View>
          <View style={s.textCol}>
            <Text style={s.title}>{title}</Text>
            {description ? <Text style={s.desc}>{description}</Text> : null}
          </View>
          {expanded ?
          <ChevronUp size={16} color={C.textMuted} strokeWidth={2} /> :

          <ChevronDown size={16} color={C.textMuted} strokeWidth={2} />
          }
        </TouchableOpacity>
        {expanded && <View style={s.collapsedBody}>{children}</View>}
      </View>);

  }


  if (onPress) {
    return (
      <TouchableOpacity
        style={cardStyle}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}>
        
        <View style={s.topRow}>
          <View style={iconStyle}>{icon}</View>
          <View style={s.textCol}>
            <Text style={s.title}>{title}</Text>
            {description ? <Text style={s.desc}>{description}</Text> : null}
          </View>
        </View>
        {children}
      </TouchableOpacity>);

  }


  return (
    <View style={cardStyle}>
      <View style={s.topRow}>
        <View style={iconStyle}>{icon}</View>
        <View style={s.textCol}>
          <Text style={s.title}>{title}</Text>
          {description ? <Text style={s.desc}>{description}</Text> : null}
        </View>
      </View>
      {children}
    </View>);

}

const MethodCardStyles = () => StyleSheet.create({
  card: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden"
  },
  cardRecommended: {
    backgroundColor: Glass.bgCardRecommended,
    borderColor: Glass.borderRecommended
  },
  cardGhost: {
    backgroundColor: Glass.bgCardGhost,
    borderColor: Glass.borderGhost
  },
  disabled: {
    opacity: 0.6
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14
  },
  toggleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1
  },
  iconGreen: {
    backgroundColor: Glass.greenBg,
    borderColor: Glass.greenBorder
  },
  iconMuted: {
    backgroundColor: "rgba(255,255,255,0.05)",
    borderColor: "rgba(255,255,255,0.08)"
  },

  textCol: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text
  },
  desc: {
    fontSize: 11,
    color: C.textMuted,
    marginTop: 2,
    lineHeight: 16
  },

  badgeInline: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: C.accentSoft,
    borderWidth: 1,
    borderColor: "rgba(227,106,100,0.3)"
  },
  badgeInlineText: {
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: Glass.green
  },

  collapsedBody: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 10,
    gap: 8
  }
});