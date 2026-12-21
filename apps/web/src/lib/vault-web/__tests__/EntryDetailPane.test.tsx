// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Vault, VaultEntry } from "@vaultkeepr/core";
import { ToastProvider } from "@vaultkeepr/ui";
import { VaultLocaleProvider } from "../../../app/vault/i18n";
import { EntryDetailPane } from "../../../app/vault/screens/EntryDetailPane";

function entry(partial: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "entry-1",
    url: "",
    username: "user",
    password: "",
    ...partial
  };
}

function vaultWith(value: VaultEntry): Vault {
  return { version: 1, createdAt: "2026-12-16T00:00:00.000Z", entries: [value], folders: [] };
}

function renderPane(value: VaultEntry) {
  return render(
    <VaultLocaleProvider>
      <ToastProvider>
        <EntryDetailPane
          entry={value}
          vault={vaultWith(value)}
          commit={async () => true}
          onEdit={() => {}}
          onDelete={() => {}}
        />
      </ToastProvider>
    </VaultLocaleProvider>
  );
}

let writeText: ReturnType<typeof vi.fn>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true
  });
  fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => ""
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function expectCopyToEqual(testId: string, expected: string) {
  const copy = screen.getByTestId(testId);
  fireEvent.click(copy);
  await waitFor(() => expect(copy.textContent).toBe("Copied"));
  expect(writeText).toHaveBeenLastCalledWith(expected);
}

const STANDARD_PASSWORD = "Synthetic-Pass!42";

describe("EntryDetailPane secret reveal", () => {
  it("shows the same value it copies for a standard login password, then hides it", async () => {
    renderPane(entry({ username: "ada", password: STANDARD_PASSWORD, notes: "memo" }));

    expect(document.body.textContent).not.toContain(STANDARD_PASSWORD);
    expect(screen.getByTestId("detail-password-value").textContent).toBe("********");

    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    expect(screen.getByTestId("detail-password-value").textContent).toBe(STANDARD_PASSWORD);
    expect(screen.getByTestId("detail-password-reveal").textContent).toBe("Hide");
    await expectCopyToEqual("detail-copy-password", STANDARD_PASSWORD);

    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    expect(document.body.textContent).not.toContain(STANDARD_PASSWORD);
    expect(screen.getByTestId("detail-password-value").textContent).toBe("********");
    expect(screen.getByTestId("detail-password-reveal").textContent).toBe("Show");
  });

  it("reveals a CLI 0.3.0 login entry shape (identifiants folder and customGroup)", async () => {
    const cli = entry({
      id: "cli-login-1",
      folder: "identifiants",
      customGroup: "identifiants",
      title: "CLI Login",
      url: "https://cli.example.test",
      username: "cli-user",
      password: "Synthetic-CLI-Pass-77",
      createdAt: "2026-12-16T10:00:00.000Z",
      modifiedAt: 1797415200000
    });
    renderPane(cli);

    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.getByTestId("detail-password-value").textContent).toBe("Synthetic-CLI-Pass-77");
  });

  it("reveals a mobile-edited login entry shape with TOTP and tags", async () => {
    const mobile = entry({
      id: "mobile-login-1",
      folder: "identifiants",
      username: "mobile-user",
      password: "Synthetic-Mobile-Pass-88",
      notes: "mobile note",
      notesMasked: false,
      totpSecret: "JBSWY3DPEHPK3PXP",
      tags: ["work"],
      favorite: true
    });
    renderPane(mobile);

    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.getByTestId("detail-password-value").textContent).toBe("Synthetic-Mobile-Pass-88");
    const totp = screen.getByTestId("detail-totp-code");
    expect(totp.textContent).toMatch(/^\d{6}$/);
    expect(document.body.textContent).not.toContain("JBSWY3DPEHPK3PXP");
  });

  it("states explicitly when a login has no saved password instead of a dead Show button", () => {
    renderPane(
      entry({
        id: "empty-login",
        title: "Uuuuuuuuuuuuuu12",
        username: "Uuuuuuuuuuuuuu12",
        password: "",
        notes: "Juuuuuuuuuuuu"
      })
    );

    expect(screen.getByTestId("detail-password-empty").textContent).toBe("No password saved");
    expect(screen.queryByTestId("detail-password-reveal")).toBeNull();
    expect(screen.queryByTestId("detail-copy-password")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("states explicitly when a mobile-edited login has an empty password", () => {
    renderPane(
      entry({
        id: "mobile-empty-login",
        folder: "identifiants",
        username: "phone-user",
        password: "",
        notes: "edited on phone"
      })
    );

    expect(screen.getByTestId("detail-password-empty").textContent).toBe("No password saved");
    expect(screen.queryByTestId("detail-password-reveal")).toBeNull();
  });

  it("reveals and remasks password history rows", () => {
    renderPane(
      entry({
        password: "Synthetic-Current-1",
        passwordHistory: [{ password: "Synthetic-Older-0", changedAt: 100 }]
      })
    );

    const history = screen.getByTestId("detail-history");
    expect(history.textContent).not.toContain("Synthetic-Older-0");
    fireEvent.click(within(history).getByRole("button", { name: "Show" }));
    expect(history.textContent).toContain("Synthetic-Older-0");
    fireEvent.click(within(history).getByRole("button", { name: "Hide" }));
    expect(history.textContent).not.toContain("Synthetic-Older-0");
  });

  it("shows and hides a hidden custom field, including an empty hidden field", () => {
    const pin = "4821";
    renderPane(
      entry({
        customFields: [
          { name: "PIN", value: pin, type: "hidden" },
          { name: "Empty secret", value: "", type: "hidden" }
        ]
      })
    );

    const pinRow = screen.getByTestId("detail-field-PIN");
    expect(pinRow.textContent).not.toContain(pin);
    expect(pinRow.textContent).toContain("********");

    fireEvent.click(screen.getByTestId("detail-field-reveal-PIN"));
    expect(screen.getByTestId("detail-field-value-PIN").textContent).toBe(pin);
    expect(screen.getByTestId("detail-field-reveal-PIN").textContent).toBe("Hide");

    fireEvent.click(screen.getByTestId("detail-field-reveal-PIN"));
    expect(screen.getByTestId("detail-field-PIN").textContent).not.toContain(pin);
    expect(screen.getByTestId("detail-field-reveal-PIN").textContent).toBe("Show");

    expect(screen.getByTestId("detail-field-empty-Empty secret").textContent).toBe(
      "No value saved"
    );
    expect(screen.queryByTestId("detail-field-reveal-Empty secret")).toBeNull();
  });

  it("reveals and remasks a masked note on a login entry", () => {
    const note = "Synthetic secret recovery codes 1234";
    renderPane(
      entry({
        password: STANDARD_PASSWORD,
        notes: note,
        notesMasked: true
      })
    );

    expect(screen.getByTestId("detail-notes").textContent).not.toContain(note);
    fireEvent.click(screen.getByTestId("detail-notes-reveal"));
    expect(screen.getByTestId("detail-notes-value").textContent).toBe(note);
    fireEvent.click(screen.getByTestId("detail-notes-reveal"));
    expect(screen.getByTestId("detail-notes").textContent).not.toContain(note);
  });

  it("covers a note entry with no password field value and a masked note", () => {
    const note = "Synthetic note content";
    renderPane(
      entry({
        folder: "notes",
        username: "Recovery note",
        password: "",
        notes: note,
        notesMasked: true
      })
    );

    expect(screen.getByTestId("detail-password-empty").textContent).toBe("No password saved");
    expect(screen.getByTestId("detail-notes").textContent).not.toContain(note);
    fireEvent.click(screen.getByTestId("detail-notes-reveal"));
    expect(screen.getByTestId("detail-notes-value").textContent).toBe(note);
  });

  it("reveals and copies an API key entry, including the CLI 0.3.0 api shape", async () => {
    const secret = "sk-synthetic-api-token-123";
    const cliApi = entry({
      id: "cli-api-1",
      folder: "identifiants",
      customGroup: "identifiants",
      title: "API key",
      username: "",
      password: secret,
      type: "api"
    } as Partial<VaultEntry>);
    const { unmount } = renderPane(cliApi);
    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    expect(screen.getByTestId("detail-password-value").textContent).toBe(secret);
    await expectCopyToEqual("detail-copy-password", secret);
    unmount();

    renderPane(entry({ folder: "api", title: "Mobile API key", password: secret }));
    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    expect(screen.getByTestId("detail-password-value").textContent).toBe(secret);
    await expectCopyToEqual("detail-copy-password", secret);
  });

  it("reveals and copies a CLI 0.3.0 card number and CVC custom fields", async () => {
    renderPane(
      entry({
        id: "cli-card-1",
        folder: "cartes",
        customGroup: "cartes",
        title: "CLI Card",
        username: "Visa •••• 4242",
        password: "4242424242424242",
        customFields: [
          { name: "Expiration", value: "12/29", type: "text" },
          { name: "CVC", value: "742", type: "hidden" }
        ]
      })
    );

    expect(screen.getByTestId("detail-card-cvv")).toBeTruthy();
    expect(screen.getByTestId("detail-card-cvv").textContent).not.toContain("742");
    fireEvent.click(screen.getByTestId("detail-card-reveal-cvv"));
    expect(screen.getByTestId("detail-card-value-cvv").textContent).toBe("742");
    await expectCopyToEqual("detail-card-copy-cvv", "742");

    fireEvent.click(screen.getByTestId("detail-card-reveal-number"));
    expect(screen.getByTestId("detail-card-value-number").textContent).toBe("4242424242424242");
    await expectCopyToEqual("detail-card-copy-number", "4242424242424242");
  });

  it("reveals and copies card number and CVV stored in notes JSON", async () => {
    renderPane(
      entry({
        folder: "cartes",
        username: "Visa •••• 4242",
        password: "4242424242424242",
        notes: JSON.stringify({ expiry: "12/27", cvv: "123", cardholderName: "Jane Doe" })
      })
    );

    expect(screen.getByTestId("detail-card-value-number").textContent).toBe("**** 4242");
    expect(document.body.textContent).not.toContain("4242424242424242");
    fireEvent.click(screen.getByTestId("detail-card-reveal-number"));
    expect(screen.getByTestId("detail-card-value-number").textContent).toBe("4242424242424242");
    await expectCopyToEqual("detail-card-copy-number", "4242424242424242");
    fireEvent.click(screen.getByTestId("detail-card-reveal-number"));
    expect(screen.getByTestId("detail-card-value-number").textContent).toBe("**** 4242");

    expect(screen.getByTestId("detail-card-value-cvv").textContent).toBe("***");
    fireEvent.click(screen.getByTestId("detail-card-reveal-cvv"));
    expect(screen.getByTestId("detail-card-value-cvv").textContent).toBe("123");
    await expectCopyToEqual("detail-card-copy-cvv", "123");
    fireEvent.click(screen.getByTestId("detail-card-reveal-cvv"));
    expect(screen.getByTestId("detail-card-value-cvv").textContent).toBe("***");
  });

  it("shows and hides a hidden card PIN custom field without duplicating CVV", () => {
    renderPane(
      entry({
        folder: "cartes",
        username: "Visa •••• 4242",
        password: "4242424242424242",
        customFields: [
          { name: "CVV", value: "123", type: "hidden" },
          { name: "PIN", value: "4821", type: "hidden" }
        ]
      })
    );

    expect(screen.queryByTestId("detail-field-CVV")).toBeNull();
    const pin = screen.getByTestId("detail-field-PIN");
    expect(pin.textContent).not.toContain("4821");
    fireEvent.click(screen.getByTestId("detail-field-reveal-PIN"));
    expect(screen.getByTestId("detail-field-value-PIN").textContent).toBe("4821");
    fireEvent.click(screen.getByTestId("detail-field-reveal-PIN"));
    expect(screen.getByTestId("detail-field-PIN").textContent).not.toContain("4821");
  });

  it.each([
    { name: "Holder", key: "cardholderName", value: "Synthetic cardholder" },
    { name: " Cardholder ", key: "cardholderName", value: "Synthetic cardholder alias" },
    { name: "Expiration", key: "expiry", value: "11/37" },
    { name: "CARDNUMBER", key: "number", value: "9876" }
  ])("only reveals a hidden card $name on demand", ({ name, key, value }) => {
    renderPane(entry({ folder: "cartes", customFields: [{ name, value, type: "hidden" }] }));

    expect(document.body.textContent).not.toContain(value);
    expect(screen.queryByTestId(`detail-field-${name}`)).toBeNull();
    const reveal = screen.getByTestId(`detail-card-reveal-${key}`);
    fireEvent.click(reveal);
    expect(screen.getByTestId(`detail-card-value-${key}`).textContent).toBe(value);
    fireEvent.click(reveal);
    expect(document.body.textContent).not.toContain(value);
  });

  it("keeps a hidden card number revealable when the primary card number takes precedence", () => {
    const hiddenValue = "Synthetic alternate card number";
    renderPane(entry({
      folder: "cartes",
      password: "4242424242424242",
      customFields: [{ name: "CardNumber", value: hiddenValue, type: "hidden" }]
    }));

    expect(document.body.textContent).not.toContain(hiddenValue);
    fireEvent.click(screen.getByTestId("detail-field-reveal-CardNumber"));
    expect(screen.getByTestId("detail-field-value-CardNumber").textContent).toBe(hiddenValue);
  });

  it("does not render a dead reveal button for an absent card CVV", () => {
    renderPane(
      entry({
        folder: "cartes",
        username: "Visa •••• 4242",
        password: "4242424242424242",
        notes: JSON.stringify({ expiry: "12/27" })
      })
    );

    expect(screen.queryByTestId("detail-card-cvv")).toBeNull();
  });

  it("reveals, copies and remasks sensitive identity fields", async () => {
    renderPane(
      entry({
        folder: "identites",
        username: "Jane Doe",
        password: "",
        notes: JSON.stringify({
          firstName: "Jane",
          lastName: "Doe",
          email: "jane.doe@example.test",
          phone: "+33 6 12 34 56 78"
        })
      })
    );

    expect(document.body.textContent).not.toContain("jane.doe@example.test");
    fireEvent.click(screen.getByTestId("detail-identity-reveal-email"));
    expect(screen.getByTestId("detail-identity-email").textContent).toContain("jane.doe@example.test");
    await expectCopyToEqual("detail-identity-copy-email", "jane.doe@example.test");
    fireEvent.click(screen.getByTestId("detail-identity-reveal-email"));
    expect(screen.getByTestId("detail-identity-email").textContent).not.toContain(
      "jane.doe@example.test"
    );
  });

  it.each([
    { name: "Country", key: "country" },
    { name: "FirstName", key: "firstName" },
    { name: "lastname", key: "lastName" }
  ])("only reveals a hidden identity $name on demand", ({ name, key }) => {
    const value = "Synthetic hidden identity value";
    renderPane(entry({ folder: "identites", customFields: [{ name, value, type: "hidden" }] }));

    expect(document.body.textContent).not.toContain(value);
    expect(screen.queryByTestId(`detail-field-${name}`)).toBeNull();
    const reveal = screen.getByTestId(`detail-identity-reveal-${key}`);
    fireEvent.click(reveal);
    expect(screen.getByTestId(`detail-identity-${key}`).textContent).toContain(value);
    fireEvent.click(reveal);
    expect(document.body.textContent).not.toContain(value);
  });

  it("reveals and copies a seed phrase and keeps masked seed notes hidden", async () => {
    const phrase = "synthetic alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu";
    renderPane(
      entry({
        folder: "seeds",
        title: "Synthetic Seed",
        password: phrase,
        notes: JSON.stringify({ walletName: "Synthetic Seed", appPassword: "Seed-App-Pass-9" }),
        notesMasked: true
      })
    );

    expect(document.body.textContent).not.toContain(phrase);
    expect(screen.getByTestId("detail-notes").textContent).not.toContain("Seed-App-Pass-9");
    fireEvent.click(screen.getByTestId("detail-password-reveal"));
    expect(screen.getByTestId("detail-password-value").textContent).toBe(phrase);
    await expectCopyToEqual("detail-copy-password", phrase);
    fireEvent.click(screen.getByTestId("detail-notes-reveal"));
    expect(screen.getByTestId("detail-notes-value").textContent).toContain("Seed-App-Pass-9");
  });
});
