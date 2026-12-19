import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { VaultProvider, useVault } from "./VaultContext";
import { sendMessage } from "../lib/chromeMessaging";

vi.mock("./LocaleContext", () => ({
  useLocale: () => ({ t: (k: string) => k, locale: "en" })
}));
vi.mock("../hooks/usePremium", () => ({
  usePremium: () => ({ isPremium: false })
}));
vi.mock("@vaultkeepr/smart-account", () => ({
  useIdentity: () => ({
    isConnected: false,
    address: undefined,
    cleanupOnLock: vi.fn().mockResolvedValue(undefined)
  })
}));
vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: vi.fn().mockResolvedValue({ ok: true }),
  sendMessageToTab: vi.fn().mockResolvedValue({ success: true })
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn()
  })
}));

const entries = [
  {
    id: "a",
    folder: "identifiants",
    url: "",
    username: "a",
    password: "",
    favorite: true,
    tags: ["work"]
  },
  {
    id: "b",
    folder: "identifiants",
    url: "",
    username: "b",
    password: "",
    favorite: true,
    tags: ["home"]
  },
  {
    id: "c",
    folder: "identifiants",
    url: "",
    username: "c",
    password: "",
    favorite: false,
    tags: ["work"]
  },
  {
    id: "api1",
    folder: "api",
    title: "OpenRouter",
    url: "",
    username: "",
    password: "sk-secret"
  }
];

function Probe() {
  const v = useVault();
  return (
    <div>
      <div data-testid="ids">{v.filteredEntries.map((e) => e.id).join(",")}</div>
      <button onClick={() => v.setShowFavoritesOnly(true)}>fav</button>
      <button onClick={() => v.setSelectedTag("work")}>tag</button>
      <button onClick={() => v.setSearchQuery("openrouter")}>search</button>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  (globalThis as any).chrome = {
    storage: {
      local: {
        get: vi.fn((_keys: unknown, cb?: (r: Record<string, unknown>) => void) => {
          if (typeof cb === "function") cb({});
          return Promise.resolve({});
        }),
        set: vi.fn().mockResolvedValue(undefined),
        remove: vi.fn().mockResolvedValue(undefined)
      },
      session: {
        get: vi.fn((_keys: unknown, cb?: (r: Record<string, unknown>) => void) => {
          if (typeof cb === "function") cb({});
          return Promise.resolve({});
        }),
        set: vi.fn().mockResolvedValue(undefined),
        remove: vi.fn().mockResolvedValue(undefined)
      },
      onChanged: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    },
    runtime: {
      sendMessage: vi.fn().mockResolvedValue({ ok: true }),
      onMessage: {
        addListener: vi.fn(),
        removeListener: vi.fn()
      }
    }
  };
});

describe("VaultContext — filter refresh and title search", () => {
  it("refreshes filteredEntries when favorites/tag filter changes with the same entries list", async () => {
    render(
      <VaultProvider
        entries={entries}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        locked={false}
        setLocked={vi.fn().mockResolvedValue(undefined)}
        currentTabUrl=""
      >
        <Probe />
      </VaultProvider>
    );
    expect(screen.getByTestId("ids").textContent).toBe("a,b,c");
    fireEvent.click(screen.getByText("fav"));
    await waitFor(() => expect(screen.getByTestId("ids").textContent).toBe("a,b"));
    fireEvent.click(screen.getByText("tag"));
    await waitFor(() => expect(screen.getByTestId("ids").textContent).toBe("a"));
  });

  it("matches API keys by their title in search", async () => {
    render(
      <VaultProvider
        entries={entries}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        locked={false}
        setLocked={vi.fn().mockResolvedValue(undefined)}
        currentTabUrl=""
      >
        <Probe />
      </VaultProvider>
    );
    fireEvent.click(screen.getByText("search"));
    await waitFor(() => expect(screen.getByTestId("ids").textContent).toBe("api1"));
  });

  it("leaves session writes to the background when sending an explicit clear", async () => {
    const setEntries = vi.fn().mockResolvedValue(undefined);
    const entry = entries[0];
    function EditProbe() {
      const { addOrUpdateEntry, saveFeedback } = useVault();
      return (
        <button onClick={() => void addOrUpdateEntry({ ...entry, notes: null })}>
          {saveFeedback?.type ?? "edit"}
        </button>
      );
    }

    render(
      <VaultProvider
        entries={entries}
        setEntries={setEntries}
        locked={false}
        setLocked={vi.fn().mockResolvedValue(undefined)}
        currentTabUrl=""
      >
        <EditProbe />
      </VaultProvider>
    );
    fireEvent.click(screen.getByText("edit"));
    await screen.findByText("local");
    expect(sendMessage).toHaveBeenCalledWith({
      type: "UPDATE_ENTRY", data: { ...entry, notes: null }
    });
    expect(setEntries).not.toHaveBeenCalled();
  });
});
