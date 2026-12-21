// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { ToastProvider } from "@vaultkeepr/ui";
import type { Vault, VaultEntry } from "@vaultkeepr/core";
import { EntryListPane } from "./EntryListPane";
import { EntryDetailPane } from "./EntryDetailPane";
import { CommandPalette } from "./CommandPalette";
import { HealthPanel } from "./HealthPanel";
import type { Command } from "./paletteHelpers";
import { VaultLocaleProvider } from "../i18n";
import { defaultSettings, saveSettings } from "./settingsStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function labEntry(overrides: Partial<VaultEntry> = {}): VaultEntry {
  return {
    id: "lab-1",
    title: "Lab Entry",
    username: "lab-user",
    password: "lab-password-not-real",
    url: "https://lab.example",
    tags: ["lab-tag"],
    modifiedAt: 10,
    ...overrides
  } as VaultEntry;
}

function labVault(entry: VaultEntry): Vault {
  return {
    version: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    entries: [entry],
    folders: [],
    documents: [],
    cloudFiles: [],
    cloudFolders: []
  };
}

function mount(node: React.ReactElement): { container: HTMLDivElement; unmount(): void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(node);
  });
  return {
    container,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  };
}

describe("panic mode UI", () => {
  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    window.localStorage.clear();
    document.body.innerHTML = "";
  });

  it("blurs the whole entry-list row in panic mode, reveals via group hover/focus, and reacts live", () => {
    saveSettings({ ...defaultSettings(), panicMode: true });
    const { container, unmount } = mount(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(EntryListPane, {
          entries: [labEntry()],
          selectedId: null,
          onSelect: () => {}
        })
      )
    );
    const row = container.querySelector<HTMLElement>('[data-testid="list-item-lab-1"]')!;
    expect(row).not.toBeNull();
    expect(row.classList.contains("group")).toBe(true);
    const blurred = row.querySelector<HTMLElement>("button > span > span")!;
    expect(blurred.className).toContain("blur-[4px]");
    expect(blurred.className).toContain("group-hover:blur-none");
    expect(blurred.className).toContain("group-focus-within:blur-none");
    expect(blurred.textContent).toContain("Lab Entry");
    expect(blurred.textContent).toContain("lab-user");
    expect(blurred.textContent).toContain("lab-tag");
    expect(blurred.textContent).toContain("L");

    act(() => {
      saveSettings({ ...defaultSettings(), panicMode: false });
    });
    expect(row.querySelector<HTMLElement>("button > span > span")!.className).not.toContain("blur-[4px]");

    act(() => {
      saveSettings({ ...defaultSettings(), panicMode: true });
    });
    expect(row.querySelector<HTMLElement>("button > span > span")!.className).toContain("blur-[4px]");
    unmount();
  });

  it("blurs entry and folder palette labels but not actions", () => {
    saveSettings({ ...defaultSettings(), panicMode: true });
    const commands: Command[] = [
      { id: "entry-1", group: "entries", label: "Lab Entry", hint: "lab-user", run: () => {} },
      { id: "folder-1", group: "folders", label: "Lab Folder", run: () => {} },
      { id: "action-lock", group: "actions", label: "Lock vault", run: () => {} }
    ];
    const { unmount } = mount(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(CommandPalette, { open: true, onClose: () => {}, commands })
      )
    );
    const entryLabel = document.body.querySelector<HTMLElement>('[data-testid="palette-item-0"] span')!;
    const folderLabel = document.body.querySelector<HTMLElement>('[data-testid="palette-item-1"] span')!;
    const actionLabel = document.body.querySelector<HTMLElement>('[data-testid="palette-item-2"] span')!;
    expect(entryLabel.className).toContain("blur-[4px]");
    expect(folderLabel.className).toContain("blur-[4px]");
    expect(actionLabel.className).not.toContain("blur-[4px]");
    unmount();
  });

  it("blurs entry identifiers in the health list while leaving detail content usable", () => {
    saveSettings({ ...defaultSettings(), panicMode: true });
    const weak = labEntry({ id: "weak-1", password: "123" });
    const health = mount(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(HealthPanel, { entries: [weak] })
      )
    );
    const row = health.container.querySelector<HTMLElement>("li.group");
    expect(row).not.toBeNull();
    expect(row!.tabIndex).toBe(0);
    expect(row!.querySelector<HTMLElement>("span.blur-\\[4px\\]")).not.toBeNull();
    health.unmount();

    const detail = mount(
      React.createElement(
        VaultLocaleProvider,
        null,
        React.createElement(
          ToastProvider,
          null,
          React.createElement(EntryDetailPane, {
            entry: weak,
            vault: labVault(weak),
            commit: async () => true,
            onEdit: () => {},
            onDelete: () => {}
          })
        )
      )
    );
    const panel = detail.container.querySelector<HTMLElement>(".vk-panel")!;
    expect(panel).not.toBeNull();
    expect(panel.querySelector(".blur-\\[4px\\]")).toBeNull();
    expect(panel.textContent).not.toContain("123");
    expect(panel.textContent).toContain("********");
    expect(panel.querySelector('[data-testid="detail-copy-password"]')).not.toBeNull();
    const reveal = Array.from(panel.querySelectorAll("button")).find((button) =>
      /show|afficher/i.test(button.textContent ?? "")
    );
    expect(reveal).toBeDefined();
    act(() => {
      reveal!.click();
    });
    expect(panel.textContent).toContain("123");
    detail.unmount();
  });
});
