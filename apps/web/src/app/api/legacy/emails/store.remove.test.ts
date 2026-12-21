import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

let reg: typeof import("./store");

beforeAll(async () => {
  process.env.VAULT_CID_STORE_DIR = mkdtempSync(join(tmpdir(), "legacy-emails-"));
  reg = await import("./store");
});

describe("removeNotificationEmail (minimisation après notification)", () => {
  it("retire seulement l'adresse ciblée, pour le bon propriétaire", () => {
    const owner = "0x1111111111111111111111111111111111111111";
    const other = "0x2222222222222222222222222222222222222222";
    reg.registerNotificationEmail(owner, "a@example.org");
    reg.registerNotificationEmail(owner, "b@example.org");
    reg.registerNotificationEmail(other, "a@example.org");
    reg.removeNotificationEmail(owner, "A@example.org"); // casse ignorée
    expect(reg.getNotificationEmails(owner)).toEqual(["b@example.org"]);
    expect(reg.getNotificationEmails(other)).toEqual(["a@example.org"]);
  });

  it("supprime la liste quand elle devient vide, et ne fait rien si l'adresse est absente", () => {
    const owner = "0x3333333333333333333333333333333333333333";
    reg.registerNotificationEmail(owner, "c@example.org");
    reg.removeNotificationEmail(owner, "absent@example.org");
    expect(reg.getNotificationEmails(owner)).toEqual(["c@example.org"]);
    reg.removeNotificationEmail(owner, "c@example.org");
    expect(reg.getNotificationEmails(owner)).toEqual([]);
  });
});
