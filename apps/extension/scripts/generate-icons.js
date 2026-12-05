#!/usr/bin/env node




const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const svgPath = path.join(root, "icons/shield.svg");
const iconsDir = path.join(root, "icons");
const sizes = [16, 48, 128];

// Garde-fou : la taille doit être un entier et le chemin final rester dans icons/.
function iconFile(size) {
  if (!Number.isInteger(size) || size < 1 || size > 4096) {
    throw new Error(`Taille d'icône invalide : ${size}`);
  }
  const p = path.resolve(iconsDir, `icon${size}.png`); // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal
  const rel = path.relative(iconsDir, p);
  if (rel === "" || rel === ".." || rel.startsWith(".." + path.sep)) {
    throw new Error(`Chemin d'icône hors du dossier icons : ${p}`);
  }
  return p;
}

function allPngsExist() {
  return sizes.every((size) =>
  fs.existsSync(iconFile(size))
  );
}

function iconsUpToDate() {
  if (!fs.existsSync(svgPath)) return false;
  const svgMtime = fs.statSync(svgPath).mtimeMs;
  return sizes.every((size) => {
    const p = iconFile(size);
    if (!fs.existsSync(p)) return false;
    return fs.statSync(p).mtimeMs >= svgMtime;
  });
}



if (process.env.CI === "true" && allPngsExist()) {
  console.log(
    "CI : icônes PNG versionnées utilisées, pas de régénération (sharp non requis)."
  );
  process.exit(0);
}

if (iconsUpToDate()) {
  console.log(
    "Icônes PNG déjà à jour (shield.svg), pas de régénération (sharp non requis)."
  );
  process.exit(0);
}

let sharp;
try {
  sharp = require("sharp");
} catch {
  console.error("Installez sharp : npm install --save-dev sharp");
  process.exit(1);
}

// Comments in the SVG source are left to sharp: stripping them with a
// regex is what CodeQL reports as incomplete multi-character sanitization.
const svg = fs.readFileSync(svgPath, "utf8");

Promise.all(
  sizes.map((size) =>
  sharp(Buffer.from(svg)).
  resize(size, size).
  png().
  toFile(iconFile(size))
  )
).
then(() => console.log("Icônes extension générées :", sizes.map((s) => `icon${s}.png`).join(", "))).
catch((e) => {
  console.error(e);
  process.exit(1);
});