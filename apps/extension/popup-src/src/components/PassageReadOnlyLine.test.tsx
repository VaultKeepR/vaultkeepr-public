import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import { PassageReadOnlyLine } from "./PassageReadOnlyLine";

const flags = vi.hoisted(() => ({ enabled: false }));
const sendMessageMock = vi.hoisted(() => vi.fn());

vi.mock("@vaultkeepr/smart-account", () => ({
  get PASSAGE_ENABLED() {
    return flags.enabled;
  }
}));

vi.mock("../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args)
}));

vi.mock("../context/LocaleContext", () => ({
  useLocale: () => ({ t: (key: string) => key, locale: "en", setLocale: () => {} })
}));

beforeEach(() => {
  sendMessageMock.mockReset();
  flags.enabled = false;
});

afterEach(() => {
  cleanup();
});

describe("PassageReadOnlyLine", () => {
  it("renders nothing and reads nothing while PASSAGE_ENABLED is false", async () => {
    await act(async () => {
      render(<PassageReadOnlyLine />);
    });
    expect(screen.queryByText("keyPassage.readOnly")).toBeNull();
    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it("shows the read-only line when the account has moved to a key", async () => {
    flags.enabled = true;
    sendMessageMock.mockResolvedValue({ ok: true, state: "pair_required" });
    await act(async () => {
      render(<PassageReadOnlyLine />);
    });
    expect(sendMessageMock).toHaveBeenCalledWith({ type: "PASSAGE_STATE" });
    expect(screen.getByText("keyPassage.readOnly")).toBeTruthy();
  });

  it("stays hidden for any other state", async () => {
    flags.enabled = true;
    sendMessageMock.mockResolvedValue({ ok: true, state: "pass_to_key" });
    await act(async () => {
      render(<PassageReadOnlyLine />);
    });
    expect(screen.queryByText("keyPassage.readOnly")).toBeNull();
  });
});
