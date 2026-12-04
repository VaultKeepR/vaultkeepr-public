#!/usr/bin/env node




const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const svgPath = path.join(root, "../web/public/logos/vaultkeepr-shield.svg");
const outPath = path.join(root, "assets/icon.png");

let sharp;
try {
  sharp = require("sharp");
} catch {
  console.error("Installez sharp : npm install --save-dev sharp");
  console.error("Puis relancez : node scripts/generate-app-icon.js");
  process.exit(1);
}

let svg = fs.readFileSync(svgPath, "utf8");

svg = svg.replace(/<!--[\s\S]*?-->/g, "").trim();
sharp(Buffer.from(svg)).
resize(1024, 1024).
png().
toFile(outPath).
then(() => console.log("Icône générée :", outPath)).
catch((e) => {
  console.error(e);
  process.exit(1);
});