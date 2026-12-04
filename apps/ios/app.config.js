// Opt-in demo variant for store-listing screenshots: a separate bundle id (".demo")
// so the build installs next to the real app, with premium forced
// (PremiumContext) and screen capture allowed (useDeviceSecurity).
// Enabled only by the EAS "demo" profile (VK_DEMO_BUILD=1); production
// profiles never set it, so the store build keeps the real bundle id.
module.exports = ({ config }) => {
  if (process.env.VK_DEMO_BUILD === "1") {
    config.ios.bundleIdentifier = "com.vaultkeeper.app.demo";
    config.name = "VaultKeepR Demo";
    const exts = config.extra?.eas?.build?.experimental?.ios?.appExtensions;
    if (Array.isArray(exts)) {
      for (const ext of exts) {
        ext.bundleIdentifier = ext.bundleIdentifier.replace(
          /^com\.vaultkeeper\.app\./,
          `${config.ios.bundleIdentifier}.`
        );
      }
    }
  }
  return config;
};
