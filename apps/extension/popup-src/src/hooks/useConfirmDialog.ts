import { useCallback, useState } from "react";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  onConfirm: () => void;
}





export function useConfirmDialog() {
  const [req, setReq] = useState<ConfirmRequest | null>(null);
  const ask = useCallback((r: ConfirmRequest) => setReq(r), []);
  const close = useCallback(() => setReq(null), []);
  return {
    req,
    ask,
    close,
    open: !!req
  };
}