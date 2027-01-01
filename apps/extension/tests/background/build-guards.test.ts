import { describe, it, expect } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ORT_REQUIRED_ARTIFACTS,
  PERMISSION_USAGE,
  findRemoteCodeUrls,
  stripRemoteOnnxWasmDefault,
  verifyDist,
} from "../../scripts/build-guards.js";

const REMOTE_ONNX_ASSIGNMENT =
  'ONNX_ENV.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/@huggingface/transformers@${_env_js__WEBPACK_IMPORTED_MODULE_0__.env.version}/dist/`;';

function makeValidDist(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "vk-dist-guard-"));
  writeFileSync(path.join(dir, "background.js"), 'chrome.storage.local.get("vault");');
  writeFileSync(path.join(dir, "offscreen.js"), 'wasmPaths = "/ort/";');
  mkdirSync(path.join(dir, "ort"));
  for (const artifact of ORT_REQUIRED_ARTIFACTS) {
    writeFileSync(path.join(dir, "ort", artifact), "");
  }
  return dir;
}

describe("build guards — @huggingface/transformers wasmPaths strip", () => {
  it("remplace le défaut CDN par le chemin local /ort/", () => {
    const out = stripRemoteOnnxWasmDefault(`if (x) {\n  ${REMOTE_ONNX_ASSIGNMENT}\n}`);
    expect(out).toContain('ONNX_ENV.wasm.wasmPaths = "/ort/";');
    expect(out).not.toContain("cdn.jsdelivr.net");
    expect(findRemoteCodeUrls(out)).toEqual([]);
  });

  it("échoue si le motif disparaît après mise à jour de la dépendance", () => {
    expect(() => stripRemoteOnnxWasmDefault("const nothing = true;")).toThrow(/Expected exactly one/);
  });

  it("échoue si une autre URL de code distante reste dans le bundle", () => {
    const code = `${REMOTE_ONNX_ASSIGNMENT}\nconst loader = "https://evil.example/loader.js";`;
    expect(() => stripRemoteOnnxWasmDefault(code)).toThrow(/Remote code URL left/);
  });
});

describe("build guards — URL de code distante", () => {
  it("détecte un CDN ou un script/wasm distant", () => {
    expect(findRemoteCodeUrls("https://cdn.jsdelivr.net/npm/pkg/dist/")).toEqual([
      "https://cdn.jsdelivr.net/npm/pkg/dist/",
    ]);
    expect(findRemoteCodeUrls('fetch("https://evil.example/a.wasm")')).toEqual([
      "https://evil.example/a.wasm",
    ]);
  });

  it("laisse les poids de modèle et les liens ordinaires", () => {
    const text = [
      "https://app.vaultkeepr.xyz/models/tos-risk/model_quantized.onnx",
      "https://vaultkeepr.xyz/premium",
    ].join(" ");
    expect(findRemoteCodeUrls(text)).toEqual([]);
  });
});

describe("build guards — permissions du manifeste", () => {
  const manifest = JSON.parse(
    readFileSync(path.resolve(process.cwd(), "manifest.json"), "utf8")
  ) as {
    version: string;
    version_name?: string;
    permissions: string[];
    host_permissions: string[];
  };

  it("versionne 1.8.15.1 avec version_name 1.8.15", () => {
    expect(manifest.version).toBe("1.8.15.1");
    expect(manifest.version_name).toBe("1.8.15");
  });

  it("retire notifications et laisse chaque permission déclarée couverte", () => {
    expect(manifest.permissions).not.toContain("notifications");
    const usage = PERMISSION_USAGE as Record<string, RegExp>;
    for (const permission of manifest.permissions) {
      expect(usage[permission], permission).toBeDefined();
    }
  });

  it("retire la host_permission apex vaultkeepr.xyz inutilisée par le réseau", () => {
    expect(manifest.host_permissions).not.toContain("https://vaultkeepr.xyz/*");
  });

  it("verifyDist échoue sur une permission déclarée sans usage (notifications)", () => {
    const dir = makeValidDist();
    try {
      expect(() =>
        verifyDist(dir, { permissions: ["storage", "notifications"] })
      ).toThrow(/notifications/);
      expect(verifyDist(dir, { permissions: ["storage"] })).toEqual({
        files: 6,
        permissions: 1,
      });
      writeFileSync(path.join(dir, "offscreen.js"), "import('https://cdn.jsdelivr.net/x.js');");
      expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(/Remote code URL/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("verifyDist échoue si offscreen.js manque (fail closed)", () => {
    const dir = makeValidDist();
    try {
      rmSync(path.join(dir, "offscreen.js"));
      expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(
        /Missing offscreen\.js/
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each(ORT_REQUIRED_ARTIFACTS)(
    "verifyDist exige l'artefact ORT local %s",
    (artifact) => {
      const dir = makeValidDist();
      try {
        rmSync(path.join(dir, "ort", artifact));
        expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(
          `Missing local ONNX Runtime artifact: dist/ort/${artifact}`
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  );

  it("verifyDist refuse un offscreen.js qui n'est pas un fichier régulier", () => {
    const dir = makeValidDist();
    try {
      rmSync(path.join(dir, "offscreen.js"));
      mkdirSync(path.join(dir, "offscreen.js"));
      expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(
        /Missing offscreen\.js/
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("verifyDist refuse un artefact ORT qui n'est pas un fichier régulier", () => {
    const dir = makeValidDist();
    try {
      const target = path.join(dir, "ort", ORT_REQUIRED_ARTIFACTS[0]);
      rmSync(target);
      mkdirSync(target);
      expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(
        `Missing local ONNX Runtime artifact: dist/ort/${ORT_REQUIRED_ARTIFACTS[0]}`
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("verifyDist refuse les deux artefacts jsep seuls", () => {
    const dir = makeValidDist();
    try {
      rmSync(path.join(dir, "ort", "ort-wasm-simd-threaded.mjs"));
      rmSync(path.join(dir, "ort", "ort-wasm-simd-threaded.wasm"));
      expect(() => verifyDist(dir, { permissions: ["storage"] })).toThrow(
        /Missing local ONNX Runtime artifact: dist\/ort\/ort-wasm-simd-threaded\.mjs/
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
