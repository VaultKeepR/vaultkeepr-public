import { describe, expect, it } from "vitest";
import { renderQr, QR_QUIET_ZONE } from "../qr";

function lines(qr: string): string[] {
  return qr.replace(/\n$/, "").split("\n");
}

describe("terminal QR", () => {
  it("renders a square block matrix with a quiet zone (no colour)", () => {
    const rendered = renderQr("vk-pair://session-abcdef123456/" + "ab".repeat(65), { color: false });
    const rows = lines(rendered);
    expect(rows.length).toBeGreaterThan(10);
    const width = rows[0].length;
    // Plain mode uses two characters per module.
    for (const row of rows) expect(row.length).toBe(width);
    for (const row of rows) expect(row).toMatch(/^[█ ]+$/);
    // Quiet zone: the first and last row are blank (light).
    expect(rows[0].trim()).toBe("");
    expect(rows[rows.length - 1].trim()).toBe("");
  });

  it("renders half-block cells with forced colours when a terminal is available", () => {
    const rendered = renderQr("hello", { color: true });
    const rows = lines(rendered);
    for (const row of rows) {
      expect(row.startsWith("\u001b[30;47m")).toBe(true);
      expect(row.endsWith("\u001b[0m")).toBe(true);
      const inner = row.replace(/\u001b\[[0-9;]*m/g, "");
      expect(inner).toMatch(/^[█▀▄ ]+$/);
      expect(inner.length).toBe(rows[0].replace(/\u001b\[[0-9;]*m/g, "").length);
    }
    // Half blocks pack two module rows per line: fewer lines than plain mode.
    expect(rows.length).toBeLessThan(lines(renderQr("hello", { color: false })).length);
  });

  it("honours a custom quiet zone and is deterministic", () => {
    const a = renderQr("same text", { color: false, quietZone: QR_QUIET_ZONE });
    const b = renderQr("same text", { color: false, quietZone: QR_QUIET_ZONE });
    expect(a).toBe(b);
    const wider = renderQr("same text", { color: false, quietZone: 4 });
    expect(lines(wider)[0].length).toBeGreaterThan(lines(a)[0].length);
  });
});