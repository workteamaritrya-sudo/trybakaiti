export function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return null;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9]{2,64}$/.test(upiId.trim());
}

export function isValidUtr(utr: string): boolean {
  const clean = utr.trim().toUpperCase();
  // Standard NPCI UPI UTR is 12 digits (or 12-22 alphanumeric ref on some PSPs)
  return /^[A-Z0-9]{12,22}$/.test(clean) && /\d{8,}/.test(clean);
}

export interface UpiIntentLinks {
  upiUri: string;
  gpayUri: string;
  phonepeUri: string;
  paytmUri: string;
}

export function buildUpiLinks(params: {
  upiId: string;
  payeeName: string;
  orderId: string;
  eventTitle: string;
  amount: number;
}): UpiIntentLinks {
  const amountStr = Number(params.amount).toFixed(2);
  const note = `TryBakaiti ${params.eventTitle}`.slice(0, 45);
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.payeeName.trim().slice(0, 40) || 'TryBakaiti',
    tr: params.orderId,
    tn: note,
    am: amountStr,
    cu: 'INR',
  }).toString();

  return {
    upiUri: `upi://pay?${query}`,
    gpayUri: `tez://upi/pay?${query}`,
    phonepeUri: `phonepe://pay?${query}`,
    paytmUri: `paytmmp://pay?${query}`,
  };
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}
