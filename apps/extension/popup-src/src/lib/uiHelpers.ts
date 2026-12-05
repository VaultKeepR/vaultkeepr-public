

import { toast } from "sonner";












export function isPasskeyPrfAvailable(): boolean {
  if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
  return true;
}




export function showToast(message: string, type: 'success' | 'error' | 'info' | 'warning' = 'info', duration?: number) {
  const options = duration ? { duration } : undefined;

  switch (type) {
    case 'success':
      toast.success(message, options);
      break;
    case 'error':
      toast.error(message, options);
      break;
    case 'warning':
      toast.warning(message, options);
      break;
    default:
      toast.info(message, options);
  }
}




export function getPasswordStrength(password: string): {strength: number;label: string;color: string;} {
  if (password.length === 0) {
    return { strength: 0, label: 'N/A', color: '#6b7280' };
  }

  let score = 0;


  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;


  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;


  let strength = 0;
  let label = 'Faible';
  let color = '#ef4444';

  if (score >= 6) {
    strength = 3;
    label = 'Fort';
    color = '#22c55e';
  } else if (score >= 4) {
    strength = 2;
    label = 'Moyen';
    color = '#f59e0b';
  } else if (score >= 2) {
    strength = 1;
    label = 'Faible';
    color = '#ef4444';
  }

  return { strength, label, color };
}




export function getEntryTypeIcon(entryType: string) {
  switch (entryType) {
    case 'identity':return 'user';
    case 'password':return 'key';
    case 'card':return 'credit-card';
    case 'note':return 'file-text';
    default:return 'key';
  }
}