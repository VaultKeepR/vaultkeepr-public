import { describe, it, expect } from "vitest";
import { importVaultText } from "./import";
import { importKeeperJson } from "./import-keeper";

const KEEPER_JSON = String.raw`{
  "shared_folders": [
    { "path": "Team\\Ops" }
  ],
  "records": [
    {
      "title": "Bank",
      "$type": "login",
      "login": "bankuser",
      "password": "bankpass",
      "login_url": "https://bank.example.test",
      "notes": "bank note",
      "custom_fields": {
        "Account Number": "123456",
        "$oneTimeCode": "otpauth://totp/Bank:bankuser?secret=JBSWY3DPEHPK3PXP&issuer=Bank&algorithm=SHA1&digits=6&period=30"
      },
      "folders": [
        { "folder": "Finance" },
        { "shared_folder": "Team\\Ops", "can_edit": true, "can_share": false }
      ],
      "attachments": [
        { "file_uid": "file-uid-1", "name": "recovery-codes.txt", "mime": "text/plain" }
      ]
    },
    {
      "title": "Bank recovery codes",
      "$type": "login",
      "login": "recovery-user",
      "password": "recovery-pass",
      "login_url": "https://recovery.example.test",
      "notes": "",
      "custom_fields": {
        "$fileRef:Codes": ["file-uid-2"]
      },
      "folders": [{ "folder": "Finance" }]
    }
  ]
}`;

const PROTON_JSON = `{
  "version": "1.21.2",
  "userId": "user-example",
  "encrypted": false,
  "vaults": {
    "vault-personal": {
      "name": "Personal",
      "description": "Personal vault",
      "items": [
        {
          "data": {
            "metadata": { "name": "GitHub Login", "note": "My login secure note.", "itemUuid": "item-login" },
            "extraFields": [
              { "fieldName": "non-hidden field", "type": "text", "data": { "content": "non-hidden field content" } },
              { "fieldName": "hidden field", "type": "hidden", "data": { "content": "hidden field content" } },
              { "fieldName": "second 2fa secret", "type": "totp", "data": { "totpUri": "JBSWY3DPEHPK3PXP" } }
            ],
            "type": "login",
            "content": {
              "itemEmail": "email@example.test",
              "itemUsername": "Username",
              "password": "Password",
              "urls": ["https://github.com", "https://gist.github.com"],
              "totpUri": "otpauth://totp/GitHub:Username?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA1&digits=6&period=30"
            }
          }
        },
        {
          "data": {
            "metadata": { "name": "My Secure Note", "note": "Secure note contents.", "itemUuid": "item-note" },
            "type": "note",
            "extraFields": [
              { "fieldName": "note text field", "type": "text", "data": { "content": "note text value" } },
              { "fieldName": "note hidden field", "type": "hidden", "data": { "content": "note hidden value" } }
            ],
            "content": {}
          }
        },
        {
          "data": {
            "metadata": { "name": "Test Card", "note": "Credit Card Note", "itemUuid": "item-card" },
            "type": "creditCard",
            "extraFields": [
              { "fieldName": "card text field", "type": "text", "data": { "content": "card text value" } },
              { "fieldName": "card hidden field", "type": "hidden", "data": { "content": "card hidden value" } }
            ],
            "content": {
              "cardholderName": "Test name",
              "number": "4111111111111111",
              "verificationNumber": "333",
              "expirationDate": "2025-01",
              "pin": "1234"
            }
          }
        },
        {
          "data": {
            "metadata": { "name": "Identity", "note": "", "itemUuid": "item-identity" },
            "type": "identity",
            "extraFields": [
              { "fieldName": "TestExtra", "type": "text", "data": { "content": "Extra" } }
            ],
            "content": {
              "firstName": "Alice",
              "lastName": "Martin",
              "email": "alice@example.test",
              "extraPersonalDetails": [
                { "fieldName": "TestPersonal", "type": "text", "data": { "content": "Personal" } }
              ],
              "extraSections": [
                {
                  "sectionName": "TestSection",
                  "sectionFields": [
                    { "fieldName": "SecretSection", "type": "hidden", "data": { "content": "Section secret" } }
                  ]
                }
              ]
            }
          }
        },
        {
          "data": {
            "metadata": { "name": "Custom Item", "note": "custom item note", "itemUuid": "item-custom" },
            "type": "custom",
            "extraFields": [
              { "fieldName": "Account number", "type": "text", "data": { "content": "123456789" } },
              { "fieldName": "PIN", "type": "hidden", "data": { "content": "0000" } }
            ],
            "content": {
              "sections": [
                {
                  "sectionName": "Extra section",
                  "sectionFields": [
                    { "fieldName": "SectionField", "type": "text", "data": { "content": "section value" } }
                  ]
                }
              ]
            }
          }
        }
      ]
    }
  }
}`;

describe("Keeper JSON attachments — explicit skipped reporting", () => {
  it("keeps the entries and reports every Keeper attachment that cannot be stored", async () => {
    const result = await importVaultText(KEEPER_JSON);
    expect(result.vault.entries).toHaveLength(2);
    expect(result.skipped).toHaveLength(2);
    expect(result.skipped?.every((item) => item.type === "attachment" && item.source === "keeper-json")).toBe(true);
    expect(result.skipped?.[0].reason).toContain("recovery-codes.txt");
    expect(result.skipped?.[0].reason).toContain("not imported");
    expect(result.skipped?.[0].reason).toContain("cannot store entry attachments");
    expect(result.skipped?.[1].reason).toContain("Codes");
    expect(JSON.stringify(result.vault.entries)).not.toContain("$fileRef: Codes");
  });

  it("returns no skipped attachment when the record has none", () => {
    const skipped: {source: string;type: string;name: string;reason: string;}[] = [];
    const vault = importKeeperJson(JSON.stringify({ records: [{ title: "Plain", login: "u", password: "p", login_url: "https://example.test" }] }), skipped);
    expect(vault.entries).toHaveLength(1);
    expect(skipped).toHaveLength(0);
  });
});

describe("Proton Pass JSON extra/custom fields", () => {
  it("preserves extraFields, sections, card PIN and custom-item fields", async () => {
    const { vault } = await importVaultText(PROTON_JSON);
    expect(vault.entries).toHaveLength(5);

    const login = vault.entries.find((entry) => entry.title === "GitHub Login")!;
    expect(login).toBeDefined();
    expect(login.totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(login.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "non-hidden field", value: "non-hidden field content", type: "text" }),
      expect.objectContaining({ name: "hidden field", value: "hidden field content", type: "hidden" }),
      expect.objectContaining({ name: "second 2fa secret", value: "JBSWY3DPEHPK3PXP", type: "hidden" })
    ]));

    const note = vault.entries.find((entry) => entry.title === "My Secure Note")!;
    expect(note.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "note text field", value: "note text value", type: "text" }),
      expect.objectContaining({ name: "note hidden field", value: "note hidden value", type: "hidden" })
    ]));

    const card = vault.entries.find((entry) => entry.title === "Test Card")!;
    expect(card.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "card text field", value: "card text value", type: "text" }),
      expect.objectContaining({ name: "card hidden field", value: "card hidden value", type: "hidden" }),
      expect.objectContaining({ name: "PIN", value: "1234", type: "hidden" })
    ]));

    const identity = vault.entries.find((entry) => entry.username === "Alice Martin")!;
    expect(identity.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "TestExtra", value: "Extra", type: "text" }),
      expect.objectContaining({ name: "TestPersonal", value: "Personal", type: "text" }),
      expect.objectContaining({ name: "SecretSection", value: "Section secret", type: "hidden" })
    ]));

    const custom = vault.entries.find((entry) => entry.title === "Custom Item")!;
    expect(custom.folder).toBe("notes");
    expect(custom.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Account number", value: "123456789", type: "text" }),
      expect.objectContaining({ name: "PIN", value: "0000", type: "hidden" }),
      expect.objectContaining({ name: "SectionField", value: "section value", type: "text" })
    ]));
  });
});
