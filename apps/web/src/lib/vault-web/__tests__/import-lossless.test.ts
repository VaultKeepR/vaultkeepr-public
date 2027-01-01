import { describe, expect, it } from "vitest";
import { importVault } from "../../../app/vault/screens/importHelpers";

const KEEPER_SCHEMA = JSON.stringify({
  shared_folders: [{ path: "Team\\Shared" }, { path: "Empty Shared" }],
  records: [
    {
      title: "Bank",
      login: "bankuser",
      password: "bankpass",
      login_url: "https://bank.example.test",
      notes: "bank note",
      custom_fields: { PIN: "1234", "$oneTimeCode": "otpauth://totp/Example?secret=JBSWY3DPEHPK3PXP&issuer=Example" },
      folders: [{ folder: "Finance" }, { shared_folder: "Team\\Shared" }]
    }
  ]
});

const BITWARDEN_SCHEMA = JSON.stringify({
  encrypted: false,
  folders: [{ id: "f-work", name: "Work" }],
  items: [
    {
      type: 1,
      name: "Example",
      folderId: "f-work",
      login: { username: "user", password: "pass", uris: [{ uri: "https://example.test" }] }
    },
    {
      type: 3,
      name: "Visa",
      folderId: "f-work",
      card: { cardholderName: "Alice", number: "4111111111111111", expMonth: "05", expYear: "2028", code: "123" }
    }
  ]
});

describe("web import — Keeper and Bitwarden folder preservation", () => {
  it("keeps Keeper custom fields, nested TOTP, folders and empty shared folders", async () => {
    const parsed = await importVault("keeper-json", KEEPER_SCHEMA);
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.entries[0].folder).toBe("Finance");
    expect(parsed.entries[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(parsed.entries[0].customFields).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "PIN", value: "1234" })])
    );
    expect(parsed.entries[0].notes).toContain("Team\\Shared");
    expect(parsed.folders).toEqual(expect.arrayContaining(["Finance", "Team\\Shared", "Empty Shared"]));
  });

  it("maps Bitwarden folderId to web folders while keeping item categories", async () => {
    const parsed = await importVault("bitwarden", BITWARDEN_SCHEMA);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0].folder).toBe("identifiants");
    expect(parsed.entries[0].customGroup).toBe("Work");
    expect(parsed.folders).toEqual(expect.arrayContaining(["Work"]));
    expect(parsed.entries.find((entry) => entry.title === "Example")!.folder).toBe("identifiants");
    expect(parsed.entries.find((entry) => entry.title === "Example")!.customGroup).toBe("Work");
    expect(parsed.entries.find((entry) => entry.title === "Visa")!.folder).toBe("cartes");
    expect(parsed.entries.find((entry) => entry.title === "Visa")!.customGroup).toBe("Work");
  });
});
