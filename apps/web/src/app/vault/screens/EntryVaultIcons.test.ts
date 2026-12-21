import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@vaultkeepr/ui", async () => {
  const React = await import("react");
  const box = (name: string) => (props: any) =>
    React.createElement("div", { "data-ui": name }, props.children, props.trailing ?? null);
  return {
    Badge: box("Badge"),
    Button: box("Button"),
    ConfirmDialog: () => null,
    EmptyState: box("EmptyState"),
    Input: (props: any) => React.createElement("input", props),
    ListItem: box("ListItem"),
    SectionHeader: box("SectionHeader"),
    useToasts: () => ({ push: () => {} })
  };
});
vi.mock("@vaultkeepr/core", () => ({
  getEntryGroupLabel: () => "",
  cleanEntryTitle: (title: string) => title,
  getPwnedPasswordCount: async () => 0,
  updateEntry: async () => true
}));
vi.mock("../i18n", () => ({
  useVaultLocale: () => ({ t: (key: string) => key })
}));
vi.mock("./settingsStore", () => ({
  useSettings: () => ({ settings: { panicMode: false } })
}));
vi.mock("./useTOTPList", () => ({
  FAVORITES_GROUP_ID: "favoris",
  groupEntries: (entries: any[]) => [{ groupId: "all", entries }],
  sortEntries: (entries: any[]) => entries,
  useTOTPList: () => new Map()
}));
vi.mock("./entryLabel", () => ({
  getEntryTitle: (entry: any) => entry.title || entry.username || ""
}));
vi.mock("./formHelpers", () => ({
  localizedFolderName: (id: string) => id
}));
vi.mock("./tagColors", () => ({
  getTagColor: () => ({ bg: "#eee", text: "#111", border: "#ccc" })
}));
vi.mock("./ColoredPassword", () => ({ ColoredPassword: () => null }));
vi.mock("./useTOTP", () => ({ useTOTP: () => ({ code: null, remaining: 30 }) }));
vi.mock("./useCopyFlash", () => ({ useCopyFlash: () => ({ copied: null, failed: null, copy: async () => true }) }));
vi.mock("./detailHelpers", () => ({ customFieldValueLabel: () => "", historyRows: () => [] }));
vi.mock("./IdentityView", () => ({ IdentityView: () => null }));
vi.mock("./identityFields", () => ({ cardRows: () => [], identityRows: () => [], maskedCardValue: () => "" }));

import { EntryListPane } from "./EntryListPane";
import { EntryDetailPane } from "./EntryDetailPane";

const googleEntry = {
  id: "g1",
  title: "Google",
  username: "me@gmail.com",
  password: "secret",
  url: "https://accounts.google.com",
  folder: "login",
  urls: []
} as any;

const spoofEntry = {
  id: "e1",
  title: "Evil Google",
  username: "me",
  password: "secret",
  url: "https://google.com.evil.test",
  folder: "login",
  urls: []
} as any;

describe("web vault entry screens render bundled icons", () => {
  it("renders icons and fallback initials in the entry list (shared by quick search)", () => {
    const html = renderToStaticMarkup(
      createElement(EntryListPane, {
        entries: [googleEntry, spoofEntry],
        selectedId: null,
        onSelect: () => {}
      })
    );
    expect(html).toContain('data-site-icon="google"');
    expect(html).toContain('data-site-icon="fallback"');
    expect(html).toContain('data-testid="site-avatar-g1"');
    expect(html).toContain('data-testid="site-avatar-e1"');
    expect(html).toContain('type="search"');
  });

  it("renders the site icon in the entry detail header", () => {
    const html = renderToStaticMarkup(
      createElement(EntryDetailPane, {
        entry: googleEntry,
        vault: {} as any,
        commit: async () => true,
        onEdit: () => {},
        onDelete: () => {}
      })
    );
    expect(html).toContain('data-testid="detail-site-avatar"');
    expect(html).toContain('data-site-icon="google"');
  });

  it("renders fallback initial in detail for a spoofed domain", () => {
    const html = renderToStaticMarkup(
      createElement(EntryDetailPane, {
        entry: spoofEntry,
        vault: {} as any,
        commit: async () => true,
        onEdit: () => {},
        onDelete: () => {}
      })
    );
    expect(html).toContain('data-site-icon="fallback"');
    expect(html).not.toContain('data-site-icon="google"');
  });
});
