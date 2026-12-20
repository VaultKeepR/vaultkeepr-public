import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

vi.mock("../lib/vaultDetection", () => ({
  checkVaultExistsLocalAsync: vi.fn()
}));
vi.mock("./locked/LandingScreen", () => ({
  LandingScreen: () => <div data-testid="landing">No vault yet</div>
}));
vi.mock("./locked/CreateVaultScreen", () => ({
  CreateVaultScreen: () => <div data-testid="create" />
}));
vi.mock("./locked/UnlockScreen", () => ({
  UnlockScreen: () => <div data-testid="unlock">Unlock your vault</div>
}));
vi.mock("./locked/LoadingScreen", () => ({
  LoadingScreen: () => <div data-testid="loading">Loading</div>
}));

import { LockedView } from "./LockedView";
import { checkVaultExistsLocalAsync } from "../lib/vaultDetection";

const checkMock = vi.mocked(checkVaultExistsLocalAsync);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  checkMock.mockReset();
});

describe("LockedView — local vault detection before landing", () => {
  it("waits for an enrolled PRF credential to resolve unlock instead of flashing landing", async () => {
    const pending = deferred<boolean>();
    checkMock.mockReturnValue(pending.promise);
    render(
      <LockedView
        setLocked={vi.fn().mockResolvedValue(undefined)}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        hasLocalBackup={false}
      />
    );
    expect(screen.getByTestId("loading")).toBeTruthy();
    expect(screen.queryByTestId("landing")).toBeNull();
    pending.resolve(true);
    await waitFor(() => expect(screen.getByTestId("unlock")).toBeTruthy());
    expect(screen.queryByTestId("landing")).toBeNull();
  });

  it("still shows landing when no local vault exists", async () => {
    const pending = deferred<boolean>();
    checkMock.mockReturnValue(pending.promise);
    render(
      <LockedView
        setLocked={vi.fn().mockResolvedValue(undefined)}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        hasLocalBackup={false}
      />
    );
    pending.resolve(false);
    await waitFor(() => expect(screen.getByTestId("landing")).toBeTruthy());
    expect(screen.queryByTestId("unlock")).toBeNull();
  });

  it("switches to unlock when the background reports a local backup", async () => {
    checkMock.mockReturnValue(new Promise(() => {}));
    const { rerender } = render(
      <LockedView
        setLocked={vi.fn().mockResolvedValue(undefined)}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        hasLocalBackup={false}
      />
    );
    rerender(
      <LockedView
        setLocked={vi.fn().mockResolvedValue(undefined)}
        setEntries={vi.fn().mockResolvedValue(undefined)}
        hasLocalBackup={true}
      />
    );
    await waitFor(() => expect(screen.getByTestId("unlock")).toBeTruthy());
  });
});
