



import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import { overlayManager } from "../../core/OverlayManager";
import { SavePrompt } from "./index";

describe("SavePrompt", () => {
  beforeEach(() => {
    overlayManager.closeAll();

    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: {
        sendMessage: vi.fn((_msg: unknown, cb: (res: unknown) => void) =>
        cb({ ok: true })
        ),
        lastError: undefined
      }
    };
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders nothing when savePrompt is closed", () => {
    render(<SavePrompt />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("renders the new credentials title in add mode", () => {
    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.getAttribute("data-vk-kind")).toBe("add");
    expect(dialog.textContent).toContain("Save");
    expect(dialog.textContent).toContain("Generate");
  });

  it("renders the update title in update mode without Generate button", () => {
    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "update",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.getAttribute("data-vk-kind")).toBe("update");
    expect(dialog.textContent).toContain("Update");
    expect(dialog.querySelector("[data-vk-save-generate]")).toBeNull();
  });

  it("shows the username and hostname in the subtitle", () => {
    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com/login", username: "alice@example.com", password: "pw" }
        }
      });
    });
    const dialog = screen.getByRole("alertdialog");

    const userInput = dialog.querySelector('[data-vk-save-username]') as HTMLInputElement;
    expect(userInput?.value).toContain("alice@example.com");
    expect(dialog.textContent).toContain("example.com");
  });

  it("closes on close button click", () => {
    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    const closeBtn = screen.getByLabelText("Close");
    act(() => {
      fireEvent.click(closeBtn);
    });
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("calls chrome.runtime.sendMessage with ADD_ENTRY on save click", async () => {
    const sendMessage = vi.fn((_msg: unknown, cb: (res: unknown) => void) =>
    cb({ ok: true })
    );
    (globalThis as unknown as {chrome: {runtime: {sendMessage: typeof sendMessage;lastError: undefined;};};}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    const saveBtn = screen.getByText("Save");
    await act(async () => {
      fireEvent.click(saveBtn);
    });

    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][0]).toMatchObject({
      type: "ADD_ENTRY",
      data: { url: "https://example.com", username: "alice", password: "pw" }
    });
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("calls SAVE_ENTRY on update click", async () => {
    const sendMessage = vi.fn((_msg: unknown, cb: (res: unknown) => void) =>
    cb({ ok: true })
    );
    (globalThis as unknown as {chrome: {runtime: {sendMessage: typeof sendMessage;lastError: undefined;};};}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "update",
          data: { url: "https://example.com", username: "alice", password: "newpw" }
        }
      });
    });
    const updateBtn = screen.getByText("Update");
    await act(async () => {
      fireEvent.click(updateBtn);
    });



    const saveCall = sendMessage.mock.calls.find(
      (c) => (c[0] as {type?: string;})?.type === "SAVE_ENTRY"
    );
    expect(saveCall?.[0]).toMatchObject({ type: "SAVE_ENTRY" });
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("dispatches vk-save-done after successful save", async () => {
    const onSaveDone = vi.fn();
    document.addEventListener("vk-save-done", onSaveDone);

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(onSaveDone).toHaveBeenCalledTimes(1);
    document.removeEventListener("vk-save-done", onSaveDone);
  });

  it("closes on save error (no toast, no event)", async () => {
    const sendMessage = vi.fn((_msg: unknown, _cb: (res: unknown) => void) => {
      (globalThis as unknown as {chrome: {runtime: {lastError: {message: string;};};};}).chrome.runtime.lastError = {
        message: "boom"
      };
      _cb(undefined);
      (globalThis as unknown as {chrome: {runtime: {lastError: undefined;};};}).chrome.runtime.lastError = undefined;
    });
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };

    const onSaveDone = vi.fn();
    document.addEventListener("vk-save-done", onSaveDone);

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "alice", password: "pw" }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(overlayManager.isOpen("savePrompt")).toBe(false);
    expect(onSaveDone).not.toHaveBeenCalled();
    document.removeEventListener("vk-save-done", onSaveDone);
  });

  it("closes immediately if data is empty", () => {
    const sendMessage = vi.fn();
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: { url: "https://example.com", username: "", password: "" }
        }
      });
    });
    act(() => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(sendMessage).not.toHaveBeenCalled();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
  });

  it("replays the intercepted form submit on Save", async () => {






    const form = document.createElement("form");
    document.body.appendChild(form);
    const submitSpy = vi.
    spyOn(HTMLFormElement.prototype, "submit").
    mockImplementation(() => {});

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: {
            url: "https://example.com",
            username: "alice",
            password: "pw",
            form
          }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy.mock.instances[0]).toBe(form);
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
    submitSpy.mockRestore();
    form.remove();
  });

  it("replays the intercepted form submit on Close", () => {



    const form = document.createElement("form");
    document.body.appendChild(form);
    const submitSpy = vi.
    spyOn(HTMLFormElement.prototype, "submit").
    mockImplementation(() => {});

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: {
            url: "https://example.com",
            username: "alice",
            password: "pw",
            form
          }
        }
      });
    });
    act(() => {
      fireEvent.click(screen.getByLabelText("Close"));
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy.mock.instances[0]).toBe(form);
    submitSpy.mockRestore();
    form.remove();
  });

  it("does not replay a detached form", async () => {




    const form = document.createElement("form");

    const submitSpy = vi.
    spyOn(HTMLFormElement.prototype, "submit").
    mockImplementation(() => {});

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: {
            url: "https://example.com",
            username: "alice",
            password: "pw",
            form
          }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(submitSpy).not.toHaveBeenCalled();
    submitSpy.mockRestore();
  });

  it("does not replay the form on save IPC error", async () => {




    const sendMessage = vi.fn((_msg: unknown, cb: (res: unknown) => void) => {
      (globalThis as unknown as {
        chrome: {runtime: {lastError: {message: string;};};};
      }).chrome.runtime.lastError = { message: "boom" };
      cb(undefined);
      (globalThis as unknown as {
        chrome: {runtime: {lastError: undefined;};};
      }).chrome.runtime.lastError = undefined;
    });
    (globalThis as unknown as {chrome: unknown;}).chrome = {
      runtime: { sendMessage, lastError: undefined }
    };

    const form = document.createElement("form");
    document.body.appendChild(form);
    const submitSpy = vi.
    spyOn(HTMLFormElement.prototype, "submit").
    mockImplementation(() => {});

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: {
            url: "https://example.com",
            username: "alice",
            password: "pw",
            form
          }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(submitSpy).not.toHaveBeenCalled();
    expect(overlayManager.isOpen("savePrompt")).toBe(false);
    submitSpy.mockRestore();
    form.remove();
  });

  it("does not replay the form when data.form is null (formless flow)", async () => {



    const submitSpy = vi.
    spyOn(HTMLFormElement.prototype, "submit").
    mockImplementation(() => {});

    render(<SavePrompt />);
    act(() => {
      overlayManager.open("savePrompt", {
        props: {
          kind: "add",
          data: {
            url: "https://example.com",
            username: "alice",
            password: "pw",
            form: null
          }
        }
      });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save"));
    });

    expect(submitSpy).not.toHaveBeenCalled();
    submitSpy.mockRestore();
  });
});