const { withAndroidManifest } = require("expo/config-plugins");



function withAllowBackup(config) {
  return withAndroidManifest(config, (config) => {
    // allowBackup is an attribute of <application>, not of <manifest>
    const application = config.modResults.manifest.application?.[0];
    if (application && application.$) {
      application.$["android:allowBackup"] = "false";
    }
    return config;
  });
}

module.exports = withAllowBackup;
