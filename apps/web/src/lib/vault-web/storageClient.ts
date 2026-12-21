export async function fetchVaultStorage(id: string): Promise<string> {
  const res = await fetch(`/api/storage/get?id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(`storage-fetch-failed-${res.status}`);
  }
  return res.text();
}
