const { withGradleProperties } = require("expo/config-plugins");

// The Expo SDK 55 template build.gradle reads android.enableMinifyInReleaseBuilds,
// while expo-build-properties writes android.enableProguardInReleaseBuilds — a name
// mismatch that leaves minify off and shrinkResources on (build failure). This plugin
// writes the property names the template actually reads.
function withR8Flags(config) {
  return withGradleProperties(config, (config) => {
    const props = config.modResults;
    const set = (name, value) => {
      const existing = props.find((p) => p.type === "property" && p.key === name);
      if (existing) existing.value = value;
      else props.push({ type: "property", key: name, value });
    };
    set("android.enableMinifyInReleaseBuilds", "true");
    set("android.enableShrinkResourcesInReleaseBuilds", "true");
    return config;
  });
}

module.exports = withR8Flags;