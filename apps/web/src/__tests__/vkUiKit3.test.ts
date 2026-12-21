import { describe, expect, it } from "vitest";
import { toastTimerResetKey } from "../../../../packages/ui/src/Toast";
import { focusTrapNext } from "../../../../packages/ui/src/Modal";
import { confirmBusyState } from "../../../../packages/ui/src/ConfirmDialog";
import type { SelectProps } from "../../../../packages/ui/src/Select";

describe("VK kit logic 3", () => {
  it("toastTimerResetKey signals a reset when the message is identical", () => {
    expect(toastTimerResetKey("sync done", "sync done")).toBe(true);
    expect(toastTimerResetKey("sync done", "sync failed")).toBe(false);
    expect(toastTimerResetKey("sync done", undefined)).toBe(false);
  });
  it("focusTrapNext cycles focusables forward and backward", () => {
    expect(focusTrapNext(0, 3, false)).toBe(1);
    expect(focusTrapNext(2, 3, false)).toBe(0);
    expect(focusTrapNext(1, 3, true)).toBe(0);
    expect(focusTrapNext(0, 3, true)).toBe(2);
  });
  it("confirmBusyState reflects the busy latch", () => {
    expect(confirmBusyState(true)).toBe(true);
    expect(confirmBusyState(false)).toBe(false);
  });
  it("SelectProps accepts id and ariaLabel", () => {
    const props: SelectProps = {
      value: "a",
      onChange: () => undefined,
      options: [],
      id: "x",
      ariaLabel: "y"
    };
    expect(props.id).toBe("x");
    expect(props.ariaLabel).toBe("y");
  });
});
