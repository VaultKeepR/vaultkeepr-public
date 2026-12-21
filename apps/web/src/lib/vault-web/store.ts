export interface PrfWrappedPassword {
  blob: string;
  credentialId: string;
}

export type BackupStatus = "saved" | "pending" | "failed";

export interface StoredPrfCredential {
  credentialId: string;
  deviceName: string;
  createdAt: string;
}

export interface StoredVaultBlob {
  payloadJson: string;
  kdfMode: "password" | "prf";
  prfBlob?: PrfWrappedPassword | null;
  prfCredentialId: string | null;
  prfCredentials?: StoredPrfCredential[] | null;
  backupEnvelope?: string | null;
  /** True when the local vault is sealed under a secret the user never chose (PRF or paired passkey vault). */
  requiresBackupPassword?: boolean | null;
  prfSaltHex: string | null;
  kdfSaltHex: string | null;
  pairWalletAddress: string | null;
  syncWalletAddress: string | null;
  syncLastUpdatedAt: number | null;
  syncBaseJson: string | null;
  pairSecretKey: string | null;
  createdAt: number;
  updatedAt: number;
  cloudCid: string | null;
  backupStatus?: BackupStatus | null;
  backupError?: string | null;
  backupStatusAt?: number | null;
}

export interface VaultStore {
  get(): Promise<StoredVaultBlob | null>;
  put(blob: StoredVaultBlob): Promise<void>;
  clear(): Promise<void>;
}

export function createMemoryVaultStore(): VaultStore {
  let blob: StoredVaultBlob | null = null;
  return {
    async get() {
      return blob;
    },
    async put(next) {
      blob = next;
    },
    async clear() {
      blob = null;
    }
  };
}