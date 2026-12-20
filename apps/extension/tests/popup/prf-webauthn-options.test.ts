import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  buildAllowCredentials,
  buildPrfCreateOptions,
  buildPrfGetOptions,
  buildPrfSalt
} from "../../popup-src/src/lib/prfWebauthn";

const EXT_ID = "abcdefghijklmnopabcdefghijklmnop";

beforeEach(() => {
  (globalThis as any).chrome = { runtime: { id: EXT_ID } };
});

describe("PRF WebAuthn options", () => {
  it("unlock requests the canonical extension RP ID and does not filter transports", () => {
    const options = buildPrfGetOptions({
      allowCredentials: buildAllowCredentials([
        { credentialId: "AQID" },
        { credentialId: "BAUG" }
      ]),
      prfSalt: buildPrfSalt()
    });

    expect(options.publicKey).not.toHaveProperty("rpId");
    expect((options.publicKey as any)?.hints).toEqual(["client-device"]);
    expect(options.publicKey?.userVerification).toBe("required");
    expect(options.publicKey?.allowCredentials).toHaveLength(2);
    for (const descriptor of options.publicKey?.allowCredentials ?? []) {
      expect(descriptor).not.toHaveProperty("transports");
    }
    expect(options.publicKey?.extensions?.prf).toBeTruthy();
  });

  it("enrollment creates a discoverable platform passkey on the extension RP ID", () => {
    const options = buildPrfCreateOptions({
      userId: new TextEncoder().encode("vk-test-device".padEnd(16, "0")),
      userName: "vk-test-device",
      prfSalt: buildPrfSalt()
    });

    expect(options.publicKey?.rp?.id).toBeUndefined();
    expect(options.publicKey?.authenticatorSelection).toEqual({
      authenticatorAttachment: "platform",
      userVerification: "required",
      residentKey: "required"
    });
    expect(options.publicKey?.extensions?.prf).toBeTruthy();
  });

  it("keeps the RP ID unset even when the extension runtime id is unavailable", () => {
    (globalThis as any).chrome = {};
    const options = buildPrfGetOptions({ prfSalt: buildPrfSalt() });
    expect(options.publicKey).not.toHaveProperty("rpId");
  });

  it("all PRF credential callsites use the shared options instead of internal-only transports", () => {
    const files = [
      "popup-src/src/hooks/usePrfUnlock.ts",
      "popup-src/src/components/locked/UnlockScreen.tsx",
      "popup-src/src/components/locked/CreateVaultScreen.tsx",
      "popup-src/src/components/SettingsView.tsx",
      "popup-src/src/components/PairSendQrCode.tsx",
      "popup-src/src/lib/enrollPrf.ts"
    ];
    for (const file of files) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(source, file).not.toContain('transports: ["internal" as const]');
      expect(source, file).not.toContain('transports: ["internal"]');
      expect(source, file).toContain("buildPrf");
    }
  });
});
