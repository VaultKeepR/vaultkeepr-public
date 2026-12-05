const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const rootDir = path.join(__dirname, "..");

console.log("--- VaultKeepR Extension Packaging ---");


const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"));
const version = manifest.version;
console.log(`Version: ${version}`);


console.log("\n[Chrome] Running production build...");
try {
  execSync("npm run build", {
    cwd: rootDir,
    stdio: "inherit",
    env: { ...process.env, PROD_PACKAGE: "1" }
  });
} catch (e) {
  console.error("[Chrome] Build failed, aborting.");
  process.exit(1);
}

const chromeZip = `vaultkeepr-extension-v${version}.zip`;
const chromeZipPath = path.join(rootDir, chromeZip);
if (fs.existsSync(chromeZipPath)) fs.unlinkSync(chromeZipPath);

const rootLicense = path.join(__dirname, "..", "..", "..", "LICENSE");
if (fs.existsSync(rootLicense)) {
  fs.copyFileSync(rootLicense, path.join(rootDir, "dist", "LICENSE"));
}
console.log(`[Chrome] Creating package: ${chromeZip}...`);
try {
  execSync(`zip -r ../${chromeZip} *`, { cwd: path.join(rootDir, "dist"), stdio: "inherit" });
  console.log(`[Chrome] OK -> ${chromeZip}`);
} catch (e) {
  console.error("[Chrome] Zipping failed:", e.message);
  process.exit(1);
}


console.log("\n[Source] Creating source archive...");
const sourceZip = `vaultkeepr-extension-source.zip`;
const sourceZipPath = path.join(rootDir, sourceZip);
if (fs.existsSync(sourceZipPath)) fs.unlinkSync(sourceZipPath);


if (fs.existsSync(rootLicense)) {
  fs.copyFileSync(rootLicense, path.join(rootDir, "LICENSE"));
}
try {
  const excludes = [
  "node_modules/*",
  "dist/*",
  "tmp/*",
  ".turbo/*",
  "apps/*",
  "popup-src/.env",
  "popup-src/.env.*",
  "popup-src/node_modules/*",
  "*.zip",
  "*.crx",
  "*.pem",
  ".DS_Store",
  "zi8m28dh",
  "marketing-screenshots/*",
  "marketing_assets/*",
  "demo/*",
  "store-assets/*",
  "test-overlays.html",
  "*.deprecated.js",
  "*-min.js",
  "*-minimal.js",
  "*-static.js",
  "*-core-only.js",
  "build-content-only.js"].
  map((e) => `-x "${e}"`).join(" ");
  execSync(`zip -r ${sourceZip} . ${excludes}`, { cwd: rootDir, stdio: "inherit" });
  console.log(`[Source] OK -> ${sourceZip}`);
} catch (e) {
  console.error("[Source] Zipping failed:", e.message);
}

console.log("\n--- Packaging complete ---");
console.log(`  Chrome:  ${chromeZip}`);
console.log(`  Source:  ${sourceZip}`);
console.log("\nUpload instructions:");
console.log("  Chrome Web Store: https://chrome.google.com/webstore/devconsole");
console.log("--- Done ---");