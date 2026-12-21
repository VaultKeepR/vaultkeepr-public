import type { PrfWrappedPassword } from "./store";

export interface PostImportNoticeBlob {
  prfBlob?: PrfWrappedPassword | null;
  kdfMode?: "password" | "prf" | null;
}

export function shouldShowPostImportNotice(blob: PostImportNoticeBlob | null, importSucceeded: boolean): boolean {
  return importSucceeded && !blob?.prfBlob && blob?.kdfMode !== "prf";
}
