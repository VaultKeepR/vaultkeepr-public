import { describe, expect, it } from "vitest";
import { PANELS } from "../../../app/vault/shell/nav";

describe("shell nav", () => {
  it("declares the phase-A panels plus settings in fixed order", () => {
    expect(PANELS.map((p) => p.id)).toEqual(["vault", "cloud", "alias", "share", "tools", "settings"]);
  });
  it("labels are i18n keys", () => {
    expect(PANELS.every((p) => p.labelKey.length > 0)).toBe(true);
  });
});
