const { withAndroidManifest } = require("expo/config-plugins");



const REMOVED_PERMISSIONS = [
"android.permission.SYSTEM_ALERT_WINDOW",
"android.permission.READ_EXTERNAL_STORAGE",
"android.permission.WRITE_EXTERNAL_STORAGE",
"android.permission.READ_MEDIA_IMAGES",
"android.permission.RECORD_AUDIO",
"android.permission.ACCESS_FINE_LOCATION",
"android.permission.ACCESS_COARSE_LOCATION"];


function withStrippedPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    if (!manifest["uses-permission"]) return config;

    manifest["uses-permission"] = manifest["uses-permission"].filter((p) => {
      const name = p.$?.["android:name"];
      if (!name) return true;
      if (REMOVED_PERMISSIONS.includes(name)) {


        p.$["tools:node"] = "remove";
        return false;
      }
      return true;
    });



    for (const perm of REMOVED_PERMISSIONS) {
      manifest["uses-permission"].push({
        $: {
          "android:name": perm,
          "tools:node": "remove"
        }
      });
    }

    return config;
  });
}

module.exports = withStrippedPermissions;