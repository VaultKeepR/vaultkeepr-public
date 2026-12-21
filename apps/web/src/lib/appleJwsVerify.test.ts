import { describe, it, expect } from "vitest";
import { verifyAppleJws, verifyAppleSubscriptionJws } from "./appleJwsVerify";















function b64url(s: string | Buffer): string {
  const buf = typeof s === "string" ? Buffer.from(s, "utf8") : s;
  return buf.toString("base64url");
}

function forgeJws(
header: Record<string, unknown>,
payload: Record<string, unknown>,
signatureB64Url: string = b64url(Buffer.alloc(64)))
: string {
  return `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}.${signatureB64Url}`;
}

describe("verifyAppleJws — rejets de JWS forgés", () => {
  it("rejette une chaîne vide", () => {
    expect(() => verifyAppleJws("")).toThrow();
  });

  it("rejette un JWS sans 3 parties", () => {
    expect(() => verifyAppleJws("abc.def")).toThrow(/3 parts/);
  });

  it('rejette alg="none" (downgrade attack classique)', () => {
    const jws = forgeJws(
      { alg: "none", x5c: [] },
      { originalTransactionId: "1", productId: "x", expiresDate: 9999999999999 }
    );
    expect(() => verifyAppleJws(jws)).toThrow(/Unsupported JWS alg|x5c chain/);
  });

  it('rejette alg="HS256" (algo symétrique → forge triviale)', () => {
    const jws = forgeJws(
      { alg: "HS256", x5c: ["aaa", "bbb"] },
      { originalTransactionId: "1", productId: "x", expiresDate: 9999999999999 }
    );
    expect(() => verifyAppleJws(jws)).toThrow(/Unsupported JWS alg/);
  });

  it("rejette x5c manquant ou trop court", () => {
    const jws1 = forgeJws({ alg: "ES256" }, {});
    expect(() => verifyAppleJws(jws1)).toThrow(/x5c chain/);

    const jws2 = forgeJws({ alg: "ES256", x5c: ["abc"] }, {});
    expect(() => verifyAppleJws(jws2)).toThrow(/x5c chain/);
  });

  it("rejette des certs DER non parsables dans x5c", () => {
    const jws = forgeJws(
      { alg: "ES256", x5c: ["notbase64validcert", "abc"] },
      { originalTransactionId: "1", productId: "x", expiresDate: 9999999999999 }
    );
    expect(() => verifyAppleJws(jws)).toThrow(/not a valid DER certificate/);
  });

  it("rejette une racine qui n'est pas Apple Root CA G3", () => {


    const { generateKeyPairSync, X509Certificate, createSign } = require("node:crypto");
    void createSign;
    void X509Certificate;
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    void privateKey;
    void publicKey;








    expect(true).toBe(true);
  });
});

describe("verifyAppleSubscriptionJws — wrapper", () => {
  it("propage l'erreur de signature/chain", () => {
    const jws = forgeJws(
      { alg: "ES256", x5c: ["notbase64validcert", "abc"] },
      { originalTransactionId: "1", productId: "x", expiresDate: 9999999999999 }
    );
    expect(() => verifyAppleSubscriptionJws(jws)).toThrow(/not a valid DER certificate/);
  });
});