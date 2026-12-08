import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Regression guard for the dev-only iOS PQ migration panel: the account address
 * used for the remote pointer must be prefilled from the current wallet.
 *
 * Before, the field started empty and the operator had to paste an address the
 * app never shows in full for a non-premium account (the MainTabs header is a
 * non-copyable 5…4 truncation, AliasPanel copy is premium-only).
 */
const SOURCE = readFileSync(
  join(__dirname, "..", "components", "PqMigrationPanel.tsx"),
  "utf8"
);

describe("PqMigrationPanel account address", () => {
  it("reads the current wallet address", () => {
    expect(SOURCE).toMatch(/import \{ useWallet \} from "\.\.\/context\/WalletContext";/);
    expect(SOURCE).toContain("const { address: walletAddress } = useWallet();");
  });

  it("prefills the field once, keeps it editable, and never overwrites typing", () => {
    expect(SOURCE).toContain("if (prefilled.current || !walletAddress) return;");
    expect(SOURCE).toContain("setAddress((current) => current || walletAddress);");
    expect(SOURCE).toContain("const prefilled = useRef(false);");
    expect(SOURCE).toMatch(/style=\{styles\.input\}\s+value=\{address\}\s+onChangeText=\{setAddress\}/);
    // prefill is not a read-only lock
    expect(SOURCE).not.toMatch(/value=\{address\}[\s\S]{0,200}?editable=\{false\}/);
  });

  it("shows the full address for a visual check", () => {
    expect(SOURCE).toContain('<Text style={styles.addressFull} selectable>');
    expect(SOURCE).toContain('{address.trim() || "aucune adresse de compte"}');
    expect(SOURCE).toContain("addressFull: { fontSize: 10, color: C.textMuted");
  });
});
