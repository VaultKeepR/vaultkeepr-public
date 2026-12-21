/**
 * Converts a decimal amount written as a string ("256.02") into integer on-chain units.
 *
 * Never go through a float here: parseFloat("256.02") * 1e6 is 256019999.99999997,
 * and BigInt() throws on a non-integer number. That took the whole status route down
 * with a 500 for roughly one USDC price in sixteen, after the customer had paid.
 *
 * Extra decimals are truncated, which is what the previous toFixed-based default did.
 */
export function amountToUnits(amount: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0) {
    throw new Error(`Invalid decimals: ${decimals}`);
  }
  const trimmed = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid amount: ${amount}`);
  }
  const [whole, fraction = ""] = trimmed.split(".");
  const fractionUnits = fraction.padEnd(decimals, "0").slice(0, decimals);
  return BigInt(whole + fractionUnits);
}
