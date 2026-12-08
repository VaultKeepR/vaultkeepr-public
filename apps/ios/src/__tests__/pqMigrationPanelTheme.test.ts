import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Regression guard for the dev-only iOS PQ migration panel.
 *
 * The panel used to carry its own hard-coded light palette (`#111` text,
 * `#fff` inputs). On a dark-mode iPhone the TextInputs rendered white text on
 * white and the section was unreadable. Every colour now comes from the app
 * palette (`C`, `useThemedStyles`), so the panel follows light and dark mode.
 */
const SOURCE = readFileSync(
  join(__dirname, "..", "components", "PqMigrationPanel.tsx"),
  "utf8"
);

describe("PqMigrationPanel theme", () => {
  it("takes its styles from the app palette", () => {
    expect(SOURCE).toContain("useThemedStyles(() => makeStyles())");
    expect(SOURCE).toMatch(/import \{ C, useThemedStyles \} from "\.\.\/theme";/);
    expect(SOURCE).not.toMatch(/const COLORS = \{/);
  });

  it("has no light-only colour left on inputs or text", () => {
    expect(SOURCE).not.toContain('backgroundColor: "#fff"');
    expect(SOURCE).not.toContain('color: "#111"');
    expect(SOURCE).not.toContain('borderColor: "#d1d5db"');
    expect(SOURCE).not.toContain('backgroundColor: "#f3f4f6"');
  });

  it("themes every text input: background, text and placeholder", () => {
    const inputs = SOURCE.match(/style=\{styles\.input\}/g) ?? [];
    const placeholders = SOURCE.match(/placeholderTextColor=\{C\.placeholder\}/g) ?? [];
    expect(inputs).toHaveLength(4);
    expect(placeholders).toHaveLength(inputs.length);
    expect(SOURCE).toContain("backgroundColor: C.inputBg");
    expect(SOURCE).toContain("color: C.text");
  });

  it("themes the journal box and the error line", () => {
    expect(SOURCE).toContain("backgroundColor: C.bgSubtle");
    expect(SOURCE).toMatch(/color: C\.destructive \}\]\}>\{error\}/);
    expect(SOURCE).toContain("state.plan?.applicable ? C.success : C.textMuted");
  });
});
