




export type CardBrand = "visa" | "mastercard" | "amex" | "discover" | "diners" | "jcb" | "unionpay" | "unknown";

const BRAND_PATTERNS: Array<{brand: CardBrand;prefix: RegExp;lengths: number[];}> = [
{ brand: "visa", prefix: /^4/, lengths: [13, 16, 19] },
{ brand: "mastercard", prefix: /^(5[1-5]|2[2-7])/, lengths: [16] },
{ brand: "amex", prefix: /^3[47]/, lengths: [15] },
{ brand: "discover", prefix: /^(6011|65|64[4-9]|622)/, lengths: [16, 19] },
{ brand: "diners", prefix: /^(300|301|302|303|304|305|36|38|39)/, lengths: [14, 16, 19] },
{ brand: "jcb", prefix: /^35(2[89]|[3-8])/, lengths: [16, 19] },
{ brand: "unionpay", prefix: /^62/, lengths: [16, 19] }];






export function detectCardBrand(cardNumber: string): CardBrand {
  const digits = cardNumber.replace(/\D/g, "");

  for (const { brand, prefix, lengths } of BRAND_PATTERNS) {
    if (prefix.test(digits) && lengths.includes(digits.length)) return brand;
  }

  for (const { brand, prefix } of BRAND_PATTERNS) {
    if (prefix.test(digits)) return brand;
  }
  return "unknown";
}





export function luhnCheck(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;

  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}




export function getCardBrandName(brand: CardBrand): string {
  const names: Record<CardBrand, string> = {
    visa: "Visa",
    mastercard: "Mastercard",
    amex: "American Express",
    discover: "Discover",
    diners: "Diners Club",
    jcb: "JCB",
    unionpay: "UnionPay",
    unknown: "Card"
  };
  return names[brand];
}





export function formatCardNumber(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, "");
  const brand = detectCardBrand(digits);
  if (brand === "amex") {
    return digits.replace(/^(\d{4})(\d{6})(\d{5})$/, "$1 $2 $3");
  }
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}