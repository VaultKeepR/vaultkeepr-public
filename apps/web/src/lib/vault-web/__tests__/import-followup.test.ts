import { describe, expect, it } from "vitest";
import { importVault } from "../../../app/vault/screens/importHelpers";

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

describe("web import follow-up — Keeper attachments and Proton Pass custom fields", () => {
  it("reports Keeper attachments as skipped instead of silently dropping them", async () => {
    const result = await importVault("keeper-json", KEEPER_JSON);
    expect(result.entries).toHaveLength(2);
    expect(result.skipped).toHaveLength(2);
    expect(result.skipped[0].type).toBe("attachment");
    expect(result.skipped[0].reason).toContain("recovery-codes.txt");
    expect(result.entries[0].customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Account Number", value: "123456" })
    ]));
  });

  it("keeps Proton Pass extra and section fields on web imports", async () => {
    const result = await importVault("protonpass", PROTON_JSON);
    expect(result.entries).toHaveLength(5);
    const login = result.entries.find((entry) => entry.title === "GitHub Login")!;
    expect(login.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "hidden field", value: "hidden field content", type: "hidden" }),
      expect.objectContaining({ name: "second 2fa secret", value: "JBSWY3DPEHPK3PXP", type: "hidden" })
    ]));
    const custom = result.entries.find((entry) => entry.title === "Custom Item")!;
    expect(custom.customFields).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Account number", value: "123456789" }),
      expect.objectContaining({ name: "SectionField", value: "section value" })
    ]));
  });
});
