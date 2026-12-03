export type MomoOperator = "mtn" | "airtel";

/** Normalise un numéro vers E.164. Les numéros locaux congolais (0XXXXXXXX) sont préfixés +242. */
export function normalizePhone(input: unknown): string | null {
  let digits = String(input ?? "").replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);

  if (digits.length === 9 && digits.startsWith("0")) {
    digits = `242${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith("2420")) {
    digits = `242${digits.slice(4)}`;
  }

  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return `+${digits}`;
}

export function parseOperator(input: unknown): MomoOperator | null {
  const value = String(input ?? "").toLowerCase();
  if (value === "mtn" || value === "airtel") return value;
  return null;
}

export function maskPhone(phone: string | null): string {
  if (!phone) return "—";
  if (phone.length < 6) return phone;
  return `${phone.slice(0, 4)} •• •• ${phone.slice(-2)}`;
}
