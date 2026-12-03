import { env } from "./env";

/** Les montants sont stockés en unités entières de la devise (XAF : pas de centimes). */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatMoney(value: number, withCurrency = true): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: Number.isInteger(safe) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return withCurrency ? `${formatted} ${env.currency}` : formatted;
}

export function parseAmount(input: unknown): number | null {
  const value = typeof input === "string" ? Number(input.replace(/[^\d.,-]/g, "").replace(",", ".")) : Number(input);
  if (!Number.isFinite(value)) return null;
  const rounded = roundMoney(value);
  if (rounded <= 0) return null;
  return rounded;
}

export function clampMultiplier(value: number): number {
  return Math.max(1, Math.min(1_000_000, value));
}

/** Convertit un multiplicateur en gain (arrondi à l'unité de la devise). */
export function payoutFor(stake: number, multiplier: number): number {
  return Math.max(0, Math.round(stake * multiplier));
}
