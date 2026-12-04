if (__DEV__) console.log("[boot] 1 polyfills");
import "./polyfills";
import * as SplashScreen from "expo-splash-screen";
SplashScreen.preventAutoHideAsync();
if (__DEV__) console.log("[boot] 2 get-random-values");
import "react-native-get-random-values";
if (__DEV__) console.log("[boot] 3 register");
import { registerRootComponent } from "expo";
import App from "./App";
if (__DEV__) console.log("[boot] 4 app loaded");




if (__DEV__) console.log("[boot] 5 registerRootComponent");
registerRootComponent(App);
if (__DEV__) console.log("[boot] 6 done");