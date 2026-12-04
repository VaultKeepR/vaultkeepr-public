declare module "autofill-store/biometric" {
  const BiometricKeyStore: {
    saveSecrets(json: string): Promise<boolean>;
    hasSecrets(): boolean;
    unlockSecrets(title: string, cancel: string): Promise<string | null>;
    clearSecrets(): Promise<void>;
  };
  export default BiometricKeyStore;
}
