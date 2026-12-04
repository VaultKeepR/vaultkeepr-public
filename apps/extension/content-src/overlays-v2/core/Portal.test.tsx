




















import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { createElement } from "react";
import { overlayManager } from "./OverlayManager";
import { setupDOM } from "../../../tests/helpers/dom-mock";






vi.mock("../../v3/custom-elements", () => ({
  ensureIsolatedHost: () => {
    const host = document.createElement("div");
    const mountPoint = document.createElement("div");
    host.appendChild(mountPoint);
    document.body.appendChild(host);
    return { host, shadow: host, mountPoint };
  }
}));

import { Portal } from "./Portal";


function childrenFactory(topmostBySlot: {card: string | null;}) {
  return createElement("div", {
    "data-vk-rendered-card": topmostBySlot.card ?? ""
  });
}

function renderPortal() {
  return render(createElement(Portal as unknown as never, null, childrenFactory as never));
}

function renderedCard(container: HTMLElement): string | null {
  const el = container.querySelector("[data-vk-rendered-card]");
  return el?.getAttribute("data-vk-rendered-card") ?? null;
}

describe("Portal — initial-state sync (regression)", () => {
  beforeEach(() => {
    setupDOM();
    overlayManager.closeAll();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders an overlay opened BEFORE mount (lazy useState init)", () => {



    overlayManager.open("login", {});
    expect(overlayManager.getState().topmostBySlot.card).toBe("login");

    const { container } = renderPortal();




    expect(renderedCard(container)).toBe("login");
  });

  it("renders an overlay opened AFTER mount (subscribe path still works)", () => {
    const { container } = renderPortal();
    expect(renderedCard(container)).toBe("");

    act(() => {
      overlayManager.open("signup", {});
    });

    expect(renderedCard(container)).toBe("signup");
  });

  it("reflects a close that happens after mount", () => {
    overlayManager.open("login", {});
    const { container } = renderPortal();
    expect(renderedCard(container)).toBe("login");

    act(() => {
      overlayManager.close("login");
    });

    expect(renderedCard(container)).toBe("");
  });
});