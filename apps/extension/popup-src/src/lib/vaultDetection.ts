


















export const VAULT_EXISTS_KEYS = [
"vaultKeeperExtensionBackup",
"vaultKeeperPrfCredentials",
"vaultKeeperUserId"] as
const;

export type VaultExistsKey = (typeof VAULT_EXISTS_KEYS)[number];

interface ChromeStorageLike {
  storage?: {
    local?: {
      get: (
      keys: string[] | string,
      callback: (data: Record<string, unknown>) => void)
      => void;
    };
  };
}






export function checkVaultExistsLocalAsync(
chromeRef: ChromeStorageLike | undefined = typeof chrome !==
"undefined" ?
chrome as unknown as ChromeStorageLike :
undefined)
: Promise<boolean> {
  return new Promise((resolve) => {
    try {
      if (!chromeRef?.storage?.local) {
        resolve(false);
        return;
      }
      chromeRef.storage.local.get(
        VAULT_EXISTS_KEYS as unknown as string[],
        (data) => {
          const found =
          !!data?.["vaultKeeperExtensionBackup"] ||
          Array.isArray(data?.["vaultKeeperPrfCredentials"]) &&
          (data["vaultKeeperPrfCredentials"] as unknown[]).length > 0 ||
          !!data?.["vaultKeeperUserId"];
          resolve(found);
        }
      );
    } catch {
      resolve(false);
    }
  });
}