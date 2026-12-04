// Opt-in demo variant for store-listing screenshots: android/ is untracked
// (prebuild regenerates it), so the demo build type cannot live in the
// committed build.gradle — this plugin injects it at prebuild time.
// Enabled only by the EAS "demo" profile (VK_DEMO_BUILD=1); production
// profiles never set it, so store builds keep the real applicationId.
const { withAppBuildGradle } = require("@expo/config-plugins");

const DEMO_BUILD_TYPE = `
        // Store-listing screenshots: installs alongside the real app
        // (".demo" applicationIdSuffix) and DemoContext activates on it.
        demoRelease {
            initWith release
            matchingFallbacks = ['release']
            applicationIdSuffix ".demo"
        }
`;

module.exports = ({ config }) => {
  if (process.env.VK_DEMO_BUILD !== "1") return config;
  config.name = "VaultKeepR Demo";
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes("demoRelease {")) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        "buildTypes {",
        `buildTypes {${DEMO_BUILD_TYPE}`
      );
    }
    return cfg;
  });
};