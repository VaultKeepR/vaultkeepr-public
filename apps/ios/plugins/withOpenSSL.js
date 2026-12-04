const { withDangerousMod, withPodfile } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");
const os = require("os");











function patchQuickCryptoPodspec(content) {
  if (content.includes('s.dependency "OpenSSL-Universal"')) return content;

  const replaced = content.replace(
    /# \[patched-remove-openssl\] vendored OpenSSL removed.*\n\s*#\s*s\.vendored_frameworks\s*=\s*"OpenSSL\.xcframework"/,
    's.dependency "OpenSSL-Universal"'
  );
  if (replaced !== content) return replaced;

  const unpatched = content.replace(
    /s\.vendored_frameworks\s*=\s*"OpenSSL\.xcframework"/,
    's.dependency "OpenSSL-Universal"'
  );
  return unpatched !== content ? unpatched : content;
}

function patchQuickCryptoPodspecJson(content) {
  const parsed = JSON.parse(content);
  if (parsed.dependencies && parsed.dependencies["OpenSSL-Universal"]) return null;

  if (parsed.vendored_frameworks === "OpenSSL.xcframework" || parsed.vendored_frameworks === ["OpenSSL.xcframework"]) {
    delete parsed.vendored_frameworks;
    parsed.dependencies = parsed.dependencies || {};
    parsed.dependencies["OpenSSL-Universal"] = "3.6.2000";
    return JSON.stringify(parsed, null, 2) + "\n";
  }
  return null;
}

function patchNFCPassportReaderPodspec(content) {
  const parsed = JSON.parse(content);
  const deps = parsed.dependencies || {};
  if (!deps["OpenSSL-Universal/Framework"]) return null;
  parsed.dependencies["OpenSSL-Universal"] = deps["OpenSSL-Universal/Framework"];
  delete deps["OpenSSL-Universal/Framework"];
  return JSON.stringify(parsed, null, 2) + "\n";
}

function findNFCPassportReaderSpecs() {
  const home = os.homedir();
  const matches = [];
  const explicit = [
  path.join(home, ".cocoapods", "repos", "cocoapods", "Specs", "5", "9", "d", "NFCPassportReader", "1.0.17", "NFCPassportReader.podspec.json"),
  path.join(home, ".cocoapods", "repos", "trunk", "Specs", "5", "9", "d", "NFCPassportReader", "1.0.17", "NFCPassportReader.podspec.json"),
  path.join(home, "Library", "Caches", "CocoaPods", "Pods", "External", "Sources", "NFCPassportReader", "1.0.17", "NFCPassportReader.podspec.json")];

  for (const p of explicit) {
    if (fs.existsSync(p)) matches.push(p);
  }
  const cacheDir = path.join(home, "Library", "Caches", "CocoaPods", "Pods", "Specs", "Release", "NFCPassportReader");
  if (fs.existsSync(cacheDir)) {
    for (const name of fs.readdirSync(cacheDir)) {
      if (/^1\.0\.17-[0-9a-f]+\.podspec\.json$/.test(name)) {
        matches.push(path.join(cacheDir, name));
      }
    }
  }
  return matches;
}

function withOpenSSL(config) {
  config = withDangerousMod(config, [
  "ios",
  async (config) => {
    const root = config.modRequest.platformProjectRoot;
    const repoRoot = path.join(root, "..", "..");

    const quickCryptoCandidates = [
    path.join(root, "Pods", "Local Podspecs", "QuickCrypto.podspec.json"),
    path.join(repoRoot, "node_modules", "react-native-quick-crypto", "QuickCrypto.podspec")];

    for (const p of quickCryptoCandidates) {
      if (!fs.existsSync(p)) continue;
      const content = fs.readFileSync(p, "utf8");
      let patched;
      if (p.endsWith(".json")) {
        patched = patchQuickCryptoPodspecJson(content);
      } else {
        patched = patchQuickCryptoPodspec(content);
      }
      if (patched) {
        fs.writeFileSync(p, patched);
      }
    }

    const nfcSpecs = findNFCPassportReaderSpecs();
    for (const nfcSpec of nfcSpecs) {
      const content = fs.readFileSync(nfcSpec, "utf8");
      const patched = patchNFCPassportReaderPodspec(content);
      if (patched) {
        fs.writeFileSync(nfcSpec, patched);
      }
    }

    return config;
  }]
  );

  config = withPodfile(config, (config) => {
    const marker = "pod 'OpenSSL-Universal', :modular_headers => true";
    const contents = config.modResults.contents;
    if (!contents || contents.includes(marker)) return config;
    const targetBlock = contents.match(/target\s+'[^']+'\s+do[\s\S]*?^end\s*$/m);
    if (targetBlock) {
      const patched = targetBlock[0].replace(
        /(\nend\s*)$/,
        `\n  ${marker}\nend`
      );
      config.modResults.contents = contents.replace(targetBlock[0], patched);
    }
    return config;
  });

  return config;
}

module.exports = withOpenSSL;