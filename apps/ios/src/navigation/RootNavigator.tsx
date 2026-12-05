










import React, { Suspense } from "react";
import { ActivityIndicator, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import UnlockScreen from "../screens/UnlockScreen";
import MainTabsScreen from "../screens/MainTabsScreen";
import DetailScreen from "../screens/DetailScreen";
import AddEntryScreen from "../screens/AddEntryScreen";
import PremiumScreen from "../screens/PremiumScreen";
import FragmentedSetupScreen from "../screens/FragmentedSetupScreen";
import LegacyScreen from "../screens/LegacyScreen";
import FragmentedRecoveryScreen from "../screens/FragmentedRecoveryScreen";
import PasswordHealthScreen from "../screens/PasswordHealthScreen";
import BreachScannerScreen from "../screens/BreachScannerScreen";
import GeneratorScreen from "../screens/GeneratorScreen";
import SettingsScreen from "../screens/SettingsScreen";
import SettingsAccessScreen from "../screens/SettingsAccessScreen";
import SettingsAccountScreen from "../screens/SettingsAccountScreen";
import SettingsAdvancedScreen from "../screens/SettingsAdvancedScreen";
import SettingsPrivacyScreen from "../screens/SettingsPrivacyScreen";
import SyncScreen from "../screens/SyncScreen";
import DocumentVaultScreen from "../screens/DocumentVaultScreen";
import DocumentDetailScreen from "../screens/DocumentDetailScreen";
import AddDocumentScreen from "../screens/AddDocumentScreen";
import { ShareScreen } from "../screens/ShareScreen";
import { ReceiveShareScreen } from "../screens/ReceiveShareScreen";
import { QuickShareScreen } from "../screens/QuickShareScreen";
import CloudScreen from "../screens/CloudScreen";
import CloudFilePreviewScreen from "../screens/CloudFilePreviewScreen";
import AutoTagScreen from "../screens/AutoTagScreen";

import NfcSetupScreen from "../screens/NfcSetupScreen";
import SyncScannerScreen from "../screens/SyncScannerScreen";
import PairReceiveScreen from "../screens/PairReceiveScreen";
import AgentMandateScreen from "../screens/AgentMandateScreen";
import AddApiKeyScreen from "../screens/AddApiKeyScreen";
import PassageScreen from "../screens/PassageScreen";

export type RootStackParamList = {
  Unlock: undefined;
  MainTabs: {tab?: "list" | "sync" | "security" | "generator" | "totp" | "settings";} | undefined;
  Detail: undefined;
  AddEntry: {mode?: "add" | "edit";} | undefined;
  Premium: undefined;
  FragmentedSetup: undefined;
  Legacy: undefined;
  FragmentedRecovery: undefined;
  PasswordHealth: undefined;
  BreachScanner: undefined;
  Generator: undefined;
  AutoTag: undefined;
  Settings: undefined;
  SettingsAccess: undefined;
  SettingsAccount: undefined;
  SettingsAdvanced: undefined;
  SettingsPrivacy: undefined;
  SettingsSync: undefined;
  NfcSetup: undefined;
  DocumentVault: undefined;
  DocumentDetail: {documentId: string;};
  AddDocument: undefined;
  CloudVault: undefined;
  CloudFilePreview: {fileId: string;};
  ShareScreen: {entry?: any;};
  ReceiveShareScreen: {shareId: string;publicKeyHex: string;};
  QuickShareScreen: {isPremium?: boolean;};
  SyncScanner: undefined;
  PairReceive: undefined;
  AgentMandate: undefined;
  AddApiKey: undefined;
  Passage: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();




export const VIEW_STATE_TO_SCREEN: Record<string, keyof RootStackParamList> = {
  unlock: "Unlock",
  list: "MainTabs",
  sync: "MainTabs",
  security: "MainTabs",
  settings: "MainTabs",
  generator: "Generator",
  totp: "MainTabs",
  detail: "Detail",
  add: "AddEntry",
  edit: "AddEntry",
  premium: "Premium",
  "fragmented-setup": "FragmentedSetup",
  "legacy": "Legacy",
  "fragmented-recovery": "FragmentedRecovery",
  "password-health": "PasswordHealth",
  "breach-scanner": "BreachScanner",
  "nfc-setup": "NfcSetup",
  cloud: "MainTabs",
  passage: "Passage"
};

export function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Unlock"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#0f0a0a" },
        animation: "slide_from_right",
        gestureEnabled: true
      }}>
      
      <Stack.Screen
        name="Unlock"
        component={UnlockScreen}
        options={{ animation: "fade", gestureEnabled: false }} />
      
      <Stack.Screen
        name="MainTabs"
        component={MainTabsScreen}
        options={{ animation: "fade", gestureEnabled: false }} />
      
      <Stack.Screen
        name="Detail"
        component={DetailScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="AddEntry"
        component={AddEntryScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="AddApiKey"
        component={AddApiKeyScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="Premium"
        component={PremiumScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="FragmentedSetup"
        component={FragmentedSetupScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="Legacy"
        component={LegacyScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="FragmentedRecovery"
        component={FragmentedRecoveryScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="PasswordHealth"
        component={PasswordHealthScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="BreachScanner"
        component={BreachScannerScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="Generator"
        component={GeneratorScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="AutoTag"
        component={AutoTagScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="SettingsAccess"
        component={SettingsAccessScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="SettingsPrivacy"
        component={SettingsPrivacyScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="SettingsAccount"
        component={SettingsAccountScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="SettingsAdvanced"
        component={SettingsAdvancedScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="SettingsSync"
        component={SyncScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="NfcSetup"
        component={NfcSetupScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="DocumentVault"
        component={DocumentVaultScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="DocumentDetail"
        component={DocumentDetailScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="AddDocument"
        component={AddDocumentScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="CloudVault"
        component={CloudScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="CloudFilePreview"
        component={CloudFilePreviewScreen}
        options={{ animation: "slide_from_right" }} />
      
      <Stack.Screen
        name="ShareScreen"
        component={ShareScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="ReceiveShareScreen"
        component={ReceiveShareScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="QuickShareScreen"
        component={QuickShareScreen as any}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="SyncScanner"
        component={SyncScannerScreen}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="PairReceive"
        component={PairReceiveScreen as any}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="AgentMandate"
        component={AgentMandateScreen as any}
        options={{ animation: "slide_from_bottom", gestureDirection: "vertical" }} />
      
      <Stack.Screen
        name="Passage"
        component={PassageScreen}
        options={{ animation: "slide_from_bottom", gestureEnabled: false }} />

    </Stack.Navigator>);

}