import { describe, it, expect } from "vitest";
import { importVaultText } from "./import";
import { importKeeperJson } from "./import-keeper";
import { importBitwardenJson } from "./import";

const KEEPER_SCHEMA_SAMPLE = {
  shared_folders: [
    { path: "Team\\Shared" },
    { path: "Empty Shared Folder" }
  ],
  records: [
    {
      title: "Bank",
      login: "bankuser",
      password: "bankpass",
      login_url: "https://bank.example.test",
      notes: "bank note",
      custom_fields: {
        PIN: "1234",
        "Recovery Codes": "alpha beta"
      },
      folders: [
        { folder: "Finance" },
        { shared_folder: "Team\\Shared", can_edit: true, can_share: false }
      ]
    },
    {
      title: "Portal",
      login: "portaluser",
      password: "portalpass",
      login_url: "https://portal.example.test",
      notes: "",
      custom_fields: {
        "$oneTimeCode":
          "otpauth://totp/Example:portaluser?secret=JBSWY3DPEHPK3PXP&issuer=Example&algorithm=SHA256&digits=6&period=30"
      },
      folders: [{ folder: "My Websites\\Online" }]
    },
    {
      title: "Shared only",
      login: "shareduser",
      password: "sharedpass",
      login_url: "https://shared.example.test",
      notes: "shared note",
      custom_fields: {
        "Favorite Food": "Cheetos"
      },
      folders: [
        { shared_folder: "Team\\Shared", folder: "Subfolder" }
      ]
    },
    {
      title: "Private nested",
      login: "privateuser",
      password: "privatepass",
      login_url: "https://private.example.test",
      notes: "",
      custom_fields: {},
      folders: [{ folder: "Business" }]
    }
  ]
};

function entryText(value: unknown): string {
  return JSON.stringify(value);
}

describe("Keeper JSON official schema — no silent loss", () => {
  it("keeps custom fields, folders and nested $oneTimeCode TOTP", () => {
    const vault = importKeeperJson(JSON.stringify(KEEPER_SCHEMA_SAMPLE));
    expect(vault.entries).toHaveLength(4);

    const bank = vault.entries.find((entry) => entry.title === "Bank")!;
    expect(bank.folder).toBe("Finance");
    expect(bank.customFields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "PIN", value: "1234" }),
        expect.objectContaining({ name: "Recovery Codes", value: "alpha beta" })
      ])
    );
    expect(entryText(bank)).toContain("Team\\\\Shared");

    const portal = vault.entries.find((entry) => entry.title === "Portal")!;
    expect(portal.folder).toBe("My Websites\\Online");
    expect(portal.totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(portal.totpAlgorithm).toBe("SHA-256");
    expect(portal.customFields ?? []).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "$oneTimeCode" })])
    );

    const shared = vault.entries.find((entry) => entry.title === "Shared only")!;
    expect(entryText(shared)).toContain("Team\\\\Shared");
    expect(entryText(shared)).toContain("Subfolder");
    expect(shared.customFields).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "Favorite Food", value: "Cheetos" })])
    );

    const nested = vault.entries.find((entry) => entry.title === "Private nested")!;
    expect(nested.folder).toBe("Business");

    for (const entry of vault.entries) {
      expect(entry.folder).not.toBe("identifiants");
    }
    expect(vault.folders).toEqual(
      expect.arrayContaining(["Team\\Shared", "Empty Shared Folder", "Finance", "My Websites\\Online", "Business"])
    );
  });

  it("returns the same lossless records through importVaultText", async () => {
    const result = await importVaultText(JSON.stringify(KEEPER_SCHEMA_SAMPLE));
    expect(result.skipped ?? []).toHaveLength(0);
    expect(result.vault.entries).toHaveLength(4);
    expect(result.vault.entries.find((entry) => entry.title === "Portal")?.totpSecret).toBe(
      "JBSWY3DPEHPK3PXP"
    );
    expect(result.vault.entries.find((entry) => entry.title === "Bank")?.customFields?.length).toBeGreaterThanOrEqual(2);
  });
});

const BITWARDEN_SCHEMA_SAMPLE = {
  encrypted: false,
  folders: [
    { id: "folder-work", name: "Work" },
    { id: "folder-personal", name: "Personal" }
  ],
  items: [
    {
      type: 1,
      name: "Example",
      folderId: "folder-work",
      notes: "login note",
      fields: [{ name: "PIN", value: "1234", type: 1 }],
      login: {
        username: "user",
        password: "pass",
        urls: [{ uri: "https://example.test" }],
        totp: "otpauth://totp/Example:user?secret=JBSWY3DPEHPK3PXP&issuer=Example"
      }
    },
    {
      type: 3,
      name: "Visa",
      folderId: "folder-personal",
      card: {
        cardholderName: "Alice",
        number: "4111111111111111",
        expMonth: "05",
        expYear: "2028",
        code: "123"
      }
    },
    {
      type: 4,
      name: "Alice",
      folderId: "folder-work",
      identity: {
        firstName: "Alice",
        lastName: "Martin",
        email: "alice@example.test"
      }
    },
    {
      type: 2,
      name: "Wifi",
      folderId: "folder-personal",
      secureNote: { type: 0 },
      notes: "wifi note"
    },
    {
      type: 4,
      name: "",
      folderId: null,
      identity: {
        title: "",
        firstName: "",
        middleName: "",
        lastName: "",
        address1: "",
        address2: null,
        address3: null,
        city: "",
        state: "",
        postalCode: "",
        country: "",
        company: "",
        email: "",
        phone: "",
        ssn: "",
        username: "",
        passportNumber: "",
        licenseNumber: ""
      }
    },
    {
      type: 3,
      name: "",
      folderId: null,
      card: {
        cardholderName: "",
        brand: null,
        number: "",
        expMonth: "",
        expYear: "",
        code: ""
      }
    }
  ]
};

describe("Bitwarden JSON official schema — folderId preservation", () => {
  it("resolves folderId for every item type and skips empty templates", () => {
    const vault = importBitwardenJson(JSON.stringify(BITWARDEN_SCHEMA_SAMPLE));
    expect(vault.entries).toHaveLength(4);

    const login = vault.entries.find((entry) => entry.title === "Example")!;
    expect(login.folder).toBe("identifiants");
    expect(login.customGroup).toBe("Work");
    expect(login.customFields).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: "PIN", value: "1234", type: "hidden" })])
    );
    expect(login.totpSecret).toBe("JBSWY3DPEHPK3PXP");

    const card = vault.entries.find((entry) => entry.title === "Visa")!;
    expect(card.folder).toBe("cartes");
    expect(card.customGroup).toBe("Personal");

    const identity = vault.entries.find((entry) => entry.title === "Alice")!;
    expect(identity.folder).toBe("identites");
    expect(identity.customGroup).toBe("Work");

    const note = vault.entries.find((entry) => entry.title === "Wifi")!;
    expect(note.folder).toBe("notes");
    expect(note.customGroup).toBe("Personal");
  });

  it("ignores unknown folderId and keeps legacy exports working", () => {
    const vault = importBitwardenJson(
      JSON.stringify({
        encrypted: false,
        items: [
          {
            login: {
              uris: [{ uri: "https://legacy.example.test" }],
              username: "legacy",
              password: "pass"
            }
          },
          {
            login: {
              uris: [{ uri: "https://unknown.example.test" }],
              username: "unknown",
              password: "pass"
            },
            folderId: "missing-folder"
          }
        ]
      })
    );
    expect(vault.entries).toHaveLength(2);
    expect(vault.entries[0].folder).toBe("identifiants");
    expect(vault.entries[0].customGroup).toBeUndefined();
    expect(vault.entries[1].customGroup).toBeUndefined();
  });
});
