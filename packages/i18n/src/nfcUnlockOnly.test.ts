import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { resolve } from "path";
import { en } from "./translations";
import { fr } from "./fr";

const root = resolve(import.meta.dirname, "../../..");

function read(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf-8");
}

function collectStrings(
  value: unknown,
  path: string,
  out: { path: string; text: string }[] = []
): { path: string; text: string }[] {
  if (typeof value === "string") {
    out.push({ path, text: value });
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      collectStrings(child, `${path}.${key}`, out);
    }
  }
  return out;
}

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) {
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry) && !/\.test\./.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const NFC_TERM = /\b(nfc|ntag\d*|puce)\b/i;
const BACKUP_TERM =
  /\b(backup|backups|recovery|restore|restores|restored|sauvegarde|sauvegardes|sauvegarder|r[ée]cup[ée]ration|r[ée]cup[ée]rer|restaurer|restauration)\b/i;
const NEGATION =
  /\b(not|never|cannot|can't|no|does not|do not|isn't|is not)\b|n'est pas|ne |pas |jamais|aucune?|sans /i;

describe("NFC unlock-only wording", () => {
  it("states in EN and FR that the NFC chip only unlocks on this device and is not a backup", () => {
    expect(en.nfcSetup.deviceOnlyNotice).toMatch(/NFC chip only unlocks your vault on this device/i);
    expect(en.nfcSetup.deviceOnlyNotice).toMatch(/does not back up or restore/i);
    expect(fr.nfcSetup.deviceOnlyNotice).toMatch(/puce NFC sert uniquement à déverrouiller votre coffre sur cet appareil/i);
    expect(fr.nfcSetup.deviceOnlyNotice).toMatch(/ne sauvegarde pas.*ne permet pas de le restaurer/i);
  });

  it("never presents NFC as backup, recovery or restore in EN/FR i18n without an explicit negation", () => {
    for (const [locale, dictionary] of [
      ["en", en],
      ["fr", fr]
    ] as const) {
      for (const entry of collectStrings(dictionary, locale)) {
        const text = entry.text;
        if (NFC_TERM.test(text) && BACKUP_TERM.test(text)) {
          expect(
            NEGATION.test(text),
            `${entry.path} must not present NFC as backup/recovery: ${text}`
          ).toBe(true);
        }
      }
    }
  });

  it("renders the device-only notice on both mobile NFC setup screens", () => {
    for (const relPath of [
      "apps/ios/src/screens/NfcSetupScreen.tsx",
      "apps/android/src/screens/NfcSetupScreen.tsx"
    ]) {
      const src = read(relPath);
      expect(src).toContain('t("nfcSetup.deviceOnlyNotice")');
      expect(src).not.toMatch(BACKUP_TERM);
    }
  });

  it("keeps the existing mobile NFC unlock flow and its honest missing-key error", () => {
    for (const relPath of [
      "apps/ios/src/components/lock/LockUnlock.tsx",
      "apps/android/src/components/lock/LockUnlock.tsx"
    ]) {
      const src = read(relPath);
      expect(src).toContain("handleNfcConnect");
      expect(src).toContain("readNfcSeed");
      expect(src).toContain("decryptNfcPayload");
      expect(src).toContain('t("unlock.nfcDeviceSecretMissing")');
      expect(src).toContain('t("unlock.nfcUnlockBtn")');
    }
  });

  it("keeps the iOS NFC permission copy honest", () => {
    for (const relPath of ["apps/ios/app.json"]) {
      const src = read(relPath);
      expect(src).toContain("déverrouiller votre coffre sur cet appareil");
      expect(src).toContain("ne sauvegarde pas le coffre");
      expect(src).not.toContain("clé cryptographique matérielle");
    }
  });

  it("has no NFC backup/recovery claim in the extension UI sources", () => {
    for (const relDir of [
      "apps/extension/popup-src/src",
      "apps/extension/content-src"
    ]) {
      for (const file of collectSourceFiles(resolve(root, relDir))) {
        const content = readFileSync(file, "utf-8");
        for (const line of content.split(/\r?\n/)) {
          if (NFC_TERM.test(line) && BACKUP_TERM.test(line)) {
            expect(
              NEGATION.test(line),
              `${file} must not present NFC as backup/recovery: ${line}`
            ).toBe(true);
          }
        }
      }
    }
  });
});
