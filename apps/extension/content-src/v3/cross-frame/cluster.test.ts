



import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  getClusterables,
  isNegligableFrameRect,
  inferFieldType,
  attributeHash,
  reassembleClusters,
  requestClusterFromFrame,
  VK_CLUSTER_REQUEST,
  VK_CLUSTER_RESPONSE,
  type ClusterableField,
  type ClusterableFrame } from
"./cluster";

describe("isNegligableFrameRect", () => {
  it("flags 1x1 tracking pixels", () => {
    expect(isNegligableFrameRect(1, 1)).toBe(true);
  });

  it("accepts payment iframes (300x50 minimum)", () => {
    expect(isNegligableFrameRect(300, 50)).toBe(false);
  });

  it("accepts large iframes", () => {
    expect(isNegligableFrameRect(800, 600)).toBe(false);
  });
});

describe("getClusterables", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("returns an empty list when no iframes are present", () => {
    expect(getClusterables(document)).toEqual([]);
  });

  it("skips negligable frames", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://js.stripe.com/v3/";
    iframe.width = "1";
    iframe.height = "1";
    document.body.appendChild(iframe);


    expect(getClusterables(document)).toEqual([]);
  });

  it("skips non-payment iframes", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube.com/embed/abc";
    document.body.appendChild(iframe);

    Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 500 });
    Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 300 });
    expect(getClusterables(document)).toEqual([]);
  });

  it("picks up Stripe iframes", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://js.stripe.com/v3/";
    iframe.name = "__privateStripeFrame4321";
    document.body.appendChild(iframe);
    Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 300 });
    Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 50 });
    const result = getClusterables(document);
    expect(result.length).toBe(1);
    expect(result[0].isPrimary).toBe(true);
  });

  it("does not treat a look-alike host as a payment provider", () => {
    for (const src of [
      "https://notstripe.com/v3/",
      "https://stripe.com.attacker.example/v3/",
      "https://checkout.com.evil.net/frames"
    ]) {
      const iframe = document.createElement("iframe");
      iframe.src = src;
      document.body.appendChild(iframe);
      Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 300 });
      Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 50 });
      expect(getClusterables(document)).toEqual([]);
      document.body.innerHTML = "";
    }
  });

  it("picks up payment frames on a required sub-path", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://cdn.checkout.com/frames/card";
    document.body.appendChild(iframe);
    Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 300 });
    Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 50 });
    expect(getClusterables(document)).toHaveLength(1);
  });

  it("still ignores ad frames through their frame name", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://example.com/slot";
    iframe.name = "google_ads_iframe_/1234/slot";
    document.body.appendChild(iframe);
    Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 300 });
    Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 250 });
    expect(getClusterables(document)).toEqual([]);
  });

  it("skips analytics iframes", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://www.googletagmanager.com/gtm.js";
    document.body.appendChild(iframe);
    Object.defineProperty(iframe, "offsetWidth", { configurable: true, value: 100 });
    Object.defineProperty(iframe, "offsetHeight", { configurable: true, value: 100 });
    expect(getClusterables(document)).toEqual([]);
  });
});

describe("inferFieldType", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("infers CARD_NUMBER from autocomplete=cc-number", () => {
    const input = document.createElement("input");
    input.setAttribute("autocomplete", "cc-number");
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("CARD_NUMBER");
  });

  it("infers CARD_EXP from name=card-expiry", () => {
    const input = document.createElement("input");
    input.setAttribute("name", "card-expiry");
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("CARD_EXP");
  });

  it("infers CARD_CSC from id=cc-csc", () => {
    const input = document.createElement("input");
    input.id = "cc-csc";
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("CARD_CSC");
  });

  it("infers CARD_HOLDER from placeholder=Name on card", () => {
    const input = document.createElement("input");
    input.setAttribute("placeholder", "Name on card");
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("CARD_HOLDER");
  });

  it("infers EMAIL from type=email", () => {
    const input = document.createElement("input");
    input.type = "email";
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("EMAIL");
  });

  it("returns OTHER for unknown input", () => {
    const input = document.createElement("input");
    document.body.appendChild(input);
    expect(inferFieldType(input)).toBe("OTHER");
  });

  it("returns OTHER for null", () => {
    expect(inferFieldType(null)).toBe("OTHER");
  });
});

describe("attributeHash", () => {
  it("is stable across calls", () => {
    const el = document.createElement("input");
    el.setAttribute("autocomplete", "cc-number");
    el.id = "cardnum";
    const h1 = attributeHash(el);
    const h2 = attributeHash(el);
    expect(h1).toBe(h2);
  });

  it("produces different hashes for different fields", () => {
    const a = document.createElement("input");
    a.id = "cardnum";
    const b = document.createElement("input");
    b.id = "cardcsc";
    expect(attributeHash(a)).not.toBe(attributeHash(b));
  });

  it("uses FNV-1a 32-bit, base36 output", () => {
    const el = document.createElement("input");
    el.id = "test";
    expect(attributeHash(el)).toMatch(/^[0-9a-z]+$/);
  });
});

describe("reassembleClusters", () => {
  it("merges frames with the same field hash into one cluster", () => {
    const frame1: ClusterableFrame = {
      frame: document.createElement("iframe"),
      url: "https://js.stripe.com/1",
      isPrimary: true,
      width: 300,
      height: 50,
      frameAttributes: {},
      fields: [{ type: "CARD_NUMBER", attributeHash: "abc123" }]
    };
    const frame2: ClusterableFrame = {
      frame: document.createElement("iframe"),
      url: "https://js.stripe.com/2",
      isPrimary: false,
      width: 300,
      height: 50,
      frameAttributes: {},
      fields: [{ type: "CARD_EXP", attributeHash: "abc123" }]
    };
    const clusters = reassembleClusters([[frame1], [frame2]]);
    expect(clusters.length).toBe(1);
    expect(clusters[0].frames.length).toBe(2);
    expect(clusters[0].formType).toBe("CREDIT_CARD");
  });

  it("creates separate clusters for different field hashes", () => {
    const a: ClusterableFrame = {
      frame: document.createElement("iframe"),
      url: "u1",
      isPrimary: true,
      width: 100,
      height: 100,
      frameAttributes: {},
      fields: [{ type: "CARD_NUMBER", attributeHash: "a" }]
    };
    const b: ClusterableFrame = {
      frame: document.createElement("iframe"),
      url: "u2",
      isPrimary: true,
      width: 100,
      height: 100,
      frameAttributes: {},
      fields: [{ type: "CARD_NUMBER", attributeHash: "b" }]
    };
    const clusters = reassembleClusters([[a], [b]]);
    expect(clusters.length).toBe(2);
  });

  it("classifies a frame with no fields as UNKNOWN", () => {
    const f: ClusterableFrame = {
      frame: document.createElement("iframe"),
      url: "u1",
      isPrimary: true,
      width: 100,
      height: 100,
      frameAttributes: {}
    };
    const clusters = reassembleClusters([[f]]);
    expect(clusters[0].formType).toBe("UNKNOWN");
  });
});

describe("requestClusterFromFrame", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves with the frame's reply", async () => {
    const iframe = document.createElement("iframe");
    document.body.appendChild(iframe);

    const mockWin = {
      postMessage: (msg: {type: string;origin: string;}, origin: string) => {
        if (msg.type === VK_CLUSTER_REQUEST) {

          setTimeout(() => {
            const reply = {
              type: VK_CLUSTER_RESPONSE,
              fields: [
              { type: "CARD_NUMBER", attributeHash: "h1" } as ClusterableField]

            };
            window.dispatchEvent(new MessageEvent("message", { data: reply, origin: "https://example.com" }));
          }, 0);
        }
      }
    };
    Object.defineProperty(iframe, "contentWindow", { configurable: true, value: mockWin });
    Object.defineProperty(iframe, "src", { configurable: true, value: "https://example.com/iframe" });

    const promise = requestClusterFromFrame(iframe, 1000);
    await vi.runAllTimersAsync();
    const result = await promise;
    expect(result).not.toBeNull();
    expect(result?.[0].type).toBe("CARD_NUMBER");
  });

  it("resolves with null on timeout", async () => {
    const iframe = document.createElement("iframe");
    document.body.appendChild(iframe);
    const mockWin = { postMessage: () => {} };
    Object.defineProperty(iframe, "contentWindow", { configurable: true, value: mockWin });
    Object.defineProperty(iframe, "src", { configurable: true, value: "https://example.com/iframe" });

    const promise = requestClusterFromFrame(iframe, 100);
    await vi.advanceTimersByTimeAsync(200);
    const result = await promise;
    expect(result).toBeNull();
  });
});