import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, "");
  return {
    plugins: [react()],
    define: {


      "process.env.PIMLICO_API_KEY": JSON.stringify(env.PIMLICO_API_KEY || ""),
      "process.env.CID_REGISTRY_ADDRESS": JSON.stringify(env.CID_REGISTRY_ADDRESS || ""),
      "process.env.PIMLICO_PROXY_URL": JSON.stringify(env.PIMLICO_PROXY_URL || ""),
      "process.env.NEXT_PUBLIC_PIMLICO_API_KEY": JSON.stringify(env.PIMLICO_API_KEY || ""),
      "process.env.NEXT_PUBLIC_CID_REGISTRY_ADDRESS": JSON.stringify(env.CID_REGISTRY_ADDRESS || ""),
      "process.env.NEXT_PUBLIC_PIMLICO_PROXY_URL": JSON.stringify(env.PIMLICO_PROXY_URL || ""),
      "process.env.EXPO_PUBLIC_PIMLICO_API_KEY": JSON.stringify(env.PIMLICO_API_KEY || ""),
      "process.env.EXPO_PUBLIC_CID_REGISTRY_ADDRESS": JSON.stringify(env.CID_REGISTRY_ADDRESS || ""),
      "process.env.EXPO_PUBLIC_PIMLICO_PROXY_URL": JSON.stringify(env.PIMLICO_PROXY_URL || "")
    },
    root: __dirname,
    resolve: {
      alias: {
        "config.js": path.resolve(__dirname, "../config.js"),
        "@noble/hashes/argon2.js": path.resolve(__dirname, "../../../packages/core/node_modules/@noble/hashes/argon2.js"),
        "@noble/curves/secp256k1.js": path.resolve(__dirname, "../../../packages/core/node_modules/@noble/curves/secp256k1.js"),
        "@noble/curves/nist.js": path.resolve(__dirname, "../../../packages/core/node_modules/@noble/curves/nist.js"),
        "@vaultkeepr/i18n": path.resolve(__dirname, "../../../packages/i18n/src/index.ts"),
        "@automerge/automerge": path.resolve(__dirname, "../automerge-async.js")
      }
    },
    build: {
      outDir: path.resolve(__dirname, process.env.VITE_OUT_DIR || "../dist"),
      emptyOutDir: true,




      chunkSizeWarningLimit: 2500,
      rollupOptions: {
        input: path.resolve(__dirname, "popup.html"),
        output: {
          entryFileNames: "assets/popup-[name]-[hash].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash].[ext]",
          manualChunks: (id) => {
            if (id.includes("node_modules/react/") || id.includes("node_modules/react-dom/")) return "vendor";
            if (id.includes("node_modules/framer-motion/")) return "motion";
            if (id.includes("node_modules/lucide-react/")) return "icons";
            if (id.includes("node_modules/qrcode/")) return "qrcode";
            if (id.includes("node_modules/@automerge/automerge/")) return "automerge";
            if (id.includes("node_modules/ethers/")) return "ethers";
            if (id.includes("@zxcvbn-ts/core")) return "zxcvbn-core";
            if (id.includes("@zxcvbn-ts/language-common")) return "zxcvbn-dict";
            if (id.includes("@zxcvbn-ts/language-en") || id.includes("@zxcvbn-ts/language-fr")) return "zxcvbn-lang";
            if (id.includes("@vaultkeepr/core") || id.includes("node_modules/openpgp/")) return "core";
            if (id.includes("@vaultkeepr/sync")) return "sync";
          }
        }
      },
      minify: true,
      sourcemap: false,
      target: "esnext"
    },
    base: "./"
  };
});