// Ship only the arm64-v8a and armeabi-v7a native ABIs.
// react-native-keychain 1.1.3 bundles an x86_64 libconceal.so that is not 16 KB aligned (Google Play requirement).
// It cannot be excluded: KeychainModule instantiates CipherStorageFacebookConceal in its constructor, which loads it.
const { withAppBuildGradle, withGradleProperties } = require("@expo/config-plugins");

const MARK = "// [vk-abi-filters]";
const ABIS = ["arm64-v8a", "armeabi-v7a"];

function withReactNativeArchitectures(config) {
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter(
      (item) => !(item.type === "property" && item.key === "reactNativeArchitectures")
    );
    cfg.modResults.push({ type: "property", key: "reactNativeArchitectures", value: ABIS.join(",") });
    return cfg;
  });
}

function withAbiFilters(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy" || cfg.modResults.contents.includes(MARK)) return cfg;
    const abiList = ABIS.map((a) => `"${a}"`).join(", ");
    cfg.modResults.contents = cfg.modResults.contents.replace(
      /defaultConfig\s*\{/,
      (m) => `${m}\n        ${MARK}\n        ndk { abiFilters ${abiList} }`
    );
    return cfg;
  });
}

module.exports = (config) => withAbiFilters(withReactNativeArchitectures(config));
