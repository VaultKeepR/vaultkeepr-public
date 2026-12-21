import { describe, expect, it } from "vitest";
import { tabTestId } from "../../../../packages/ui/src/Tabs";
import { selectTargetValue } from "../../../../packages/ui/src/Select";
import { checkboxTargetChecked } from "../../../../packages/ui/src/Checkbox";
import { listItemState } from "../../../../packages/ui/src/ListItem";

describe("VK kit logic 2", () => {
  it("tabTestId follows the tools-tab pattern", () => {
    expect(tabTestId("generator")).toBe("tools-tab-generator");
    expect(tabTestId("breach")).toBe("tools-tab-breach");
  });
  it("selectTargetValue reads the select target value", () => {
    expect(selectTargetValue({ target: { value: "health" } })).toBe("health");
  });
  it("checkboxTargetChecked reads the checkbox target state", () => {
    expect(checkboxTargetChecked({ target: { checked: true } })).toBe(true);
    expect(checkboxTargetChecked({ target: { checked: false } })).toBe(false);
  });
  it("listItemState marks the selected row", () => {
    expect(listItemState(true)).toBe("vk-list-item-selected");
    expect(listItemState(false)).toBe("vk-list-item");
  });
});
