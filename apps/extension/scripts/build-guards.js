const fs = require("fs");
const path = require("path");

// @huggingface/transformers points onnxruntime-web's wasmPaths at jsDelivr by
// default when its module initializes. slm-onnx.ts overrides wasmPaths with
// /ort/ before creating the inference session, but the remote URL string still
// ships in offscreen.js and Chrome Web Store rejects MV3 remotely hosted code.
// Strip the default at build time and fail if the dependency changes shape.
const REMOTE_ONNX_WASM_DEFAULT = /ONNX_ENV\.wasm\.wasmPaths\s*=\s*`https:\/\/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers@\$\{[^}]+\}\/dist\/`;/g;

const REMOTE_CODE_URL = /https?:\/\/[^\s"'`<>()\\]+/g;
const REMOTE_CODE_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "esm.sh",
  "skypack.dev",
  "unpkg.com",
]);

function isRemoteCodeUrl(raw) {
  const cleaned = raw.replace(/[.,;:)]+$/, "");
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (REMOTE_CODE_HOSTS.has(host) || host.endsWith(".jsdelivr.net")) return true;
  return /\.(?:m?js|cjs|wasm)$/i.test(parsed.pathname);
}

function findRemoteCodeUrls(text) {
  const found = [];
  for (const match of text.matchAll(REMOTE_CODE_URL)) {
    if (isRemoteCodeUrl(match[0])) found.push(match[0].replace(/[.,;:)]+$/, ""));
  }
  return found;
}

function stripRemoteOnnxWasmDefault(code) {
  const matches = code.match(REMOTE_ONNX_WASM_DEFAULT);
  if (!matches || matches.length !== 1) {
    throw new Error(
      `Expected exactly one @huggingface/transformers remote wasmPaths default in offscreen.js, found ${matches ? matches.length : 0}`
    );
  }
  const stripped = code.replace(
    REMOTE_ONNX_WASM_DEFAULT,
    'ONNX_ENV.wasm.wasmPaths = "/ort/";'
  );
  const remaining = findRemoteCodeUrls(stripped);
  if (remaining.length > 0) {
    throw new Error(`Remote code URL left after stripping wasmPaths: ${remaining.join(", ")}`);
  }
  return stripped;
}

const ORT_REQUIRED_ARTIFACTS = [
  "ort-wasm-simd-threaded.jsep.mjs",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
];

const PERMISSION_USAGE = {
  storage: /chrome\.storage\b/,
  // activeTab grants the host access used by popup chrome.scripting.executeScript
  activeTab: /chrome\.scripting\.executeScript\b/,
  tabs: /chrome\.tabs\./,
  scripting: /chrome\.scripting\./,
  alarms: /chrome\.alarms\./,
  contextMenus: /chrome\.contextMenus\./,
  declarativeNetRequest: /chrome\.declarativeNetRequest\b/,
  webNavigation: /chrome\.webNavigation\./,
  offscreen: /chrome\.offscreen\./,
  // Built-in MV3 _favicon/ endpoint (popup credential icons)
  favicon: /\/_favicon\//,
  notifications: /chrome\.notifications\./,
};

function listTextFiles(dir) {
  const files = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  };
  walk(dir);
  return files;
}

function readTextIfTextual(file) {
  const data = fs.readFileSync(file);
  if (data.includes(0)) return null;
  return data.toString("utf8");
}

function readRegularFileIfPresent(file, encoding) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
  } catch (error) {
    if (error && error.code === "ENOENT") return null;
    throw error;
  }
  try {
    if (!fs.fstatSync(fd).isFile()) return null;
    return fs.readFileSync(fd, encoding);
  } finally {
    fs.closeSync(fd);
  }
}

function isRegularFile(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
  } catch (error) {
    if (error && error.code === "ENOENT") return false;
    throw error;
  }
  try {
    return fs.fstatSync(fd).isFile();
  } finally {
    fs.closeSync(fd);
  }
}

function verifyDist(distDir, manifest) {
  let files;
  try {
    files = listTextFiles(distDir);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      throw new Error(`Dist directory missing: ${distDir}`);
    }
    throw error;
  }
  const corpusParts = [];
  for (const file of files) {
    const text = readTextIfTextual(file);
    if (text == null) continue;
    const rel = path.relative(distDir, file);
    if (/\.(?:m?js|html|htm|css|json|txt)$/i.test(rel)) corpusParts.push(text);
    const remoteUrls = findRemoteCodeUrls(text);
    if (remoteUrls.length > 0) {
      throw new Error(
        `Remote code URL found in dist/${rel}: ${remoteUrls.join(", ")}`
      );
    }
  }
  const corpus = corpusParts.join("\n");
  const permissions = manifest.permissions || [];
  for (const permission of permissions) {
    const usage = PERMISSION_USAGE[permission];
    if (!usage) {
      throw new Error(`No dist usage guard for manifest permission "${permission}"`);
    }
    if (!usage.test(corpus)) {
      throw new Error(
        `Manifest permission "${permission}" is declared but not used in the shipped dist`
      );
    }
  }
  if (!permissions.includes("notifications") && /chrome\.notifications\b/.test(corpus)) {
    throw new Error("Dist references chrome.notifications without the notifications permission");
  }

  const offscreenPath = path.join(distDir, "offscreen.js");
  const offscreen = readRegularFileIfPresent(offscreenPath, "utf8");
  if (offscreen === null) {
    throw new Error("Missing offscreen.js in dist; cannot verify local ONNX Runtime");
  }
  if (!offscreen.includes('wasmPaths = "/ort/"')) {
    throw new Error("offscreen.js does not load ONNX Runtime from the local /ort/ path");
  }
  for (const artifact of ORT_REQUIRED_ARTIFACTS) {
    const artifactPath = path.join(distDir, "ort", artifact);
    if (!isRegularFile(artifactPath)) {
      throw new Error(`Missing local ONNX Runtime artifact: dist/ort/${artifact}`);
    }
  }
  return { files: files.length, permissions: permissions.length };
}

module.exports = {
  ORT_REQUIRED_ARTIFACTS,
  PERMISSION_USAGE,
  findRemoteCodeUrls,
  stripRemoteOnnxWasmDefault,
  verifyDist,
};
