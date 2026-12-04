export declare function encryptPasswordForPrf(
  password: string,
  prfKey: string,
  credentialId?: string
): Promise<string>;

export declare function decryptPasswordFromPrf(
  encryptedBlob: string,
  prfKey: string,
  credentialId?: string
): Promise<string>;

export declare function isPrfEncryptedBlob(value: unknown): boolean;
