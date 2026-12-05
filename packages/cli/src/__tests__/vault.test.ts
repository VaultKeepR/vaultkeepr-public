import { describe, expect, it } from "vitest";
import { buildEntry, entryKind, filterByKind, findEntry } from "../entries";
import { loadLocalVault, saveLocalVault } from "../vault-store";
import { runAdd, runDelete, runEdit, runGet, runList } from "../commands";
import { entry, fakeIdentity, fakeTransport, fakeVault, captureIO, tempPaths } from "./helpers";
import { saveIdentity } from "../identity";

async function preparedVault() {
  const paths = await tempPaths();
  const identity = fakeIdentity();
  await saveIdentity(paths.identityPath, identity);
  const vault = fakeVault([
    entry({ id: "aaaaaaaa-1111", title: "GitHub", username: "alice", password: "gh-secret" }),
    Object.assign(
      entry({
        id: "bbbbbbbb-2222",
        title: "Stripe API",
        password: "sk_live_secret",
        url: "https://api.stripe.com",
        username: ""
      }),
      { type: "api" }
    ),
    Object.assign(
      entry({ id: "cccccccc-3333", title: "Seed Ledger", password: "twelve words secret" }),
      { type: "seed" }
    )
  ]);
  await saveLocalVault(paths.vaultPath, identity, { vault, base: null }, 1);
  return { paths, identity };
}

describe("entry model", () => {
  it("builds the dedicated API key entry: label, value, optional service URL and note", () => {
    const built = buildEntry("api", {
      title: "OpenRouter",
      password: "sk-or-secret",
      url: "https://openrouter.ai",
      notes: "usage perso"
    });
    expect(entryKind(built)).toBe("api");
    expect(built.username).toBe("");
    expect(built.password).toBe("sk-or-secret");
    expect(built.url).toBe("https://openrouter.ai");
    expect(built.notes).toBe("usage perso");
    expect(built.folder).toBe("identifiants");
  });

  it("refuses an API entry without a value", () => {
    expect(() => buildEntry("api", { title: "No value" })).toThrow(/Value is required/);
  });

  it("refuses a passkey entry (created from the phone only)", () => {
    expect(() => buildEntry("passkey", { title: "x" })).toThrow(/passkeys/);
  });

  it("filters by kind and finds an entry by id prefix, label or ambiguity", () => {
    const login = entry({ id: "login-1", title: "Mail" });
    const api = { ...entry({ id: "api-1", title: "API" }), type: "api" };
    const seed = { ...entry({ id: "seed-1", title: "Seed" }), type: "seed" };
    const all = [login, api, seed];

    expect(filterByKind(all, "api")).toHaveLength(1);
    expect(filterByKind(all, "seed")).toHaveLength(1);
    expect(filterByKind(all, "card")).toHaveLength(0);

    expect(findEntry(all, "api-1").entry.id).toBe("api-1");
    expect(findEntry(all, "Mail").entry.id).toBe("login-1");
    expect(() => findEntry(all, "nothing")).toThrow(/no entry matches/);
    expect(() => findEntry([entry({ id: "dup1", title: "Same" }), entry({ id: "dup2", title: "Same" })], "Same")).toThrow(
      /matches 2 entries/,
    );
  });

  it("round-trips the local vault through its sealed file", async () => {
    const { paths, identity } = await preparedVault();
    const stored = await loadLocalVault(paths.vaultPath, identity);
    expect(stored?.vault.entries).toHaveLength(3);
    expect(stored?.vault.entries.some((item) => item.password === "gh-secret")).toBe(true);
  });
});

describe("vault commands", () => {
  it("lists entries and never prints a value", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runList({ paths, io, transport: fakeTransport(), offline: true, colors: false });
    expect(code).toBe(0);
    const text = io.outText.join("");
    expect(text).toContain("GitHub");
    expect(text).toContain("Stripe API");
    expect(text).not.toContain("gh-secret");
    expect(text).not.toContain("sk_live_secret");
  });

  it("filters the list on --kind api", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runList({ paths, io, kind: "api", transport: fakeTransport(), offline: true, colors: false });
    expect(code).toBe(0);
    const text = io.outText.join("");
    expect(text).toContain("Stripe API");
    expect(text).not.toContain("GitHub");
  });

  it("emits list JSON without secrets", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    await runList({ paths, io, json: true, transport: fakeTransport(), offline: true });
    const parsed = JSON.parse(io.outText.join("")) as Array<Record<string, string>>;
    expect(parsed).toHaveLength(3);
    expect(parsed.map((item) => item.kind)).toContain("api");
    for (const item of parsed) expect(item.password).toBeUndefined();
  });

  it("copies the value by default and reveals it with --reveal", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    let copied = "";
    const code = await runGet({
      paths,
      io,
      query: "GitHub",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      copy: async (text) => {
        copied = text;
        return { ok: true, bin: "xclip" };
      }
    });
    expect(code).toBe(0);
    expect(copied).toBe("gh-secret");
    expect(io.outText.join("")).toContain("clipboard");
    expect(io.outText.join("")).not.toContain("gh-secret");

    const revealIo = captureIO();
    await runGet({ paths, io: revealIo, query: "GitHub", reveal: true, transport: fakeTransport(), offline: true });
    expect(revealIo.outText.join("")).toContain("gh-secret");
  });

  it("fails with exit 1 when no clipboard writer works", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runGet({
      paths,
      io,
      query: "GitHub",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      copy: async () => ({ ok: false })
    });
    expect(code).toBe(1);
    expect(io.errText.join("")).toContain("clipboard");
  });

  it("adds an API entry through the form and publishes it", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const transport = fakeTransport();
    const answers = ["OpenRouter", "sk-or-secret", "https://openrouter.ai", ""];
    const asked: string[] = [];
    const code = await runAdd({
      paths,
      io,
      kind: "api",
      transport,
      colors: false,
      askFn: async (question) => {
        asked.push(question);
        const answer = answers.shift();
        return answer ?? "";
      }
    });
    expect(code).toBe(0);
    expect(asked.join("")).toContain("Value");
    expect(io.outText.join("")).toContain("OpenRouter added");
    expect(transport.state.uploaded).toHaveLength(1);

    const stored = await loadLocalVault(paths.vaultPath, fakeIdentity());
    const created = stored?.vault.entries.find((item) => item.title === "OpenRouter");
    expect(created?.password).toBe("sk-or-secret");
    expect(entryKind(created!)).toBe("api");
  });

  it("refuses a non-TTY secret prompt when the field was not provided and stdin is empty", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runAdd({
      paths,
      io,
      kind: "login",
      fields: { title: "Mail" },
      transport: fakeTransport(),
      offline: true,
      colors: false,
      askFn: async () => {
        throw new Error("stdin fermé");
      }
    });
    expect(code).toBe(1);
    expect(io.errText.join("")).toContain("stdin fermé");
  });

  it("edits an entry from the current values, keeps the secret and republishes", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const transport = fakeTransport();
    const asked: string[] = [];
    // Login form: Libellé, URL, Identifiant, Mot de passe. Empty answer keeps.
    const answers = ["GitHub renamed", "", "", ""];
    const code = await runEdit({
      paths,
      io,
      query: "GitHub",
      transport,
      colors: false,
      askFn: async (question, options) => {
        asked.push(question);
        if (options?.secret) {
          expect(question).not.toContain("gh-secret");
        }
        const answer = answers.shift();
        return answer ?? "";
      }
    });
    expect(code).toBe(0);
    // Pre-filled prompt shows the current label, never the password value.
    expect(asked[0]).toContain("[GitHub]");
    expect(asked.join("")).not.toContain("gh-secret");
    expect(asked.join("")).toContain("[conservée]");
    expect(transport.state.uploaded).toHaveLength(1);

    const stored = await loadLocalVault(paths.vaultPath, fakeIdentity());
    const edited = stored?.vault.entries.find((item) => item.id === "aaaaaaaa-1111");
    expect(edited?.title).toBe("GitHub renamed");
    expect(edited?.password).toBe("gh-secret");
    expect(edited?.modifiedAt).toBeGreaterThan(0);
    expect(io.outText.join("")).not.toContain("gh-secret");
    expect(io.outText.join("")).toContain("GitHub renamed updated");
  });

  it("keeps the api kind and the service URL when editing an API key", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runEdit({
      paths,
      io,
      query: "Stripe API",
      fields: { url: "https://api.stripe.com/v1" },
      transport: fakeTransport(),
      offline: true,
      colors: false,
      askFn: async () => ""
    });
    expect(code).toBe(0);
    const stored = await loadLocalVault(paths.vaultPath, fakeIdentity());
    const edited = stored?.vault.entries.find((item) => item.id === "bbbbbbbb-2222");
    expect(entryKind(edited!)).toBe("api");
    expect(edited?.url).toBe("https://api.stripe.com/v1");
    expect(edited?.username).toBe("");
    // The fixture value survived the edit without being displayed.
    expect(edited?.password).toBe("sk_live_secret");
    expect(io.outText.join("")).not.toContain("sk_live_secret");
  });

  it("fails edit and delete on an ambiguous query instead of picking one", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runEdit({
      paths,
      io,
      query: "e",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      askFn: async () => ""
    });
    expect(code).toBe(1);
    expect(io.errText.join("")).toMatch(/matches \d+ entries/);

    const deleteIo = captureIO();
    const deleteCode = await runDelete({
      paths,
      io: deleteIo,
      query: "e",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      confirmFn: async () => "o"
    });
    expect(deleteCode).toBe(1);
    expect(deleteIo.errText.join("")).toMatch(/matches \d+ entries/);
  });

  it("deletes after a confirmation that shows the label, kind and id but never the value", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    let askedPrompt = "";
    const code = await runDelete({
      paths,
      io,
      query: "GitHub",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      confirmFn: async (question) => {
        askedPrompt = question;
        return "o"
      }
    });
    expect(code).toBe(0);
    expect(askedPrompt).toContain("[y/N]");
    const text = io.outText.join("");
    expect(text).toContain("GitHub");
    expect(text).toContain("ID");
    expect(text).toContain("aaaaaaaa");
    expect(text).not.toContain("gh-secret");
    expect(io.errText.join("")).not.toContain("gh-secret");

    const stored = await loadLocalVault(paths.vaultPath, fakeIdentity());
    expect(stored?.vault.entries.some((item) => item.id === "aaaaaaaa-1111")).toBe(false);
    expect(stored?.vault.entries).toHaveLength(2);
    expect(stored?.vault.entryTombstones?.["aaaaaaaa-1111"]).toBeGreaterThan(0);
  });

  it("keeps the entry when the delete confirmation is declined", async () => {
    const { paths } = await preparedVault();
    const io = captureIO();
    const code = await runDelete({
      paths,
      io,
      query: "GitHub",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      confirmFn: async () => "n"
    });
    expect(code).toBe(0);
    expect(io.outText.join("")).toContain("Cancelled");
    const stored = await loadLocalVault(paths.vaultPath, fakeIdentity());
    expect(stored?.vault.entries.some((item) => item.id === "aaaaaaaa-1111")).toBe(true);
    expect(stored?.vault.entryTombstones?.["aaaaaaaa-1111"]).toBeUndefined();
  });

  it("refuses to edit or delete a passkey from the terminal", async () => {
    const { paths, identity } = await preparedVault();
    const withPasskey = {
      ...fakeVault([
        Object.assign(entry({ id: "dddddddd-4444", title: "Passkey" }), { type: "passkey" })
      ])
    };
    await saveLocalVault(paths.vaultPath, identity, { vault: withPasskey, base: null }, 1);
    const io = captureIO();
    const code = await runEdit({
      paths,
      io,
      query: "Passkey",
      transport: fakeTransport(),
      offline: true,
      colors: false,
      askFn: async () => ""
    });
    expect(code).toBe(2);
    expect(io.errText.join("")).toContain("passkey");
  });
});