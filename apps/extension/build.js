const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const esbuild = require("esbuild");
const { stripRemoteOnnxWasmDefault, verifyDist } = require("./scripts/build-guards.js");

// Refuse les noms qui s'échappent du répertoire de base (traversée, absolu, vide).
function safeJoin(baseDir, name) {
  const resolved = path.resolve(baseDir, name); // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  const rel = path.relative(baseDir, resolved);
  if (!name || rel === "" || rel === ".." || rel.startsWith(".." + path.sep)) {
    throw new Error(`Refusing unsafe path outside ${baseDir}: ${name}`);
  }
  return resolved;
}

(async () => {
  const rootDir = __dirname;
  const distDirName = "dist";
  const explicitOutput = process.env.EXTENSION_OUT_DIR;
  const distDir = explicitOutput ? path.resolve(explicitOutput) : path.join(rootDir, distDirName);
  if (explicitOutput) {
    const repoRoot = path.resolve(rootDir, "../..");
    if (distDir === repoRoot || distDir.startsWith(repoRoot + path.sep)) {
      throw new Error("EXTENSION_OUT_DIR must be outside the synchronized repository");
    }
    if (fs.existsSync(distDir) && fs.readdirSync(distDir).length > 0) {
      throw new Error("Refusing non-empty EXTENSION_OUT_DIR; choose a fresh staging directory");
    }
  }
  const popupSrcDir = path.join(rootDir, "popup-src");

  console.log("🌐 Building for Chrome…");

  if (!process.env.PROD_PACKAGE)
    console.log("   (DEV build: NODE_ENV=development — use scripts/package.js for release zips)");

  if (fs.existsSync(distDir) && !explicitOutput) {
    for (const name of fs.readdirSync(distDir)) {
      const p = path.join(distDir, name);
      fs.rmSync(p, { recursive: true });
    }
  } else {
    fs.mkdirSync(distDir, { recursive: true });
  }

  execSync("npm run build", {
    cwd: popupSrcDir,
    stdio: "inherit",
    env: { ...process.env, VITE_OUT_DIR: distDir }
  });

  const useStaticBg = process.env.STATIC_BG === "1";
  const useCoreOnlyBg = process.env.CORE_ONLY_BG === "1";
  const useMinimalBg =
  process.env.MINIMAL_BG === "1" && !useStaticBg && !useCoreOnlyBg;
  if (useStaticBg) {
    console.log("Build: background STATIC (test brut)");
    fs.copyFileSync(
      path.join(rootDir, "background-static.js"),
      path.join(distDir, "background.js")
    );
  } else if (useCoreOnlyBg) {
    console.log("Build: background CORE ONLY (test)");
    esbuild.buildSync({
      entryPoints: [path.join(rootDir, "background-core-only.js")],
      bundle: true,
      format: "iife",
      platform: "browser",
      target: "es2020",
      outfile: path.join(distDir, "background.js")
    });
  } else {
    const bgEntry = path.join(rootDir, "background-src", "index.js");
    console.log("Build: background MODULAR (background-src/index.js)");

    const alias = {};
    try {
      const streamPath = require.resolve("stream-browserify");
      alias["stream"] = streamPath;
      alias["node:stream"] = streamPath;
    } catch (_) {}
    try {
      alias["@automerge/automerge"] = path.resolve(
        rootDir,
        "./automerge-async.js"
      );
    } catch (e) {
      console.warn("Could not alias @automerge/automerge", e);
    }

    const bgDefine = {};
    try {
      const envPath = path.join(rootDir, "popup-src", ".env");
      if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, "utf8");
        for (const line of envContent.split("\n")) {
          const m = line.match(/^([A-Z_]+)=(.+)$/);
          if (m) bgDefine[`process.env.${m[1]}`] = JSON.stringify(m[2].trim());
        }
        console.log("Background env:", Object.keys(bgDefine).join(", "));
      }
    } catch (_) {}

    let buildConfig = {};
    try {
      buildConfig = JSON.parse(fs.readFileSync(path.join(rootDir, "config.json"), "utf8"));
    } catch (_) {}
    const legacyContractAddress =
      process.env.LEGACY_CONTRACT_ADDRESS ||
      process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS ||
      buildConfig.legacyContractAddress ||
      "";
    const pimlicoProxyUrl =
      process.env.PIMLICO_PROXY_URL ||
      process.env.NEXT_PUBLIC_PIMLICO_PROXY_URL ||
      buildConfig.pimlicoProxyUrl ||
      "";
    if (legacyContractAddress) {
      bgDefine["process.env.LEGACY_CONTRACT_ADDRESS"] = JSON.stringify(legacyContractAddress);
      bgDefine["process.env.NEXT_PUBLIC_LEGACY_CONTRACT_ADDRESS"] = JSON.stringify(legacyContractAddress);
      bgDefine["process.env.EXPO_PUBLIC_LEGACY_CONTRACT_ADDRESS"] = JSON.stringify(legacyContractAddress);
    }
    if (pimlicoProxyUrl) {
      bgDefine["process.env.PIMLICO_PROXY_URL"] = JSON.stringify(pimlicoProxyUrl);
      bgDefine["process.env.NEXT_PUBLIC_PIMLICO_PROXY_URL"] = JSON.stringify(pimlicoProxyUrl);
      bgDefine["process.env.EXPO_PUBLIC_PIMLICO_PROXY_URL"] = JSON.stringify(pimlicoProxyUrl);
    }




    bgDefine["process.env.NODE_ENV"] = JSON.stringify(
      process.env.PROD_PACKAGE ? "production" : "development"
    );
    bgDefine["__DEV__"] = JSON.stringify(process.env.PROD_PACKAGE ? false : true);
    bgDefine["__DEMO__"] = JSON.stringify(process.env.VK_DEMO_BUILD === "1");

    const demoStubPlugin = {
      name: "demo-stub",
      setup(b) {
        b.onResolve({ filter: /demo-vault\.js$/ }, () => ({
          path: path.resolve(rootDir, "background-src/demo-vault-stub.js")
        }));
      }
    };

    const nobleDedupePlugin = {
      name: "noble-dedupe",
      setup(b) {
        b.onResolve({ filter: /^@noble\/(curves|ciphers|hashes)\// }, (args) => {
          if (!args.importer.includes(`${path.sep}packages${path.sep}legacy${path.sep}`)) return;
          try {
            return {
              path: require.resolve(args.path, { paths: [path.resolve(rootDir, "../../packages/core")] })
            };
          } catch {
            return;
          }
        });
      }
    };

    await esbuild.build({
      entryPoints: [bgEntry],
      bundle: !useMinimalBg,
      format: "iife",
      platform: "browser",
      target: "es2020",
      outfile: path.join(distDir, "background.js"),
      alias: Object.keys(alias).length ? alias : undefined,
      define: Object.keys(bgDefine).length ? bgDefine : undefined,
      plugins: process.env.VK_DEMO_BUILD === "1" ? [nobleDedupePlugin] : [demoStubPlugin, nobleDedupePlugin]
    });
  }


  const wasmBase64Src = path.join(
    rootDir,
    "../../packages/sync/node_modules/@automerge/automerge/dist/mjs/wasm_bindgen_output/web/automerge_wasm_bg_base64.js"
  );
  if (fs.existsSync(wasmBase64Src)) {

    const raw = fs.readFileSync(wasmBase64Src, "utf8");
    const match = raw.match(/"([A-Za-z0-9+/=]+)"/);
    if (match) {
      fs.writeFileSync(path.join(distDir, "automerge_wasm.b64"), match[1]);
      console.log("Extracted automerge WASM base64 blob → automerge_wasm.b64");
    } else {

      fs.copyFileSync(wasmBase64Src, path.join(distDir, "automerge_wasm.b64"));
      console.log(
        "Copied automerge WASM base64 blob → automerge_wasm.b64 (raw)"
      );
    }
  }



  try {
    const automergePkgDir = path.join(
      rootDir,
      "../../node_modules/@automerge/automerge"
    );
    const licenseNames = ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENCE"];
    const licPath = licenseNames.
    map((n) => safeJoin(automergePkgDir, n)).
    find((p) => fs.existsSync(p));
    if (licPath) {
      fs.copyFileSync(licPath, path.join(distDir, "automerge_wasm.LICENSE"));
      console.log("Copied @automerge/automerge LICENSE → automerge_wasm.LICENSE");
    }
  } catch (e) {
    console.warn("Could not copy automerge LICENSE:", e?.message);
  }



  try {
    const phishLic = path.join(rootDir, "data", "phishing-config.LICENSE");
    if (fs.existsSync(phishLic)) {
      fs.copyFileSync(phishLic, path.join(distDir, "phishing-config.LICENSE"));
      console.log("Copied phishing-config.LICENSE → dist");
    }
  } catch (err) {
    console.warn("Could not copy phishing-config.LICENSE:", err?.message);
  }








  try {
    const phishCfg = path.join(rootDir, "data", "phishing-config.json");
    if (fs.existsSync(phishCfg)) {
      fs.copyFileSync(phishCfg, path.join(distDir, "phishing-config.json"));
      console.log(
        "Copied data/phishing-config.json → dist/phishing-config.json (external, not inlined)"
      );
    } else {
      console.warn("Missing data/phishing-config.json — skipping copy");
    }
  } catch (err) {
    console.warn("Could not copy phishing-config.json:", err?.message);
  }


  const manifestFile = "manifest.json";
  const manifestPath = path.join(rootDir, manifestFile);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));



  if (!process.env.PROD_PACKAGE) {
    const base = manifest.version.split(".").slice(0, 2).join(".");
    let revision;
    try {
      revision = execSync("git rev-list --count HEAD", { cwd: rootDir }).
      toString().
      trim();
    } catch (_) {

      // Max 9 digits per version component — Date.now() in ms exceeds it.
      revision = String(Math.floor(Date.now() / 60000));
    }
    manifest.version = `${base}.${revision}`;
  }



  if (process.env.PROD_PACKAGE) {
    manifest.content_scripts = (manifest.content_scripts || []).filter(
      (cs) => !cs.js?.includes("debug-page-inject.js")
    );
    if (manifest.web_accessible_resources?.[0]?.resources) {
      manifest.web_accessible_resources[0].resources =
      manifest.web_accessible_resources[0].resources.filter(
        (r) => r !== "debug-page-inject.js"
      );
    }
  }
  fs.writeFileSync(
    path.join(distDir, "manifest.json"),
    JSON.stringify(manifest, null, 2)
  );


  const contentEntry = path.join(rootDir, "content-src", "main.ts");
  esbuild.buildSync({
    entryPoints: [contentEntry],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2020",
    outfile: path.join(distDir, "content.js"),
    external: ["chrome"],


    jsx: "automatic",



    define: {
      "process.env.NODE_ENV": JSON.stringify(
        process.env.PROD_PACKAGE ? "production" : "development"
      )
    }
  });
  console.log("Built content.js from content-src/main.ts");


  const webauthnEntry = path.join(
    rootDir,
    "content-src",
    "webauthn-page-script.ts"
  );
  if (fs.existsSync(webauthnEntry)) {
    esbuild.buildSync({
      entryPoints: [webauthnEntry],
      bundle: true,
      format: "iife",
      platform: "browser",
      target: "es2020",
      outfile: path.join(distDir, "webauthn-page-inject.js")
    });
    console.log("Built webauthn-page-inject.js (MAIN world)");
  }





  if (!process.env.PROD_PACKAGE) {
    const debugEntry = path.join(rootDir, "content-src", "debug-page-script.ts");
    if (fs.existsSync(debugEntry)) {
      esbuild.buildSync({
        entryPoints: [debugEntry],
        bundle: true,
        format: "iife",
        platform: "browser",
        target: "es2020",
        outfile: path.join(distDir, "debug-page-inject.js")
      });
      console.log("Built debug-page-inject.js (MAIN world, dev only)");
    }
  }


  const offscreenEntry = path.join(rootDir, "offscreen.ts");
  if (fs.existsSync(offscreenEntry)) {
    const offscreenOut = path.join(distDir, "offscreen.js");
    esbuild.buildSync({
      entryPoints: [offscreenEntry],
      bundle: true,
      format: "iife",
      platform: "browser",
      target: "es2022",
      outfile: offscreenOut,
      external: ["url", "path", "fs", "perf_hooks", "crypto", "os"]
    });
    const offscreenCode = fs.readFileSync(offscreenOut, "utf8");
    fs.writeFileSync(offscreenOut, stripRemoteOnnxWasmDefault(offscreenCode));
    console.log("Built offscreen.js (Readability + SLM engine; remote ONNX wasm default stripped)");
  }


  const offscreenHtml = path.join(rootDir, "offscreen.html");
  if (fs.existsSync(offscreenHtml)) {
    fs.copyFileSync(offscreenHtml, path.join(distDir, "offscreen.html"));
    console.log("Copied offscreen.html");
  }







  let pnpmOrtDist = "";
  try {
    const transformersReal = fs.realpathSync(
      path.join(rootDir, "node_modules", "@huggingface", "transformers")
    );
    pnpmOrtDist = path.join(
      path.dirname(transformersReal),
      "..",
      "onnxruntime-web",
      "dist"
    );
  } catch {}
  const ortCandidates = [
    pnpmOrtDist,

    path.join(rootDir, "node_modules", "onnxruntime-web", "dist"),

    path.join(rootDir, "..", "..", "node_modules", "onnxruntime-web", "dist"),

    path.join(
      rootDir,
      "..",
      "..",
      "node_modules",
      "@huggingface",
      "transformers",
      "node_modules",
      "onnxruntime-web",
      "dist"
    )].
  filter(Boolean).
  find((p) => {
    try {
      return fs.existsSync(safeJoin(p, "ort-wasm-simd-threaded.wasm"));
    } catch {
      return false;
    }
  });
  const ortOutDir = path.join(distDir, "ort");
  if (!fs.existsSync(ortOutDir)) fs.mkdirSync(ortOutDir, { recursive: true });
  if (!ortCandidates) {
    console.warn("[ort] onnxruntime-web dist not found — TOS ONNX will fall back to keyword");
  } else {
    // Copy every ort-wasm* artifact (jsep build included): ORT >= 1.23 loads
    // ort-wasm-simd-threaded.jsep.mjs even for the plain wasm EP.
    const ortFiles = fs.readdirSync(ortCandidates).filter((f) => /^ort-wasm-.*\.(wasm|mjs)$/.test(f));
    for (const f of ortFiles) {
      fs.copyFileSync(path.join(ortCandidates, f), path.join(ortOutDir, f));
    }
    if (!ortFiles.some((f) => f.includes("jsep"))) {
      console.warn("[ort] no jsep artifact in onnxruntime-web — TOS ONNX may fail to load its backend");
    }
  }
  console.log("Copied ONNX Runtime Web wasm → dist/ort/");


  let configJson = { vaultAppUrl: "https://app.vaultkeepr.xyz", siteUrl: "https://vaultkeepr.xyz" };
  try {
    configJson = {
      ...configJson,
      ...JSON.parse(fs.readFileSync(path.join(rootDir, "config.json"), "utf8"))
    };
  } catch (_) {}
  fs.writeFileSync(
    path.join(distDir, "config.json"),
    JSON.stringify(configJson, null, 2)
  );
  const vaultUrl = String(
    configJson.vaultAppUrl || "https://app.vaultkeepr.xyz"
  ).replace(/\/$/, "");
  const siteUrl = String(
    configJson.siteUrl || "https://vaultkeepr.xyz"
  ).replace(/\/$/, "");
  fs.writeFileSync(
    path.join(distDir, "config.js"),
    `/** Généré par build.js depuis config.json */\nwindow.VAULT_APP_URL = ${JSON.stringify(vaultUrl)};\nwindow.VAULT_SITE_URL = ${JSON.stringify(siteUrl)};\n`
  );

  const iconsDir = path.join(rootDir, "icons");
  const iconsDest = path.join(distDir, "icons");
  if (fs.existsSync(iconsDir)) {
    if (!fs.existsSync(iconsDest)) fs.mkdirSync(iconsDest, { recursive: true });
    for (const name of fs.readdirSync(iconsDir)) {
      fs.copyFileSync(path.join(iconsDir, name), path.join(iconsDest, name));
    }
  }




  try {
    const monorepoRoot = path.resolve(rootDir, "../..");
    const nmDir = path.join(monorepoRoot, "node_modules");
    const notices = ["VaultKeepR Browser Extension — Third-Party Notices", ""];
    notices.push("This extension bundles the following open-source libraries.");
    notices.push("Each entry lists the package name and its LICENSE file contents.");
    notices.push("");
    const licenseNames = ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENCE", "LICENCE.md"];
    const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } };
    let count = 0;
    if (fs.existsSync(nmDir)) {
      for (const pkgName of fs.readdirSync(nmDir)) {

        if (pkgName.startsWith("@")) {
          const scopeDir = path.join(nmDir, pkgName);
          if (!fs.statSync(scopeDir).isDirectory()) continue;
          for (const sub of fs.readdirSync(scopeDir)) {
            const pkgDir = path.join(scopeDir, sub);
            if (!fs.statSync(pkgDir).isDirectory()) continue;
            const fullName = `${pkgName}/${sub}`;
            const licPath = licenseNames.
            map((n) => safeJoin(pkgDir, n)).
            find(isFile);
            if (licPath) {
              notices.push(`── ${fullName} ────────────────────────────────`);
              notices.push(fs.readFileSync(licPath, "utf8").trim());
              notices.push("");
              count++;
            }
          }
          continue;
        }
        const pkgDir = path.join(nmDir, pkgName);
        if (!fs.statSync(pkgDir).isDirectory()) continue;
        const licPath = licenseNames.
        map((n) => safeJoin(pkgDir, n)).
        find(isFile);
        if (licPath) {
          notices.push(`── ${pkgName} ────────────────────────────────`);
          notices.push(fs.readFileSync(licPath, "utf8").trim());
          notices.push("");
          count++;
        }
      }
    }
    notices.push(`Total: ${count} packages with LICENSE files found.`);
    fs.writeFileSync(
      path.join(distDir, "THIRD_PARTY_NOTICES.txt"),
      notices.join("\n")
    );
    console.log(`Generated THIRD_PARTY_NOTICES.txt (${count} packages)`);
  } catch (e) {
    console.warn("License notice generation failed:", e?.message || e);
  }

  verifyDist(distDir, manifest);
  console.log("Verified dist: no remote code URL; declared permissions used");

  console.log(`Extension built to ${distDirName}/ (popup React)`);
  console.log(
    `Load apps/extension/${distDirName}/ as unpacked extension in Chrome`
  );
})();