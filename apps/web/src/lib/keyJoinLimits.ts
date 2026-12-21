/**
 * Maximum serialized key-join blob accepted by POST /api/key-join (JSON characters).
 * Shared by the route and the web transport so an oversized account key fails before any request.
 */
export const JOIN_MAX_BLOB_BYTES = 4096;
