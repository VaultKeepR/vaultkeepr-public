import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { IdentityView } from "./IdentityView";
import { VaultProvider } from "../context/VaultContext";
import { migrateEntries } from "../lib/entries";

const sendMessageMock = vi.fn();

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args),
  sendMessageToTab: vi.fn().mockResolvedValue({})
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => ({ t: (k: string) => k, locale: "en" })
}));

vi.mock("@vaultkeepr/smart-account", () => ({
  useIdentity: () => ({
    address: undefined,
  })
}));

vi.mock("../hooks/usePremium", () => ({
  usePremium: () => ({ isPremium: false, getUpgradeUrl: () => "" })
}));

vi.mock("@vaultkeepr/core", async (importOriginal) => {
  return await importOriginal();
});

const chromeMock = () => {
  (globalThis as unknown as { chrome: unknown }).chrome = {
    runtime: {
      sendMessage: vi.fn(),
      getURL: vi.fn((p: string) => "chrome-extension://ext/" + p),
      lastError: undefined
    },
    storage: {
      local: {
        get: vi.fn((_k: unknown, cb?: (r: unknown) => void) => {
          if (cb) cb({});
          return Promise.resolve({});
        }),
        set: vi.fn().mockResolvedValue(undefined),
        remove: vi.fn().mockResolvedValue(undefined)
      },
      session: {
        get: vi.fn().mockResolvedValue({}),
        set: vi.fn().mockResolvedValue(undefined),
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() }
      },
      onChanged: { addListener: vi.fn(), removeListener: vi.fn() }
    },
    tabs: { query: vi.fn().mockResolvedValue([]) }
  };
};

const junkEntries = [
  {
    id: "id-junk-1",
    folder: "identités",
    url: "https://example.com/signup",
    username: "",
    password: "",
    notes: JSON.stringify({ email: "0xjust1@protonmail.com" })
  },
  {
    id: "id-junk-2",
    folder: "identites",
    url: "",
    username: "Justin Lacroix",
    password: "",
    notes: JSON.stringify({ firstName: "Justin", lastName: "Lacroix", email: "0xjust1@protonmail.com" })
  },
  {
    id: "cred-1",
    folder: "identifiants",
    url: "https://github.com",
    username: "user",
    password: "pw"
  }
] as any[];

describe("IdentityView delete flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chromeMock();
    sendMessageMock.mockResolvedValue({ ok: true });
  });

  function renderView(entries: any[], setEntries = vi.fn().mockResolvedValue(undefined)) {
    return render(
      <VaultProvider
        entries={migrateEntries(entries)}
        setEntries={setEntries}
        locked={false}
        setLocked={vi.fn().mockResolvedValue(undefined)}
        currentTabUrl="https://example.com/page">
        <IdentityView />
      </VaultProvider>
    );
  }

  it("renders identity list from accented and unaccented folders", () => {
    renderView(junkEntries);
    expect(screen.getByText("Justin Lacroix")).toBeDefined();
    expect(screen.getAllByText("0xjust1@protonmail.com").length).toBeGreaterThanOrEqual(2);
  });

  it("shows edit/delete for identity entry WITHOUT id (migrate assigns stable id)", () => {
    const noId = {
      folder: "identités",
      url: "",
      username: "",
      password: "",
      notes: JSON.stringify({ email: "no-id@test.com" })
    };
    renderView([noId, ...junkEntries]);
    fireEvent.click(screen.getAllByText("no-id@test.com")[0]);
    expect(screen.getByRole("button", { name: "common.edit" })).toBeDefined();
    expect(screen.getAllByRole("button", { name: "common.delete" }).length).toBeGreaterThan(0);
  });

  it("deletes an identity: click trash -> confirm -> deleteEntry chain", async () => {
    const setEntries = vi.fn().mockResolvedValue(undefined);
    renderView(junkEntries, setEntries);

    fireEvent.click(screen.getByText("Justin Lacroix"));

    const delButtons = screen.getAllByRole("button", { name: "common.delete" });
    fireEvent.click(delButtons[delButtons.length - 1]);

    const dialogMsg = await screen.findByText("common.deleteConfirm");
    expect(dialogMsg).toBeDefined();

    const confirmBtn = screen.getAllByRole("button", { name: "common.delete" }).pop()!;
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith(
        expect.objectContaining({ type: "DELETE_ENTRY", data: { id: "id-junk-2" } })
      );
    });
    await waitFor(() => {
      expect(setEntries).toHaveBeenCalled();
    });
    const written = setEntries.mock.calls[0][0] as any[];
    expect(written.find((e) => e.id === "id-junk-2")).toBeUndefined();
    expect(written.find((e) => e.id === "id-junk-1")).toBeDefined();
  });
});
