const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");
const fs = require("fs");

const config = getDefaultConfig(__dirname);


const monorepoRoot = path.resolve(__dirname, "../..");
config.watchFolders = [
path.resolve(monorepoRoot, "packages"),
path.resolve(monorepoRoot, "node_modules")];


config.resolver.nodeModulesPaths = [
path.resolve(__dirname, "node_modules"),
path.resolve(monorepoRoot, "node_modules")];





const openpgpBrowserBuild = (() => {
  const local = path.join(__dirname, "node_modules", "openpgp", "dist", "openpgp.min.mjs");
  const root = path.join(__dirname, "../../node_modules", "openpgp", "dist", "openpgp.min.mjs");
  return fs.existsSync(local) ? local : root;
})();

config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  crypto: require.resolve("react-native-quick-crypto"),
  process: require.resolve("process/browser.js"),
  buffer: require.resolve("buffer/"),

  openpgp: openpgpBrowserBuild
};






config.resolver.unstable_enablePackageExports = true;
config.resolver.unstable_conditionNames = [
"browser",
"require",
"react-native",
"default"];






function resolveSyncMultihashSubpath(relativePath) {
  const candidates = [
  path.join(__dirname, "node_modules", "sync-multihash-sha2", relativePath),
  path.join(__dirname, "../../node_modules", "sync-multihash-sha2", relativePath)];

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {

  if (moduleName === "lucide-react-native") {
    const redShim = path.resolve(__dirname, "src/lib/lucide-red.js");
    const origin = context.originatingPath || context.originModulePath || "";
    if (origin !== redShim && fs.existsSync(redShim)) {
      return { type: "sourceFile", filePath: redShim };
    }
    // fall through: the shim's own require resolves to the real package
  }

  if (moduleName === "@automerge/automerge") {
    const candidates = [
      path.join(__dirname, "../../node_modules/@automerge/automerge/dist/cjs/fullfat_base64.cjs"),
      path.join(__dirname, "../../packages/sync/node_modules/@automerge/automerge/dist/cjs/fullfat_base64.cjs")
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return { type: "sourceFile", filePath };
      }
    }
  }

  if (moduleName === "openpgp" || moduleName === "openpgp/lightweight") {
    const lightweightSuffix = moduleName === "openpgp/lightweight" ? "lightweight/" : "";
    const browserPath = path.join(__dirname, "node_modules", "openpgp", "dist", lightweightSuffix, "openpgp.min.mjs");
    const rootPath = path.join(__dirname, "../../node_modules", "openpgp", "dist", lightweightSuffix, "openpgp.min.mjs");
    const filePath = fs.existsSync(browserPath) ? browserPath : rootPath;
    if (fs.existsSync(filePath)) {
      return { type: "sourceFile", filePath };
    }
  }
  if (moduleName.startsWith("multiformats/cjs/") || moduleName.startsWith("multiformats/esm/")) {
    const candidates = [
    path.join(__dirname, "node_modules", "multiformats", moduleName.replace("multiformats/", "")),
    path.join(__dirname, "../../node_modules", "multiformats", moduleName.replace("multiformats/", ""))];

    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return { type: "sourceFile", filePath };
      }
    }
  }
  if (moduleName === "sync-multihash-sha2/sha256") {
    const filePath = resolveSyncMultihashSubpath("src/sha256/web.js");
    return { type: "sourceFile", filePath };
  }
  if (moduleName === "sync-multihash-sha2/sha512") {
    const filePath = resolveSyncMultihashSubpath("src/sha512/web.js");
    return { type: "sourceFile", filePath };
  }
  if (moduleName === "viem/chains") {
    const candidates = [
    path.join(__dirname, "node_modules", "viem", "_esm", "chains", "definitions", "base.js"),
    path.join(__dirname, "../../node_modules", "viem", "_esm", "chains", "definitions", "base.js")];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return { type: "sourceFile", filePath };
      }
    }
  }
  if (moduleName.startsWith("@vaultkeepr/")) {
    const pkgName = moduleName.split("/")[1];
    const pkgPath = path.join(__dirname, "../../packages", pkgName, "src", "index.ts");
    const pkgPathJs = path.join(__dirname, "../../packages", pkgName, "src", "index.js");
    const filePath = fs.existsSync(pkgPath) ? pkgPath : pkgPathJs;

    if (fs.existsSync(filePath)) {
      return { type: "sourceFile", filePath };
    }
  }

  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;