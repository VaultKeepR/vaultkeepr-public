




const API_BASE =
typeof window !== "undefined" && (window as unknown as {VAULT_APP_URL?: string;}).VAULT_APP_URL ||
"https://app.vaultkeepr.xyz";

export interface AliasItem {
  id: string;
  address: string;
  siteName: string | null;
  active: boolean;
  createdAt?: string;
}

export interface AliasListResponse {
  mainAddress: string | null;
  mainAliasActive?: boolean | null;
  aliases: AliasItem[];
}

export interface AliasCreateResponse {
  id: string;
  address: string;
  siteName: string | null;
  active: boolean;
}

export type AliasAuth =
{signature: string;message: string;} |
{delegationSignature: string;sessionId: string;expiryTimestamp: number;};

type AliasApiErr = {error?: string;detail?: string;};

function throwFromAliasApi(res: Response, body: unknown): never {
  const err = body as AliasApiErr;
  const base = err.error || `HTTP ${res.status}`;
  const detail = typeof err.detail === "string" && err.detail.trim() ? err.detail.trim() : "";
  throw new Error(detail ? `${base}\n${detail}` : base);
}

function authParams(wallet: string, auth: AliasAuth): string {
  const w = `wallet=${encodeURIComponent(wallet)}`;
  if ("delegationSignature" in auth) {
    return `${w}&delegationSignature=${encodeURIComponent(auth.delegationSignature)}&sessionId=${encodeURIComponent(auth.sessionId)}&expiryTimestamp=${auth.expiryTimestamp}`;
  }
  return `${w}&signature=${encodeURIComponent(auth.signature)}&message=${encodeURIComponent(auth.message)}`;
}

export async function fetchAliases(walletAddress: string, auth: AliasAuth): Promise<AliasListResponse> {
  const url = `${API_BASE}/api/alias?${authParams(walletAddress, auth)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throwFromAliasApi(res, await res.json().catch(() => ({})));
  }
  return res.json();
}

export async function createAlias(
walletAddress: string,
auth: AliasAuth,
realDestination: string,
siteName?: string | null,
licenseKey?: string | null)
: Promise<AliasCreateResponse> {
  const body: Record<string, unknown> = {
    walletAddress,
    realDestination,
    siteName: siteName || null,
    ...(licenseKey ? { licenseKey } : {}),
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throwFromAliasApi(res, await res.json().catch(() => ({})));
  }
  return res.json();
}

export async function setMainAliasActive(
walletAddress: string,
auth: AliasAuth,
mainAliasActive: boolean)
: Promise<{ok: boolean;mainAliasActive: boolean;}> {
  const body: Record<string, unknown> = {
    walletAddress,
    mainAliasActive,
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias/main`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throwFromAliasApi(res, await res.json().catch(() => ({})));
  }
  return res.json();
}

export async function setAliasActive(
aliasId: string,
walletAddress: string,
auth: AliasAuth,
active: boolean)
: Promise<{ok: boolean;active: boolean;}> {
  const body: Record<string, unknown> = {
    walletAddress,
    active,
    ...("delegationSignature" in auth ?
    { delegationSignature: auth.delegationSignature, sessionId: auth.sessionId, expiryTimestamp: auth.expiryTimestamp } :
    { signature: auth.signature, message: auth.message })
  };
  const res = await fetch(`${API_BASE}/api/alias/${aliasId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throwFromAliasApi(res, await res.json().catch(() => ({})));
  }
  return res.json();
}

export async function deleteAlias(aliasId: string, walletAddress: string, auth: AliasAuth): Promise<{ok: boolean;}> {
  const url = `${API_BASE}/api/alias/${aliasId}?${authParams(walletAddress, auth)}`;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) {
    throwFromAliasApi(res, await res.json().catch(() => ({})));
  }
  return res.json();
}