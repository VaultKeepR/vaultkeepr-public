import { APP_NAME } from "./branding";

/**
 * Append the brand to a page title, unless the title already ends with it.
 *
 * Migration guide titles often name the product ("Migrate from 1Password to
 * VaultKeepR"). Appending the brand unconditionally produced titles such as
 * "… to VaultKeepR | VaultKeepR", which repeats the brand in the SERP snippet.
 */
export function withBrandSuffix(title: string): string {
  const trimmed = title.trim();
  if (trimmed.toLowerCase().endsWith(APP_NAME.toLowerCase())) return trimmed;
  return `${trimmed} | ${APP_NAME}`;
}
