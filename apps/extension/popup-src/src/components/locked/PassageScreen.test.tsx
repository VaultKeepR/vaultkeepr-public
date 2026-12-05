import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { PassageScreen } from "./PassageScreen";

const sendMessageMock = vi.fn();

vi.mock("../../lib/chromeMessaging", () => ({
  sendMessage: (...args: unknown[]) => sendMessageMock(...args)
}));

vi.mock("../../context/LocaleContext", () => ({
  useLocale: () => ({ t: (key: string) => key, locale: "en", setLocale: () => {} })
}));

const KEYS = [
"keyPassage.title",
"keyPassage.intro",
"keyPassage.unchanged",
"keyPassage.otherDevices",
"keyPassage.create",
"keyPassage.later",
"keyPassage.laterHint"];


beforeEach(() => {
  sendMessageMock.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("PassageScreen", () => {
  it("shows the title, the texts, the create button, and later with its hint", () => {
    render(<PassageScreen onContinue={vi.fn().mockResolvedValue(undefined)} />);
    for (const key of KEYS) {
      expect(screen.getByText(key)).toBeTruthy();
    }
  });

  it("later continues the unlock and runs no passage", () => {
    const onContinue = vi.fn().mockResolvedValue(undefined);
    render(<PassageScreen onContinue={onContinue} />);
    fireEvent.click(screen.getByText("keyPassage.later"));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(sendMessageMock).not.toHaveBeenCalled();
  });

  it("create runs the passage, shows done, then continues the unlock", async () => {
    sendMessageMock.mockResolvedValue({ ok: true, status: "moved" });
    const onContinue = vi.fn().mockResolvedValue(undefined);
    render(<PassageScreen onContinue={onContinue} />);

    await act(async () => {
      fireEvent.click(screen.getByText("keyPassage.create"));
    });
    expect(sendMessageMock).toHaveBeenCalledWith({ type: "PASSAGE_RUN" });
    expect(screen.getByText("keyPassage.done")).toBeTruthy();
    expect(onContinue).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("a failed passage shows failed and stays on the screen", async () => {
    sendMessageMock.mockResolvedValue({ ok: false, error: "failed" });
    const onContinue = vi.fn().mockResolvedValue(undefined);
    render(<PassageScreen onContinue={onContinue} />);

    await act(async () => {
      fireEvent.click(screen.getByText("keyPassage.create"));
    });
    expect(screen.getByText("keyPassage.failed")).toBeTruthy();
    expect(screen.queryByText("keyPassage.done")).toBeNull();
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("a rejected message is a failure too", async () => {
    sendMessageMock.mockRejectedValue(new Error("port closed"));
    const onContinue = vi.fn().mockResolvedValue(undefined);
    render(<PassageScreen onContinue={onContinue} />);

    await act(async () => {
      fireEvent.click(screen.getByText("keyPassage.create"));
    });
    expect(screen.getByText("keyPassage.failed")).toBeTruthy();
    expect(onContinue).not.toHaveBeenCalled();
  });
});
