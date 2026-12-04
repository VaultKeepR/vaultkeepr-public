const { withAndroidManifest } = require("expo/config-plugins");

// Android 14+ credential provider (passkeys). Coexists with the autofill service:
// passwords are filled by VaultKeeperAutofillService, passkeys by this one.
const SERVICE_NAME = "xyz.vaultkeepr.app.autofill.VaultKeeperCredentialProviderService";
const ACTIVITY_NAME = "xyz.vaultkeepr.app.autofill.PasskeyUnlockActivity";

const SERVICE_META = [
  {
    $: {
      "android:name": "android.credentials.provider",
      "android:resource": "@xml/vk_credential_provider",
    },
  },
];

function withCredentialProvider(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (!application) return config;

    application.service = application.service || [];
    application.activity = application.activity || [];

    const existing = application.service.find(
      (s) => s.$ && s.$["android:name"] === SERVICE_NAME
    );
    if (existing) {
      if (!existing["meta-data"]) existing["meta-data"] = [];
      const hasMeta = existing["meta-data"].some(
        (m) => m.$ && m.$["android:name"] === "android.credentials.provider"
      );
      if (!hasMeta) existing["meta-data"] = [...existing["meta-data"], ...SERVICE_META];
    } else {
      application.service.push({
        $: {
          "android:name": SERVICE_NAME,
          "android:label": "VaultKeepR",
          "android:permission": "android.permission.BIND_CREDENTIAL_PROVIDER_SERVICE",
          "android:exported": "true",
          // Only meaningful on API 34+, ignored below — the service itself is inert there.
          "android:enabled": "true",
        },
        "meta-data": [...SERVICE_META],
        "intent-filter": [
          {
            action: [{ $: { "android:name": "android.service.credentials.CredentialProviderService" } }]
          }
        ]
      });
    }

    // PasskeyUnlockActivity: biometric gate, then the ES256 assertion.
    if (!application.activity.some((a) => a.$ && a.$["android:name"] === ACTIVITY_NAME)) {
      application.activity.push({
        $: {
          "android:name": ACTIVITY_NAME,
          "android:exported": "false",
          "android:theme": "@android:style/Theme.DeviceDefault.NoActionBar",
          "android:excludeFromRecents": "true",
          "android:showWhenLocked": "true",
          "android:turnScreenOn": "true",
          "android:taskAffinity": "",
        }
      });
    }

    return config;
  });
}

module.exports = withCredentialProvider;
