import { useEffect, useState } from "react";
import { getTOTPCode, parseTOTPUri, type TOTPAlgorithm } from "@vaultkeepr/core";

export interface TOTPTick {
  code: string | null;
  remaining: number;
}

interface TOTPParams {
  secret: string;
  algorithm: TOTPAlgorithm;
  digits: number;
  period: number;
}

function resolveTotpParams(secret: string, algorithm: string | undefined): TOTPParams | null {
  const trimmed = secret.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("otpauth://")) {
    const parsed = parseTOTPUri(trimmed);
    if (!parsed) return null;
    return {
      secret: parsed.secret,
      algorithm: parsed.algorithm,
      digits: parsed.digits,
      period: parsed.period
    };
  }
  return {
    secret: trimmed,
    algorithm: (algorithm as TOTPAlgorithm) ?? "SHA-1",
    digits: 6,
    period: 30
  };
}

export function totpTick(
  secret: string | undefined,
  algorithm: string | undefined,
  nowSeconds: number
): TOTPTick {
  try {
    const params = secret ? resolveTotpParams(secret, algorithm) : null;
    if (!params) return { code: null, remaining: 0 };
    const code = getTOTPCode(params.secret, params.algorithm, params.digits, params.period);
    return {
      code: code ? code : null,
      remaining: params.period - (nowSeconds % params.period)
    };
  } catch {
    return { code: null, remaining: 0 };
  }
}

export function useTOTP(secret: string | undefined, algorithm: string | undefined): TOTPTick {
  const [tick, setTick] = useState<TOTPTick>(() =>
    totpTick(secret, algorithm, Math.floor(Date.now() / 1000))
  );
  useEffect(() => {
    const refresh = () => {
      const next = totpTick(secret, algorithm, Math.floor(Date.now() / 1000));
      setTick((prev) => (prev.code === next.code && prev.remaining === next.remaining ? prev : next));
    };
    refresh();
    const interval = setInterval(refresh, 1000);
    return () => clearInterval(interval);
  }, [secret, algorithm]);
  return tick;
}
