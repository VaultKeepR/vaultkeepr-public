declare module "autofill-store" {
  const AutofillStore: {
    saveCredentials(json: string): boolean;
    clearCredentials(): void;
    hasCredentials(): boolean;
    isAutofillActive(): boolean;
    openAutofillSettings(): void;
    savePasskeys(json: string): boolean;
    clearPasskeys(): void;
    hasPasskeys(): boolean;
    becomeCredentialProvider(): boolean;
  };
  export default AutofillStore;
}
