



export const DEMO_EMAIL = "user@demo.xyz";
export const DEMO_USERNAME = "DemoUser";
export const DEMO_WALLET = "0x1234...abcd";
export const DEMO_NOTES = "This is a demo secure note.";




export function maskEmail(email: string | undefined): string {
  if (!email) return "";
  return DEMO_EMAIL;
}




export function maskUsername(username: string | undefined): string {
  if (!username) return "";
  return DEMO_USERNAME;
}




export function maskWalletAddress(address: string | undefined): string {
  if (!address) return "";
  return DEMO_WALLET;
}




export function maskNotes(notes: string | undefined): string {
  if (!notes) return "";
  return DEMO_NOTES;
}




export function maskGeneric(text: string | undefined, placeholder: string): string {
  if (!text) return "";
  return placeholder;
}