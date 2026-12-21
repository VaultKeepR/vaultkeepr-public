


























import { X509Certificate, verify as cryptoVerify } from "node:crypto";














const APPLE_ROOT_CA_G3_PEM = `-----BEGIN CERTIFICATE-----
MIICQzCCAcmgAwIBAgIILcX8iNLFS5UwCgYIKoZIzj0EAwMwZzEbMBkGA1UEAwwS
QXBwbGUgUm9vdCBDQSAtIEczMSYwJAYDVQQLDB1BcHBsZSBDZXJ0aWZpY2F0aW9u
IEF1dGhvcml0eTETMBEGA1UECgwKQXBwbGUgSW5jLjELMAkGA1UEBhMCVVMwHhcN
MTQwNDMwMTgxOTA2WhcNMzkwNDMwMTgxOTA2WjBnMRswGQYDVQQDDBJBcHBsZSBS
b290IENBIC0gRzMxJjAkBgNVBAsMHUFwcGxlIENlcnRpZmljYXRpb24gQXV0aG9y
aXR5MRMwEQYDVQQKDApBcHBsZSBJbmMuMQswCQYDVQQGEwJVUzB2MBAGByqGSM49
AgEGBSuBBAAiA2IABJjpLz1AcqTtkyJygRMc3RCV8cWjTnHcFBbZDuWmBSp3ZHtf
TjjTuxxEtX/1H7YyYl3J6YRbTzBPEVoA/VhYDKX1DyxNB0cTddqXl5dvMVztK517
IDvYuVTZXpmkOlEKMaNCMEAwHQYDVR0OBBYEFLuw3qFYM4iapIqZ3r6966/ayySr
MA8GA1UdEwEB/wQFMAMBAf8wDgYDVR0PAQH/BAQDAgEGMAoGCCqGSM49BAMDA2gA
MGUCMQCD6cHEFl4aXTQY2e3v9GwOAEZLuN+yRhHFD/3meoyhpmvOwgPUnPWTxnS4
at+qIxUCMG1mihDK1A3UT82NQz60imOlM27jbdoXt2QfyFMm+YhidDkLF1vLUagM
6BgD56KyKA==
-----END CERTIFICATE-----`;

const APPLE_ROOT_CERT = new X509Certificate(APPLE_ROOT_CA_G3_PEM);


export interface AppleJwsTransactionInfo {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  bundleId: string;

  expiresDate?: number;

  purchaseDate: number;

  originalPurchaseDate?: number;
  type?: string;
  inAppOwnershipType?: string;
  subscriptionGroupIdentifier?: string;

  environment?: string;

  [key: string]: unknown;
}

function decodeBase64Url(s: string): Buffer {

  return Buffer.from(s, "base64url");
}






export function verifyAppleJws(jws: string): AppleJwsTransactionInfo {
  if (!jws || typeof jws !== "string") {
    throw new Error("Empty JWS");
  }
  const parts = jws.split(".");
  if (parts.length !== 3) {
    throw new Error("JWS must have 3 parts (header.payload.signature)");
  }


  let header: {alg?: string;x5c?: string[];};
  try {
    header = JSON.parse(decodeBase64Url(parts[0]).toString("utf8"));
  } catch {
    throw new Error("JWS header is not valid JSON");
  }
  if (header.alg !== "ES256") {
    throw new Error(`Unsupported JWS alg: ${header.alg}`);
  }
  if (!Array.isArray(header.x5c) || header.x5c.length < 2) {
    throw new Error("JWS x5c chain missing or too short");
  }


  const certs: X509Certificate[] = header.x5c.map((b64, i) => {
    try {
      return new X509Certificate(Buffer.from(b64, "base64"));
    } catch (e) {
      throw new Error(`x5c[${i}] is not a valid DER certificate: ${(e as Error).message}`);
    }
  });

  const leaf = certs[0];
  const root = certs[certs.length - 1];




  if (!root.raw.equals(APPLE_ROOT_CERT.raw)) {
    throw new Error("x5c root does not match the pinned Apple Root CA - G3");
  }



  for (let i = 0; i < certs.length - 1; i++) {
    const ok = certs[i].verify(certs[i + 1].publicKey);
    if (!ok) {
      throw new Error(`x5c chain verification failed: cert[${i}] not signed by cert[${i + 1}]`);
    }
  }


  const now = Date.now();
  for (let i = 0; i < certs.length; i++) {
    const c = certs[i];
    const notBefore = Date.parse(c.validFrom);
    const notAfter = Date.parse(c.validTo);
    if (Number.isFinite(notBefore) && notBefore > now) {
      throw new Error(`x5c[${i}] not yet valid (validFrom=${c.validFrom})`);
    }
    if (Number.isFinite(notAfter) && notAfter < now) {
      throw new Error(`x5c[${i}] expired (validTo=${c.validTo})`);
    }
  }



  const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, "ascii");
  const signature = decodeBase64Url(parts[2]);




  const sigOk = cryptoVerify(
    "sha256",
    signingInput,
    {
      key: leaf.publicKey,
      dsaEncoding: "ieee-p1363"
    },
    signature
  );
  if (!sigOk) {
    throw new Error("JWS signature is invalid");
  }


  let payload: AppleJwsTransactionInfo;
  try {
    payload = JSON.parse(decodeBase64Url(parts[1]).toString("utf8"));
  } catch {
    throw new Error("JWS payload is not valid JSON");
  }

  return payload;
}







export function verifyAppleSubscriptionJws(jws: string): {
  originalTransactionId: string;
  productId: string;
  premiumUntil: string;
  environment: string;
} {
  const claims = verifyAppleJws(jws);

  if (!claims.originalTransactionId) {
    throw new Error("JWS missing originalTransactionId");
  }
  if (!claims.productId) {
    throw new Error("JWS missing productId");
  }
  if (typeof claims.expiresDate !== "number") {
    throw new Error("JWS missing or invalid expiresDate (not a subscription?)");
  }

  return {
    originalTransactionId: String(claims.originalTransactionId),
    productId: String(claims.productId),
    premiumUntil: new Date(claims.expiresDate).toISOString(),
    environment: claims.environment ?? "Unknown"
  };
}