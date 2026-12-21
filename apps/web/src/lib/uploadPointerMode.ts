/**
 * Whether an IPFS upload also moves the account pointer. Clients that predate the split omit the flag and keep the
 * legacy behaviour. A client that sends `pointerWrite: false` uploads only, then publishes the pointer with a
 * signature over the CID (POST /api/vault-cid). Only the boolean `false` turns the pointer write off.
 */
export function uploadWritesPointer(body: { pointerWrite?: unknown }): boolean {
  return body.pointerWrite !== false;
}
