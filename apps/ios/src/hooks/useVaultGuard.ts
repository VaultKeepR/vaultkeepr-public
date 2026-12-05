




import { useEffect } from "react";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { useVault } from "../context/VaultContext";
import type { RootStackParamList } from "../navigation/RootNavigator";

export function useVaultGuard() {
  const { vault } = useVault();
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();

  useEffect(() => {
    if (vault === null) {

      navigation.reset({ index: 0, routes: [{ name: "Unlock" }] });
    }
  }, [vault, navigation]);

  return vault !== null;
}