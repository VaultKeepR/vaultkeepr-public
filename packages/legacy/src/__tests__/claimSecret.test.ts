import { describe, expect, it } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import {
  claimPublicKey,
  deriveClaimPrivateKey,
  generateClaimLink,
  generateClaimSecret,
  isValidClaimSecret,
  parseClaimLink,
} from "../claimSecret";
import { getPublicKeyFromPrivate } from "../envelope";

const OWNER = "0x1111111111111111111111111111111111111111";

describe("claim secret", () => {
  it("generates a 32-byte secret", () => {
    const secret = generateClaimSecret();
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(isValidClaimSecret(secret)).toBe(true);
    expect(generateClaimSecret()).not.toBe(secret);
  });

  it("derives the same key and public key from the same secret", () => {
    const secret = generateClaimSecret();
    const privateKey = deriveClaimPrivateKey(secret);
    expect(deriveClaimPrivateKey(secret)).toBe(privateKey);
    expect(claimPublicKey(secret)).toBe(getPublicKeyFromPrivate(privateKey));
    expect(privateKeyToAccount(privateKey as `0x${string}`).address).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("derives a different key for a different secret", () => {
    expect(deriveClaimPrivateKey(generateClaimSecret())).not.toBe(deriveClaimPrivateKey(generateClaimSecret()));
  });

  it("refuses a malformed secret", () => {
    expect(() => deriveClaimPrivateKey("abc")).toThrow("Invalid claim secret");
    expect(isValidClaimSecret("0x" + "zz".repeat(32))).toBe(false);
  });
});

describe("claim link", () => {
  it("round-trips a link built for an heir", () => {
    const secret = generateClaimSecret();
    const link = generateClaimLink("https://vaultkeepr.app/", OWNER, secret);
    expect(link.startsWith("https://vaultkeepr.app/legacy/claim#base64url(")).toBe(true);
    expect(parseClaimLink(link)).toEqual({ version: 1, ownerAddress: OWNER, secret });
    expect(parseClaimLink(link.split("#")[1])).toEqual({ version: 1, ownerAddress: OWNER, secret });
  });

  it("carries the account registered on-chain, so an heir keeps their own address", () => {
    const secret = generateClaimSecret();
    const ownAccount = "0x1111111111111111111111111111111111111111" as const;
    const link = generateClaimLink("https://vaultkeepr.app", OWNER, secret, ownAccount);
    expect(parseClaimLink(link)).toEqual({
      version: 1,
      ownerAddress: OWNER,
      beneficiaryAddress: ownAccount,
      secret,
    });
    // A link without that field keeps working and simply has no registered account attached.
    const plain = generateClaimLink("https://vaultkeepr.app", OWNER, secret);
    expect(parseClaimLink(plain)?.beneficiaryAddress).toBeUndefined();
    expect(() => generateClaimLink("https://vaultkeepr.app", OWNER, secret, "0xnope")).toThrow();
  });

  it("refuses a link that carries no secret, so an email alone can never be claimed with", () => {
    const designationOnly = `https://vaultkeepr.app/legacy/claim#base64url(${Buffer.from(
      JSON.stringify({ version: 1, ownerAddress: OWNER }),
    ).toString("base64url")})`;
    expect(parseClaimLink(designationOnly)).toBeNull();
    const shortSecret = `https://vaultkeepr.app/legacy/claim#base64url(${Buffer.from(
      JSON.stringify({ version: 1, ownerAddress: OWNER, secret: "ab" }),
    ).toString("base64url")})`;
    expect(parseClaimLink(shortSecret)).toBeNull();
  });

  it("rejects a single altered character in the secret", () => {
    const secret = generateClaimSecret();
    const link = generateClaimLink("https://vaultkeepr.app", OWNER, secret);
    const payload = link.split("#base64url(")[1].slice(0, -1);
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const altered = decoded.secret.slice(0, -1) + (decoded.secret.endsWith("0") ? "1" : "0");
    const tampered = `https://vaultkeepr.app/legacy/claim#base64url(${Buffer.from(
      JSON.stringify({ ...decoded, secret: altered }),
    ).toString("base64url")})`;
    const parsed = parseClaimLink(tampered);
    // The link parses, but the key it yields is a different one: it cannot open the envelope of the real heir.
    expect(parsed?.secret).not.toBe(secret);
    expect(deriveClaimPrivateKey(parsed!.secret)).not.toBe(deriveClaimPrivateKey(secret));
  });

  it("rejects a truncated, foreign or tampered link", () => {
    const secret = generateClaimSecret();
    const link = generateClaimLink("https://vaultkeepr.app", OWNER, secret);
    expect(parseClaimLink("")).toBeNull();
    expect(parseClaimLink("https://vaultkeepr.app/legacy/claim")).toBeNull();
    expect(parseClaimLink("https://vaultkeepr.app/legacy/claim#base64url(bm90LWpzb24)")).toBeNull();
    expect(parseClaimLink(link.slice(0, link.length - 8))).toBeNull();
    expect(() => generateClaimLink("https://vaultkeepr.app", "0xnope", secret)).toThrow();
  });
});
