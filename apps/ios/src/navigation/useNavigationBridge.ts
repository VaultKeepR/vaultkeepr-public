









import { useEffect, useRef } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import { VIEW_STATE_TO_SCREEN, type RootStackParamList } from "./RootNavigator";


const SCREEN_TO_VIEW_STATE: Record<string, string> = {
  Unlock: "unlock",
  MainTabs: "list",
  Detail: "detail",
  AddEntry: "add",
  Premium: "premium",
  FragmentedSetup: "fragmented-setup",
  FragmentedRecovery: "fragmented-recovery",
  PasswordHealth: "password-health",
  BreachScanner: "breach-scanner",
  Generator: "generator",
  Settings: "settings",
  SettingsAccess: "settings",
  SettingsAccount: "settings",
  SettingsAdvanced: "settings",
  SettingsSync: "settings",
  NfcSetup: "settings",
  DocumentVault: "security",
  DocumentDetail: "security",
  AddDocument: "security",
  CloudVault: "list",
  QuickShareScreen: "security",
  ShareScreen: "security",
  ReceiveShareScreen: "security",
  Passage: "passage"
};

export function useNavigationBridge() {
  const { viewState, setViewState } = useVault();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const prevViewState = useRef(viewState);

  useEffect(() => {
    if (viewState === prevViewState.current) return;
    prevViewState.current = viewState;

    const screenName = VIEW_STATE_TO_SCREEN[viewState];
    if (!screenName) return;


    const params: Record<string, unknown> = {};

    if (screenName === "MainTabs") {

      if (viewState === "sync" || viewState === "security" || viewState === "generator" || viewState === "totp" || viewState === "settings" || viewState === "cloud") {
        params.tab = viewState;
      } else {
        params.tab = "list";
      }
    }

    if (screenName === "AddEntry") {
      params.mode = viewState === "edit" ? "edit" : "add";
    }


    if (screenName === "Unlock") {
      navigation.reset({
        index: 0,
        routes: [{ name: "Unlock" }]
      });
      return;
    }


    if (screenName === "MainTabs" && viewState === "list") {

      const state = navigation.getState();
      const currentRoute = state?.routes?.[state.index]?.name;
      if (currentRoute === "Unlock") {
        navigation.reset({
          index: 0,
          routes: [{ name: "MainTabs", params }]
        });
        return;
      }
    }



    (navigation.navigate as (name: keyof RootStackParamList, params?: Record<string, unknown>) => void)(screenName, params);
  }, [viewState, navigation]);


  useEffect(() => {
    const unsubscribe = navigation.addListener("state", (e) => {
      const state = e.data.state;
      if (!state) return;

      const route = state.routes[state.index];
      const screenName = route.name;
      let newViewState = SCREEN_TO_VIEW_STATE[screenName];


      if (screenName === "MainTabs") {
        const params = route.params as {tab?: string;};
        if (params?.tab) {
          newViewState = params.tab;
        } else {

          const isCurrentStateATab = ["list", "totp", "security", "settings", "sync", "cloud"].includes(viewState);
          if (isCurrentStateATab) {
            newViewState = viewState;
          }
        }
      }

      if (newViewState && newViewState !== viewState) {
        prevViewState.current = newViewState as any;
        setViewState(newViewState as any);
      }
    });

    return unsubscribe;
  }, [navigation, viewState, setViewState]);
}