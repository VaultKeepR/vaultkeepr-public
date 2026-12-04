import React from "react";
import Svg, { Rect, Path, Circle } from "react-native-svg";
import {
  Lock,
  Search,
  Archive,
  Key,
  Clock,
  CreditCard,
  FileText,
  IdCard,
  Crown,
  ChevronLeft,
  Check,
  Eye,
  EyeOff,
  Settings,
  Plus,
  Zap,
  CloudUpload,
  Copy,
  Share2,
  MoreVertical,
  Trash2,
  Shield,
  User,
  Smartphone,
  Globe,
  Info,
  Mail,
  AlertTriangle,
  FolderOpen,
  Sparkles,
  Star,
  Link,
  AtSign,
  Wallet,
  Braces,
  LayoutGrid,
  List,
  ArrowDownUp } from
"lucide-react-native";
import { C } from "../theme";


export function LogoShield(props: {size?: number;}) {
  const size = props.size ?? 36;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect width={64} height={64} rx={14} fill={C.accent} />
      <Path
        d="M32 12L16 20v12c0 10 7 18 16 22 9-4 16-12 16-22V20L32 12z"
        stroke="white"
        strokeWidth={2.5}
        strokeLinejoin="round"
        fill="none" />
      
      <Circle cx={32} cy={30} r={5} stroke="white" strokeWidth={2.5} fill="none" />
      <Path d="M32 35v8" stroke="white" strokeWidth={2.5} strokeLinecap="round" />
    </Svg>);

}

const def = { size: 24, color: C.text };

export function IconLock(props: {size?: number;color?: string;}) {
  return <Lock size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconSearch(props: {size?: number;color?: string;}) {
  return <Search size={props.size ?? 18} color={props.color ?? C.textMuted} strokeWidth={2} />;
}
export function IconArchive(props: {size?: number;color?: string;}) {
  return <Archive size={props.size ?? 36} color={props.color ?? C.textMuted} strokeWidth={2} />;
}
export function IconKey(props: {size?: number;color?: string;}) {
  return <Key size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconClock(props: {size?: number;color?: string;}) {
  return <Clock size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconCreditCard(props: {size?: number;color?: string;}) {
  return <CreditCard size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconFileText(props: {size?: number;color?: string;}) {
  return <FileText size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconIdCard(props: {size?: number;color?: string;}) {
  return <IdCard size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconCrown(props: {size?: number;color?: string;}) {
  return <Crown size={props.size ?? 48} color={props.color ?? C.accent} strokeWidth={2} />;
}
export function IconChevronLeft(props: {size?: number;color?: string;style?: object;}) {
  return <ChevronLeft size={props.size ?? 22} color={props.color ?? C.accent} strokeWidth={2.5} style={props.style} />;
}
export function IconCheck(props: {size?: number;color?: string;}) {
  return <Check size={props.size ?? 16} color={props.color ?? def.color} strokeWidth={2.5} />;
}
export function IconEye(props: {size?: number;color?: string;}) {
  return <Eye size={props.size ?? 20} color={props.color ?? C.textMuted} strokeWidth={2} />;
}
export function IconEyeOff(props: {size?: number;color?: string;}) {
  return <EyeOff size={props.size ?? 20} color={props.color ?? C.textMuted} strokeWidth={2} />;
}
export function IconSettings(props: {size?: number;color?: string;}) {
  return <Settings size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconPlus(props: {size?: number;color?: string;}) {
  return <Plus size={props.size ?? 26} color={props.color ?? "#fff"} strokeWidth={2.5} />;
}
export function IconZap(props: {size?: number;color?: string;}) {
  return <Zap size={props.size ?? 16} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconCloud(props: {size?: number;color?: string;}) {
  return <CloudUpload size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconCopy(props: {size?: number;color?: string;}) {
  return <Copy size={props.size ?? 20} color={props.color ?? C.accent} strokeWidth={2} />;
}
export function IconMore(props: {size?: number;color?: string;}) {
  return <MoreVertical size={props.size ?? 22} color={props.color ?? C.textMuted} strokeWidth={2} />;
}
export function IconTrash(props: {size?: number;color?: string;}) {
  return <Trash2 size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconShield(props: {size?: number;color?: string;}) {
  return <Shield size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconUser(props: {size?: number;color?: string;}) {
  return <User size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconSmartphone(props: {size?: number;color?: string;}) {
  return <Smartphone size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconGlobe(props: {size?: number;color?: string;}) {
  return <Globe size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconInfo(props: {size?: number;color?: string;}) {
  return <Info size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconMail(props: {size?: number;color?: string;}) {
  return <Mail size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconAlertTriangle(props: {size?: number;color?: string;style?: object;}) {
  return <AlertTriangle size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} style={props.style} />;
}
export function IconFolderOpen(props: {size?: number;color?: string;}) {
  return <FolderOpen size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconSparkles(props: {size?: number;color?: string;}) {
  return <Sparkles size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconStar(props: {size?: number;color?: string;}) {
  return <Star size={props.size ?? def.size} color={props.color ?? "#f59e0b"} strokeWidth={2} fill={props.color ?? "#f59e0b"} />;
}
export function IconLink(props: {size?: number;color?: string;}) {
  return <Link size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconAt(props: {size?: number;color?: string;}) {
  return <AtSign size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}

export function IconWallet(props: {size?: number;color?: string;}) {
  return <Wallet size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}

export function IconBraces(props: {size?: number;color?: string;}) {
  return <Braces size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}

export function IconLayoutGrid(props: {size?: number;color?: string;}) {
  return <LayoutGrid size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconList(props: {size?: number;color?: string;}) {
  return <List size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}
export function IconSort(props: {size?: number;color?: string;}) {
  return <ArrowDownUp size={props.size ?? def.size} color={props.color ?? def.color} strokeWidth={2} />;
}

export const FolderIcons = {
  identifiants: IconKey,
  cartes: IconCreditCard,
  notes: IconFileText,
  identites: IconIdCard,
  seeds: IconWallet,
  api: IconBraces
} as const;export const IconShare = ({ size = 24, color = C.textMuted as string }) => <Share2 size={size} color={color} strokeWidth={2} />;