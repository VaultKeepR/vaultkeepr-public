import { describe, expect, it } from "vitest";
import { modalEscapeCloses, confirmBackdropCloses } from "../../../../packages/ui/src/Modal";
import { bannerRoles, badgeTones } from "../../../../packages/ui/src/Badge";
import { toastAutoDismissDelay } from "../../../../packages/ui/src/Toast";

describe("VK kit logic", () => {
  it("modal escape closes", () => {
    let closed = false;
    const handler = modalEscapeCloses(() => { closed = true; });
    handler({ key: "Escape" } as KeyboardEvent);
    expect(closed).toBe(true);
  });
  it("modal non-escape does not close", () => {
    let closed = false;
    const handler = modalEscapeCloses(() => { closed = true; });
    handler({ key: "Enter" } as KeyboardEvent);
    expect(closed).toBe(false);
  });
  it("confirm backdrop click closes only on backdrop", () => {
    let closed = false;
    const handler = confirmBackdropCloses(() => { closed = true; }, (t) => t === "backdrop");
    handler("backdrop");
    expect(closed).toBe(true);
    closed = false;
    handler("content");
    expect(closed).toBe(false);
  });
  it("banner danger maps to alert role", () => {
    expect(bannerRoles.danger).toBe("alert");
    expect(bannerRoles.warning).toBe("status");
    expect(badgeTones).toContain("accent");
  });
  it("toast auto-dismiss delay is 4000ms", () => {
    expect(toastAutoDismissDelay).toBe(4000);
  });
});
