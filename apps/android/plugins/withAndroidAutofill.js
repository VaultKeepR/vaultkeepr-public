const { withAndroidManifest } = require("expo/config-plugins");

const SERVICE_NAME = "xyz.vaultkeepr.app.autofill.VaultKeeperAutofillService";
const ACTIVITY_NAME = "xyz.vaultkeepr.app.autofill.AutofillUnlockActivity";

// Framework reads inline-suggestion support from this meta-data (pointing at
// res/xml/vk_autofill_service.xml in the autofill-store module), NOT from an
// attribute on the <service> tag — aapt2 accepts the tag attribute but the
// autofill framework never reads it, so the IME stays in dropdown mode.
const SERVICE_META = [
  {
    $: {
      "android:name": "android.autofill",
      "android:resource": "@xml/vk_autofill_service",
    },
  },
];

// AutofillUnlockActivity: biometric gate, then a full-screen picker with search.
const ACTIVITY_ATTRS = {
  "android:name": ACTIVITY_NAME,
  "android:exported": "false",
  "android:theme": "@android:style/Theme.DeviceDefault.NoActionBar",
  "android:excludeFromRecents": "true",
  "android:showWhenLocked": "true",
  "android:turnScreenOn": "true",
  "android:taskAffinity": "",
  "android:windowSoftInputMode": "adjustResize",
  "android:configChanges": "orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden",
};

function withAndroidAutofill(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (!application) return config;

    application.service = application.service || [];
    application.activity = application.activity || [];

    const service = application.service.find(
      (s) => s.$ && s.$["android:name"] === SERVICE_NAME
    );
    if (service) {
      // Merge rather than add-only: an entry left by an earlier prebuild must
      // get the new meta-data (same pattern as the activity below).
      if (!service["meta-data"]) service["meta-data"] = [];
      const hasMeta = service["meta-data"].some(
        (m) => m.$ && m.$["android:name"] === "android.autofill"
      );
      if (!hasMeta) service["meta-data"] = [...service["meta-data"], ...SERVICE_META];
    } else {
      application.service.push({
        $: {
          "android:name": SERVICE_NAME,
          "android:label": "VaultKeepR",
          "android:permission": "android.permission.BIND_AUTOFILL_SERVICE",
          "android:exported": "true"
        },
        "meta-data": [...SERVICE_META],
        "intent-filter": [
          {
            action: [{ $: { "android:name": "android.service.autofill.AutofillService" } }]
          }
        ]
      });
    }

    // Merge rather than add-only: an entry left by an earlier prebuild must get the new attributes.
    const activity = application.activity.find(
      (a) => a.$ && a.$["android:name"] === ACTIVITY_NAME
    );
    if (activity) {
      activity.$ = { ...activity.$, ...ACTIVITY_ATTRS };
    } else {
      application.activity.push({ $: { ...ACTIVITY_ATTRS } });
    }

    return config;
  });
}

module.exports = withAndroidAutofill;
