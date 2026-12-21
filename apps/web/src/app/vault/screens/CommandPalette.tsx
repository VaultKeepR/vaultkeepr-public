"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EmptyState, Input, Modal } from "@vaultkeepr/ui";
import { useVaultLocale } from "../i18n";
import { filterCommands, type CommandGroup, type Command } from "./paletteHelpers";
import { PANIC_BLUR_CLASS, useSettings } from "./settingsStore";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  commands: Command[];
}

const GROUP_LABEL_KEYS: Record<CommandGroup, "paletteGroupEntries" | "paletteGroupFolders" | "paletteGroupActions"> = {
  entries: "paletteGroupEntries",
  folders: "paletteGroupFolders",
  actions: "paletteGroupActions"
};

export function CommandPalette({ open, onClose, commands }: CommandPaletteProps) {
  const { t } = useVaultLocale();
  const { settings } = useSettings();
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(
    () => (open ? filterCommands(commands, query, 12) : []),
    [open, commands, query]
  );

  useEffect(() => {
    setSelectedIdx((prev) => Math.min(prev, Math.max(results.length - 1, 0)));
  }, [results.length]);

  useEffect(() => {
    const row = listRef.current?.querySelector<HTMLElement>(`[data-testid="palette-item-${selectedIdx}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedIdx]);

  const runCommand = (command: Command) => {
    onClose();
    command.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((prev) => Math.min(prev + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const command = results[selectedIdx];
      if (command) runCommand(command);
    }
  };

  if (!open) return null;

  return (
    <Modal open={open} onClose={onClose}>
      <div className="flex flex-col gap-2">
        <Input
          ref={inputRef}
          data-testid="palette-input"
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelectedIdx(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t("palettePlaceholder")}
          autoComplete="off"
          spellCheck={false}
          className="px-3 py-2"
        />
        <div ref={listRef} className="scrollbar-none flex max-h-80 flex-col overflow-y-auto">
          {results.length === 0 ? (
            <EmptyState data-testid="palette-empty" title={t("paletteEmpty")} className="border-0 py-6" />
          ) : (
            results.map((command, index) => {
              const showHeader = index === 0 || command.group !== results[index - 1].group;
              const blurClass = settings.panicMode && command.group !== "actions" ? PANIC_BLUR_CLASS : "";
              return (
                <div key={command.id}>
                  {showHeader ? (
                    <div className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-vk-muted">
                      {t(GROUP_LABEL_KEYS[command.group])}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    data-testid={`palette-item-${index}`}
                    onMouseEnter={() => setSelectedIdx(index)}
                    onClick={() => runCommand(command)}
                    className={`group flex w-full items-center justify-between gap-2 rounded-vk-sm px-2 py-1.5 text-left text-sm transition ease-vk ${
                      index === selectedIdx
                        ? "bg-vk-surface-active text-vk-text"
                        : "text-vk-muted hover:bg-vk-surface-hover hover:text-vk-text"
                    }`}
                  >
                    <span className={`min-w-0 flex-1 truncate ${blurClass}`}>{command.label}</span>
                    {command.hint ? (
                      <span className={`shrink-0 truncate text-xs text-vk-muted ${blurClass}`}>{command.hint}</span>
                    ) : null}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
