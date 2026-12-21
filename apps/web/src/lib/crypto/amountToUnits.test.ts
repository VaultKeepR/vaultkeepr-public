import { describe, expect, it } from "vitest";
import { amountToUnits } from "./amountToUnits";

// Compared as strings: the web build targets a JS version without bigint literals.
const units = (amount: string, decimals: number) => amountToUnits(amount, decimals).toString();

describe("amountToUnits", () => {
  it("converts a USDC amount without float rounding", () => {
    // parseFloat("256.02") * 1e6 === 256019999.99999997, which BigInt refuses.
    expect(units("256.02", 6)).toBe("256020000");
    expect(units("321.51", 6)).toBe("321510000");
    expect(units("299.00", 6)).toBe("299000000");
  });

  it("converts an ETH amount at 18 decimals", () => {
    expect(units("0.09967", 18)).toBe("99670000000000000");
    expect(units("1", 18)).toBe("1000000000000000000");
  });

  it("pads short fractions and truncates extra decimals", () => {
    expect(units("1.5", 6)).toBe("1500000");
    expect(units("1.2345678", 6)).toBe("1234567");
    expect(units("0.00000482", 8)).toBe("482");
  });

  it("rejects anything that is not a plain decimal", () => {
    expect(() => amountToUnits("1e6", 6)).toThrow();
    expect(() => amountToUnits("-1.00", 6)).toThrow();
    expect(() => amountToUnits("", 6)).toThrow();
    expect(() => amountToUnits("1.00", -1)).toThrow();
  });
});
