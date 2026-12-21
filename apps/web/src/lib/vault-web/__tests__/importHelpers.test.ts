// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { zipSync, strToU8 } from "fflate";
import { createRoot, type Root } from "react-dom/client";
import {
  createEmptyVault,
  createEntry,
  createExportPayload,
  importEncryptedVault,
  isEncryptedExport,
  type Vault,
  type VaultEntry
} from "@vaultkeepr/core";
import { ToastProvider } from "@vaultkeepr/ui";
import { VaultContext, type VaultContextValue } from "../VaultProvider";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { DataSection } from "../../../app/vault/screens/DataSection";
import {
  ImportParseError,
  detectFormat,
  importVault,
  previewImport
} from "../../../app/vault/screens/importHelpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LASTPASS_CSV = "url,username,password,totp,extra,name,grouping,fav\nhttps://example.com,user,pass,,extra,Example,Work,0\n";
const DASHLANE_CSV = "title,url,username,password,note,category,otpSecret\nExample,https://example.com,user,pass,note,,JBSWY3DPEHPK3PXP\n";
const ROBOFORM_CSV = "Name,Url,Login,Password,Note,Folder,Rf_Note\nExample,https://example.com,user,pass,note,,\n";
const KEEPER_CSV = "folder,title,login,password,login_url,notes,custom_fields\nFinance,Bank,bankuser,bankpass,https://bank.com,my bank,\n";
const ENPASS_CSV = "Title,URL,Username,Password,Notes,Category,TOTP\nExample,https://example.com,user,pass,note,Login,\n";
const GENERIC_CSV = "url,username,password\nhttps://example.com,user,pass\n";
const KP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<KeePassFile>
  <Root>
    <Group>
      <Entry>
        <String><Key>Title</Key><Value>GitHub Login</Value></String>
        <String><Key>UserName</Key><Value>alice</Value></String>
        <String><Key>Password</Key><Value>super-secret</Value></String>
        <String><Key>URL</Key><Value>https://github.com</Value></String>
      </Entry>
    </Group>
  </Root>
</KeePassFile>`;
const DASHLANE_JSON = JSON.stringify({
  AUTHENTIFIANT: [
    { title: "MySite", login: "user@example.com", password: "secret123", url: "https://example.com", note: "extra info", otpSecret: "JBSWY3DPEHPK3PXP", category: "" }
  ]
});
const KEEPER_JSON = JSON.stringify({
  records: [
    { title: "Bank", login: "bankuser", password: "bankpass", login_url: "https://bank.com", notes: "my bank", folder: "Finance", totp: "JBSWY3DPEHPK3PXP", custom_fields: '[{"name":"PIN","value":"1234"}]' }
  ]
});
const ENPASS_JSON = JSON.stringify({
  items: [
    {
      category: "login",
      title: "Example",
      note: "some note",
      fields: [
        { label: "URL", value: "https://example.com", type: "url" },
        { label: "Username", value: "user" },
        { label: "Password", value: "pass" }
      ]
    }
  ]
});
const PROTONPASS_JSON = JSON.stringify({
  vaults: {
    Default: {
      name: "Default",
      items: [
        { type: "login", data: { content: { itemUsername: "user", password: "pass", urls: ["https://example.com"] }, metadata: { name: "Example" } } }
      ]
    }
  }
});
const BITWARDEN_JSON = JSON.stringify({
  encrypted: false,
  items: [{ type: 1, name: "Example", login: { username: "user", password: "pass", uris: [{ uri: "https://example.com" }] } }]
});
const PIF_LINE = JSON.stringify({
  typeName: "webforms.WebForm",
  location: "https://example.com",
  secureContents: { fields: [{ designation: "username", value: "user" }, { designation: "password", value: "pass" }] }
});

const textBytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const PUX_ATTRIBUTES = JSON.stringify({
  version: 3,
  description: "1Password Unencrypted Export"
});
const PUX_DATA = JSON.stringify({
  accounts: [
    {
      attrs: { accountName: "Acme Lab", email: "alice@example.test" },
      vaults: [
        {
          attrs: { name: "Personal", type: "P" },
          items: [
            {
              uuid: "item-login",
              state: "active",
              categoryUuid: "001",
              details: {
                loginFields: [
                  { id: "username", name: "username", fieldType: "T", designation: "username", value: "alice" },
                  { id: "password", name: "password", fieldType: "P", designation: "password", value: "gh-fixture-P@ss" }
                ],
                notesPlain: "2FA enabled",
                sections: [{ title: "Security", fields: [{ title: "PIN", value: { concealed: "4821" } }] }]
              },
              overview: { title: "GitHub", url: "https://github.com", urls: [{ label: "website", url: "https://github.com" }] }
            },
            {
              uuid: "item-archived",
              state: "archived",
              categoryUuid: "001",
              details: { loginFields: [{ id: "username", designation: "username", value: "legacy" }] },
              overview: { title: "Old intranet" }
            }
          ]
        }
      ]
    }
  ]
});

/** Spec-conforming archive: `export.attributes` + `export.data`. */
function puxZip(members: Record<string, string> = {
  "export.attributes": PUX_ATTRIBUTES,
  "export.data": PUX_DATA
}): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, content] of Object.entries(members)) entries[name] = strToU8(content);
  return zipSync(entries);
}

function detectBytes(name: string, content: string): ReturnType<typeof detectFormat> {
  return detectFormat(name, textBytes(content));
}

function buildVault(entries: VaultEntry[]): Vault {
  return { ...createEmptyVault(), entries };
}

function sampleEntry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  const base = createEntry({ url: "https://example.com", username: "user", password: "pass", ...overrides });
  return { ...base, ...overrides };
}

describe("detectFormat", () => {
  it("detects a 1pux archive from its documented export.data member", () => {
    expect(detectFormat("export.1pux", puxZip())).toBe("1pux");
  });

  it("still detects the legacy export.unencrypted.json member", () => {
    const legacy = zipSync({ "export.unencrypted.json": strToU8(PUX_DATA) });
    expect(detectFormat("export.1pux", legacy)).toBe("1pux");
  });

  it("flags a ZIP of .1pif files instead of calling it 1pux", () => {
    const zipped = zipSync({ "export.1pif": strToU8(PIF_LINE) });
    expect(detectFormat("export.1pif.zip", zipped)).toBe("1password-pif-zip");
  });

  it("does not label an unrelated ZIP as 1pux", () => {
    const archive = zipSync({ "notes.txt": strToU8("hello") });
    expect(detectFormat("backup.zip", archive)).toBeNull();
    expect(detectFormat("export.1pux", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x0a, 0x00, 0x00, 0x00]))).toBeNull();
  });

  it("returns null for bytes without the 1pux magic", () => {
    expect(detectFormat("export.1pux", textBytes("hello"))).toBeNull();
    expect(detectFormat("blob.bin", new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it("detects KeePass XML", () => {
    expect(detectBytes("keepass.xml", KP_XML)).toBe("keepass-xml");
  });

  it("detects a 1Password PIF text export", () => {
    expect(detectBytes("export.1pif", PIF_LINE)).toBe("1password-pif");
  });

  it("detects LastPass CSV via the grouping header", () => {
    expect(detectBytes("lastpass.csv", LASTPASS_CSV)).toBe("lastpass");
  });

  it("detects Dashlane CSV via the otpSecret header", () => {
    expect(detectBytes("dashlane.csv", DASHLANE_CSV)).toBe("dashlane-csv");
  });

  it("detects Dashlane JSON via AUTHENTIFIANT", () => {
    expect(detectBytes("dashlane.json", DASHLANE_JSON)).toBe("dashlane-json");
  });

  it("detects RoboForm CSV via the rf_note header", () => {
    expect(detectBytes("roboform.csv", ROBOFORM_CSV)).toBe("roboform");
  });

  it("detects Keeper CSV via login_url and custom_fields headers", () => {
    expect(detectBytes("keeper.csv", KEEPER_CSV)).toBe("keeper-csv");
  });

  it("detects Keeper JSON via records", () => {
    expect(detectBytes("keeper.json", KEEPER_JSON)).toBe("keeper-json");
  });

  it("detects Enpass CSV via Title and Category headers", () => {
    expect(detectBytes("enpass.csv", ENPASS_CSV)).toBe("enpass-csv");
  });

  it("does not confuse a generic CSV with Enpass (case-sensitive headers)", () => {
    expect(detectBytes("generic.csv", GENERIC_CSV)).toBe("csv");
  });

  it("detects Enpass JSON via items and rejects Keeper JSON precedence", () => {
    expect(detectBytes("enpass.json", ENPASS_JSON)).toBe("enpass-json");
    expect(detectBytes("keeper.json", KEEPER_JSON)).toBe("keeper-json");
  });

  it("detects Proton Pass JSON via vaults", () => {
    expect(detectBytes("proton.json", PROTONPASS_JSON)).toBe("protonpass");
  });

  it("detects Bitwarden only for its own JSON shape, and csv by file extension", () => {
    expect(detectBytes("vault.json", BITWARDEN_JSON)).toBe("bitwarden");
    expect(detectBytes("anything.csv", GENERIC_CSV)).toBe("csv");
    expect(detectBytes("random.json", JSON.stringify({ hello: "world" }))).toBeNull();
  });

  it("detects a plain VaultKeepR payload via its entries array", () => {
    const payload = createExportPayload(buildVault([sampleEntry()]));
    expect(detectBytes("vaultkeepr-export-plain-2026-09-12.json", payload)).toBe("vk-payload");
  });

  it("detects encrypted .vkenc exports as vk-encrypted", () => {
    const encrypted = JSON.stringify({ format: "vault-keeper-encrypted", salt: "aa", nonce: "bb", ciphertext: "cc" });
    expect(detectBytes("vaultkeepr-export-2026-09-12.vkenc", encrypted)).toBe("vk-encrypted");
    expect(detectBytes("readme.txt", "not an export at all")).toBeNull();
  });

  it("strips a UTF-8 BOM before detection", () => {
    expect(detectBytes("lastpass.csv", "\ufeff" + LASTPASS_CSV)).toBe("lastpass");
  });
});

describe("importVault", () => {
  it("parses a LastPass CSV into entries and derived folders", async () => {
    const result = await importVault("lastpass", LASTPASS_CSV);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].url).toBe("https://example.com");
    expect(result.entries[0].folder).toBe("Work");
    expect(result.folders).toEqual(["Work"]);
  });

  it("parses Keeper JSON with custom fields and totp", async () => {
    const result = await importVault("keeper-json", KEEPER_JSON);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(result.entries[0].customFields).toHaveLength(1);
    expect(result.folders).toEqual(["Finance"]);
  });

  it("parses Dashlane JSON", async () => {
    const result = await importVault("dashlane-json", DASHLANE_JSON);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].username).toBe("user@example.com");
    expect(result.entries[0].totpSecret).toBe("JBSWY3DPEHPK3PXP");
  });

  it("imports a documented-layout 1PUX and reports archived items as skipped", async () => {
    const result = await importVault("1pux", puxZip());
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].username).toBe("alice");
    expect(result.entries[0].password).toBe("gh-fixture-P@ss");
    expect(result.entries[0].url).toBe("https://github.com");
    expect(result.entries[0].customFields?.[0]).toMatchObject({ name: "PIN", value: "4821", type: "hidden" });
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].name).toBe("Old intranet");
  });

  it("reports a missing 1PUX payload with a precise reason", async () => {
    const attributesOnly = zipSync({ "export.attributes": strToU8(PUX_ATTRIBUTES) });
    try {
      await importVault("1pux", attributesOnly);
      expect.fail("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ImportParseError);
      expect((e as ImportParseError).reason).toBe("1pux-missing-data");
    }
  });

  it("refuses a zipped .1pif with a dedicated reason", async () => {
    try {
      await importVault("1password-pif-zip", zipSync({ "export.1pif": strToU8(PIF_LINE) }));
      expect.fail("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ImportParseError);
      expect((e as ImportParseError).reason).toBe("pif-zip");
    }
  });

  it("parses bytes for the 1pux format only", async () => {
    await expect(importVault("1pux", textBytes("not a zip"))).rejects.toThrow(ImportParseError);
    await expect(importVault("1pux", "not a zip")).rejects.toThrow(ImportParseError);
  });

  it("wraps parser failures in a typed ImportParseError carrying the format", async () => {
    try {
      await importVault("dashlane-json", "{not json");
      expect.fail("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ImportParseError);
      expect((e as ImportParseError).format).toBe("dashlane-json");
    }
  });

  it("round-trips a plain VaultKeepR payload", async () => {
    const source = buildVault([sampleEntry()]);
    const payload = createExportPayload(source);
    const result = await importVault("vk-payload", payload);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].username).toBe("user");
    expect(result.entries[0].password).toBe("pass");
  });

  it("imports a generic CSV detected by file extension", async () => {
    const result = await importVault("csv", GENERIC_CSV);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].url).toBe("https://example.com");
  });
});

describe("previewImport", () => {
  it("counts new entries and duplicates by id and fingerprint", () => {
    const current = buildVault([sampleEntry({ id: "existing-1" })]);
    const imported = buildVault([
      sampleEntry({ id: "existing-1", password: "other" }),
      sampleEntry({ id: "imported-1" }),
      sampleEntry({ id: "imported-2", url: "https://Other.net", username: "u2", password: "p2" })
    ]);
    expect(previewImport(current, imported)).toEqual({ newCount: 1, dupCount: 2 });
  });

  it("normalizes urls and case like core fingerprints", () => {
    const current = buildVault([sampleEntry({ id: "existing-1", url: "https://GitHub.com", username: "Me@Test.COM" })]);
    const imported = buildVault([sampleEntry({ id: "imported-1", url: "http://www.github.com/", username: "me@test.com" })]);
    expect(previewImport(current, imported)).toEqual({ newCount: 0, dupCount: 1 });
  });

  it("counts duplicates inside the imported file itself once per remaining copy", () => {
    const current = buildVault([]);
    const imported = buildVault([
      sampleEntry({ id: "a" }),
      sampleEntry({ id: "b" }),
      sampleEntry({ id: "c", url: "https://other.net", username: "u", password: "p" })
    ]);
    expect(previewImport(current, imported)).toEqual({ newCount: 2, dupCount: 1 });
  });
});

describe("DataSection", () => {
  let downloads: string[];
  let blobs: Blob[];
  let container: HTMLDivElement;
  let root: Root | null = null;

  function textFile(name: string, content: string): File {
  const bytes = new TextEncoder().encode(content);
  return {
    name,
    arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer
  } as unknown as File;
}

function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

function unlockedContext(vault: Vault, masterKey: Uint8Array | null = new Uint8Array(32).fill(7)): VaultContextValue {
    return {
      state: { status: "unlocked", vault, error: null, hasStoredVault: true },
      masterKey,
      storeKind: "memory",
      syncState: { status: "idle", syncedAt: null, error: null },
      createWithPassword: vi.fn(async () => {}),
      createWithPrf: vi.fn(async () => {}),
      startPairing: vi.fn(),
      cancelPairing: vi.fn(),
      consumePairResult: vi.fn(async () => {}),
      unlockWithPassword: vi.fn(async () => {}),
      unlockWithPrf: vi.fn(async () => {}),
      lock: vi.fn(),
      saveVault: vi.fn(async (_next: Vault) => {}),
      syncNow: vi.fn(async () => {})
    } as unknown as VaultContextValue;
  }

  function mount(ctx: VaultContextValue): { container: HTMLDivElement; ctx: VaultContextValue } {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        React.createElement(
          VaultContext.Provider,
          { value: ctx },
          React.createElement(
            ToastProvider,
            null,
            React.createElement(VaultLocaleProvider, null, React.createElement(DataSection))
          )
        )
      );
    });
    return { container, ctx };
  }

  function q(testId: string): Element | null {
    return container.querySelector(`[data-testid="${testId}"]`);
  }

  function click(testId: string): void {
    const el = q(testId) as HTMLButtonElement | null;
    if (!el) throw new Error(`missing element ${testId}`);
    act(() => {
      el.click();
    });
  }

  function setInputFiles(testId: string, file: File): void {
    const input = q(testId) as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    act(() => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function typeInto(testId: string, value: string): void {
    const input = q(testId) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    act(() => {
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  beforeEach(() => {
    downloads = [];
    blobs = [];
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: (obj: Blob | MediaSource): string => {
        blobs.push(obj as Blob);
        return "blob:mock-url";
      }
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: () => {}
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
    }
    container?.remove();
    root = null;
    const urlCtor = URL as unknown as { createObjectURL?: unknown; revokeObjectURL?: unknown };
    delete urlCtor.createObjectURL;
    delete urlCtor.revokeObjectURL;
    vi.restoreAllMocks();
  });

  it("renders nothing when the vault is locked or the master key is absent", () => {
    mount(unlockedContext(buildVault([]), null));
    expect(q("settings-export-encrypted")).toBeNull();
    expect(q("settings-export-plain")).toBeNull();
    expect(q("settings-import-input")).toBeNull();
  });

  it("exports a password-protected .vkenc that imports with the password on any device", async () => {
    const vault = buildVault([sampleEntry({ id: "e1", password: "s3cret" })]);
    mount(unlockedContext(vault));
    click("settings-export-encrypted");
    await act(async () => {});
    expect(q("settings-export-enc-pwd")).not.toBeNull();
    expect(downloads).toHaveLength(0);
    typeInto("settings-export-enc-pwd", "portable-pass-123");
    typeInto("settings-export-enc-pwd2", "portable-pass-123");
    click("settings-export-enc-download");
    await act(async () => {});
    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toMatch(/^vaultkeepr-export-\d{4}-\d{2}-\d{2}\.vkenc$/);
    const payloadText = await blobText(blobs[0]);
    expect(isEncryptedExport(payloadText)).toBe(true);
    const result = await importEncryptedVault(payloadText, "portable-pass-123");
    expect(result.vault.entries).toHaveLength(1);
    expect(result.vault.entries[0].password).toBe("s3cret");
  }, 120000);

  it("gates the plain export behind a dialog confirmation and an EXPORT re-type", async () => {
    const vault = buildVault([sampleEntry({ id: "e1" })]);
    const ctx = mount(unlockedContext(vault)).ctx;
    click("settings-export-plain");
    expect(q("settings-export-plain-continue")).not.toBeNull();
    const dialogCancel = container.querySelector<HTMLButtonElement>('[role="dialog"] button');
    expect(dialogCancel).not.toBeNull();
    act(() => {
      dialogCancel!.click();
    });
    expect(q("settings-export-plain-confirm")).toBeNull();

    click("settings-export-plain");
    click("settings-export-plain-continue");
    const gate = q("settings-export-plain-confirm") as HTMLInputElement;
    expect(gate).not.toBeNull();
    typeInto("settings-export-plain-confirm", "export");
    expect((q("settings-export-plain-download") as HTMLButtonElement).disabled).toBe(true);
    typeInto("settings-export-plain-confirm", "EXPORT");
    expect((q("settings-export-plain-download") as HTMLButtonElement).disabled).toBe(false);
    click("settings-export-plain-download");
    await act(async () => {});
    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toMatch(/^vaultkeepr-export-plain-\d{4}-\d{2}-\d{2}\.json$/);
    const exported = JSON.parse(await blobText(blobs[0])) as { entries: VaultEntry[] };
    expect(exported.entries).toHaveLength(1);
    expect(exported.entries[0].password).toBe("pass");
    expect(q("settings-export-plain-confirm")).toBeNull();
    expect(container.textContent).toContain("downloaded");
    expect(ctx.saveVault).not.toHaveBeenCalled();
  });

  it("imports a detected file after preview and confirm, merging into the vault", async () => {
    const vault = buildVault([sampleEntry({ id: "local-1", url: "https://keep.me", username: "me", password: "mine" })]);
    const ctx = mount(unlockedContext(vault)).ctx;
    setInputFiles("settings-import-input", textFile("lastpass.csv", LASTPASS_CSV));
    await act(async () => {});
    const preview = q("settings-import-preview");
    expect(preview).not.toBeNull();
    expect(preview!.textContent).toContain("1");
    expect(preview!.textContent).toContain("0");
    click("settings-import-confirm");
    await act(async () => {});
    const saved = (ctx.saveVault as ReturnType<typeof vi.fn>).mock.calls[0][0] as Vault;
    expect(saved.entries).toHaveLength(2);
    expect(saved.entries[1].url).toBe("https://example.com");
    expect(saved.entries[1].folder).toBe("Work");
    expect(q("settings-import-preview")).toBeNull();
    expect(container.textContent).toContain("1");
  });

  it("reports duplicates in the preview for already present entries", async () => {
    const vault = buildVault([sampleEntry({ id: "local-1" })]);
    const ctx = mount(unlockedContext(vault)).ctx;
    setInputFiles("settings-import-input", textFile("same.csv", GENERIC_CSV));
    await act(async () => {});
    expect(q("settings-import-preview")!.textContent).toContain("0");
    click("settings-import-confirm");
    await act(async () => {});
    const saved = (ctx.saveVault as ReturnType<typeof vi.fn>).mock.calls[0][0] as Vault;
    expect(saved.entries).toHaveLength(1);
  });

  it("imports a spec-conforming 1PUX from Settings with preview, skipped notice and persistence", async () => {
    const vault = buildVault([sampleEntry({ id: "local-1", url: "https://keep.me", username: "me", password: "mine" })]);
    const ctx = mount(unlockedContext(vault)).ctx;
    const zip = puxZip();
    setInputFiles("settings-import-input", {
      name: "export.1pux",
      arrayBuffer: async () => zip.slice().buffer as ArrayBuffer
    } as unknown as File);
    await act(async () => {});
    expect(q("settings-import-preview")).not.toBeNull();
    expect(q("settings-import-preview")!.textContent).toContain("1pux");
    expect(q("settings-import-skipped")!.textContent).toMatch(/not imported/i);
    expect(q("settings-import-skipped")!.textContent).toContain("Old intranet");
    click("settings-import-confirm");
    await act(async () => {});
    const saved = (ctx.saveVault as ReturnType<typeof vi.fn>).mock.calls[0][0] as Vault;
    expect(saved.entries).toHaveLength(2);
    const imported = saved.entries.find((e) => e.url === "https://github.com");
    expect(imported).toBeDefined();
    expect(imported!.username).toBe("alice");
    expect(imported!.password).toBe("gh-fixture-P@ss");
  });

  it("explains a zipped .1pif instead of a misleading parse failure", async () => {
    const ctx = mount(unlockedContext(buildVault([]))).ctx;
    const zip = zipSync({ "export.1pif": strToU8(PIF_LINE) });
    setInputFiles("settings-import-input", {
      name: "export.1pif.zip",
      arrayBuffer: async () => zip.slice().buffer as ArrayBuffer
    } as unknown as File);
    await act(async () => {});
    expect(q("settings-import-preview")).toBeNull();
    expect(container.textContent).toMatch(/unzip it/i);
    expect(ctx.saveVault).not.toHaveBeenCalled();
  });

  it("rejects unknown formats and empty imports with typed errors and no preview", async () => {
    const ctx = mount(unlockedContext(buildVault([]))).ctx;
    setInputFiles("settings-import-input", textFile("blob.bin", "garbage bytes"));
    await act(async () => {});
    expect(q("settings-import-preview")).toBeNull();
    expect(container.textContent).toMatch(/unrecognized/i);
    setInputFiles("settings-import-input", textFile("empty.csv", "url,username,password\n"));
    await act(async () => {});
    expect(q("settings-import-preview")).toBeNull();
    expect(container.textContent).toMatch(/no entries/i);
    expect(ctx.saveVault).not.toHaveBeenCalled();
  });
});