




const { withAndroidManifest } = require("expo/config-plugins");

const WALLET_SCHEMES = ["metamask", "trust", "rainbow", "wc"];

function withWalletQueries(config) {
  return withAndroidManifest(config, (conf) => {
    const manifest = conf.modResults.manifest;


    if (!manifest.queries) {
      manifest.queries = [];
    }


    let queries = manifest.queries[0];
    if (!queries) {
      queries = {};
      manifest.queries.push(queries);
    }
    if (!queries.intent) {
      queries.intent = [];
    }


    const existingSchemes = new Set();
    for (const intent of queries.intent) {
      const dataArr = intent.data;
      if (Array.isArray(dataArr)) {
        for (const d of dataArr) {
          if (d.$?.["android:scheme"]) existingSchemes.add(d.$["android:scheme"]);
        }
      }
    }


    for (const scheme of WALLET_SCHEMES) {
      if (!existingSchemes.has(scheme)) {
        queries.intent.push({
          action: [{ $: { "android:name": "android.intent.action.VIEW" } }],
          data: [{ $: { "android:scheme": scheme } }]
        });
      }
    }

    return conf;
  });
}

module.exports = withWalletQueries;