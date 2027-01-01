import { vi } from "vitest";
import { createJsArgon2Provider, hasArgon2Provider, setArgon2Provider } from "@vaultkeepr/core";


process.env.RNTL_SKIP_DEPS_CHECK = "1";

// Node tests derive the hidden wallet directly, so they opt into the pure-JS
// Argon2id here. The app itself registers its WebView implementation instead.
if (!hasArgon2Provider()) {
  setArgon2Provider(createJsArgon2Provider());
}




function createMockComponent(name: string) {
  const Component = (props: any) => props.children ?? null;
  Component.displayName = name;
  return Component;
}

const mockAnimatedValue = { _value: 0, setValue(v: any) {this._value = v;}, interpolate() {return this;} };

const mockAnimated = {
  Value: class {_value: any;constructor(v: any) {this._value = v;}setValue(v: any) {this._value = v;}interpolate(config: any) {return this;}},
  timing: () => ({ start: (cb?: any) => cb?.() }),
  spring: () => ({ start: (cb?: any) => cb?.() }),
  parallel: () => ({ start: (cb?: any) => cb?.() }),
  sequence: () => ({ start: (cb?: any) => cb?.() }),
  loop: () => ({ start: (cb?: any) => cb?.(), stop: () => {} }),
  View: createMockComponent("Animated.View"),
  Text: createMockComponent("Animated.Text")
};

vi.mock("react-native", () => {
  const RN = {
    Platform: { OS: "ios", Version: "17.0", select: (obj: any) => obj.ios ?? obj.default },
    StyleSheet: {
      create: (styles: any) => styles,
      flatten: (style: any) => Array.isArray(style) ? Object.assign({}, ...style) : style
    },
    Animated: mockAnimated,
    View: createMockComponent("View"),
    Text: createMockComponent("Text"),
    TextInput: createMockComponent("TextInput"),
    TouchableOpacity: createMockComponent("TouchableOpacity"),
    ScrollView: createMockComponent("ScrollView"),
    KeyboardAvoidingView: createMockComponent("KeyboardAvoidingView"),
    Modal: createMockComponent("Modal"),
    ActivityIndicator: createMockComponent("ActivityIndicator"),
    Alert: { alert: vi.fn() },
    Dimensions: { get: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) },
    NativeModules: {},
    NativeEventEmitter: vi.fn().mockImplementation(() => ({
      addListener: vi.fn(),
      removeListeners: vi.fn()
    }))
  };
  return RN;
});


const mockNavigate = vi.fn();
const mockGoBack = vi.fn();

vi.mock("@react-navigation/native", () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    reset: vi.fn(),
    setOptions: vi.fn()
  }),
  useRoute: () => ({ params: {}, name: "Test" }),
  useFocusEffect: vi.fn(),
  CommonActions: { navigate: vi.fn(), goBack: vi.fn() }
}));


vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }),
  SafeAreaView: createMockComponent("SafeAreaView"),
  useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 })
}));


vi.mock("lucide-react-native", () => {
  const icon = (name: string) => {
    const C = (props: any) => null;
    C.displayName = name;
    return C;
  };
  return new Proxy({}, { get: (_, name) => icon(String(name)) });
});


vi.mock("../../context/LocaleContext", () => ({
  useLocale: () => ({
    t: (key: string) => {
      const translations: Record<string, string> = {
        "tabs.settings": "Settings",
        "common.featurePillNoAccount": "No account",
        "common.featurePillEncryption": "Encryption",
        "common.featurePillMultiDevice": "Multi-device",
        "onboarding.landingCreateBtn": "Create vault",
        "onboarding.landingUnlockBtn": "Unlock vault",
        "onboarding.landingSubtitle": "Zero-knowledge encryption",
        "onboarding.landingDeviceSync": "Device sync",
        "sync.loadFromIpfs": "Load from IPFS",
        "fragmented.recoveryTitle": "Recovery",
        "common.back": "Back",
        "common.or": "Or",
        "common.masterPassword": "Master password",
        "common.error": "Error",
        "unlock.unlockVault": "Unlock vault",
        "unlock.subtitle": "Enter your password",
        "unlock.unlock": "Unlock",
        "unlock.enterPassword": "Enter password",
        "unlock.nfcUnlockBtn": "NFC unlock",
        "unlock.nfcConnectBtn": "NFC Connect",
        "unlock.nfcPromptScan": "Scan NFC tag",
        "unlock.nfcPromptAuth": "Authenticate",
        "unlock.nfcNotConfiguredTitle": "NFC not configured",
        "unlock.nfcNotConfiguredDesc": "NFC not configured",
        "unlock.nfcDeviceSecretMissing": "Device secret missing",
        "unlock.nfcFormatInvalid": "Invalid NFC format",
        "unlock.nfcAuthFailedTitle": "Auth failed",
        "unlock.nfcAuthFailedDesc": "Authentication failed",
        "unlock.nfcChipRecognizedNoSecret": "Chip recognized: {uid}",
        "unlock.nfcReadError": "NFC read error",
        "unlock.nfcUpgradeTitle": "Upgrade",
        "unlock.nfcUpgradeDesc": "Please upgrade",
        "unlock.passkeyError": "Passkey error",
        "unlock.bioEnrollTitle": "Biometric setup",
        "unlock.bioEnrollDesc": "Set up biometric unlock",
        "unlock.loadFromIpfsSubtitle": "Load your vault from IPFS",
        "sync.scannerBtn": "QR Scanner",
        "sync.passkeyUnlock": "Passkey",
        "sync.waitingSignature": "Waiting for signature...",
        "sync.downloading": "Downloading...",
        "nfcSetup.btnContinue": "Continue",
        "sessionDurationClose": "Lock immediately",
        "sessionDuration1h": "1 hour",
        "sessionDuration24h": "24 hours",
        "sessionDuration7d": "7 days"
      };
      return translations[key] ?? key;
    },
    locale: "en",
    setLocale: vi.fn()
  })
}));


vi.mock("../../hooks/useReduceMotion", () => ({
  useReduceMotion: () => false
}));


vi.mock("../../lib/branding", () => ({
  APP_NAME: "VaultKeepR",
  APP_SLOGAN: "Decentralized. Private. Yours."
}));


vi.mock("../../theme", () => ({
  C: {
    bg: "#080505", surface: "#131010", border: "rgba(255,255,255,0.08)",
    text: "#ffffff", textMuted: "#b5a8a8", accent: "#E36A64",
    accentSoft: "rgba(227,106,100,0.12)", destructive: "#e04a4a"
  },
  R: { sm: 12, md: 16, lg: 16, pill: 999 },
  Glass: { green: "#10b981" },
  shadows: { logo: {}, header: {}, card: {} },
  motion: { duration: 180, durationMd: 200, durationSlow: 380 }
}));


vi.mock("../Icons", () => ({
  LogoShield: (props: any) => null,
  IconSettings: (props: any) => null
}));


vi.mock("./CTAButton", () => ({
  CTAButton: ({ label, onPress, variant, disabled }: any) => {
    const { TouchableOpacity, Text } = require("react-native");
    return (
      <TouchableOpacity testID={`cta-${variant}`} onPress={onPress} disabled={disabled}>
        <Text>{label}</Text>
      </TouchableOpacity>);

  }
}));


vi.mock("../FadeInView", () => ({
  FadeInView: ({ children, style }: any) => {
    const { View } = require("react-native");
    return <View style={style}>{children}</View>;
  }
}));


vi.mock("../../context/VaultContext", () => ({
  useVault: () => ({
    unlock: vi.fn(),
    unlockWithBiometric: vi.fn(),
    error: null,
    setError: vi.fn(),
    loading: false
  })
}));


vi.mock("../../sync/Argon2WebView", () => ({
  useArgon2: () => ({
    computeArgon2: vi.fn().mockResolvedValue(new Uint8Array(32))
  })
}));


vi.mock("../../context/NfcContext", () => ({
  useNfc: () => ({
    isSupported: false,
    readNfcSeed: vi.fn()
  })
}));


vi.mock("react-native-keychain", () => ({
  getGenericPassword: vi.fn().mockResolvedValue(null),
  setGenericPassword: vi.fn().mockResolvedValue(true),
  resetGenericPassword: vi.fn().mockResolvedValue(true),
  ACCESS_CONTROL: { BIOMETRY_CURRENT_SET: "BiometryCurrentSet" },
  ACCESSIBLE: { WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: "WhenPasscodeSetThisDeviceOnly" }
}));


vi.mock("buffer", () => ({
  Buffer: {
    from: (data: any, encoding?: string) => ({
      toString: (enc?: string) => {
        if (typeof data === "string") return data;
        return "";
      }
    })
  }
}));


vi.mock("../../storage/vaultStorage", () => ({
  deriveKeyPwdViaWebView: vi.fn()
}));


vi.mock("../../lib/sessionTtl", () => ({
  markUnlocked: vi.fn()
}));


vi.mock("../../navigation/RootNavigator", () => ({
  RootStackParamList: {}
}));


vi.mock("../../hooks/useLoadFromIpfs", () => ({
  useLoadFromIpfs: () => ({
    loadFromIpfs: vi.fn(),
    loading: false,
    loadingStep: null,
    error: null,
    setError: vi.fn(),
    address: null
  })
}));