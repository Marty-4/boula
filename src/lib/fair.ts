import { createHash, createHmac, randomBytes, randomInt } from "crypto";

/**
 * Provably fair : chaque tour possède un server seed (secret jusqu'à la fin),
 * un hash publié à l'avance, un client seed et un compteur.
 * Les résultats sont dérivés par HMAC-SHA256, vérifiables par le joueur.
 */

export function newServerSeed(): string {
  return randomBytes(32).toString("hex");
}

export function hashSeed(seed: string): string {
  return createHash("sha256").update(seed).digest("hex");
}

/** Nombre flottant dans [0, 1) dérivé de la graine et d'un curseur. */
export function fairFloat(serverSeed: string, clientSeed: string, nonce: number, cursor = 0): number {
  const digest = createHmac("sha256", serverSeed)
    .update(`${clientSeed}:${nonce}:${cursor}`)
    .digest();
  // 4 octets -> entier 32 bits
  const value = digest.readUInt32BE(0);
  return value / 0x1_0000_0000;
}

/** Plusieurs flottants consécutifs (jeux à plusieurs tirages). */
export function fairFloats(serverSeed: string, clientSeed: string, nonce: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => fairFloat(serverSeed, clientSeed, nonce, i));
}

/** Point de crash Aviator : distribution exponentielle tronquée, avantage maison 1 %. */
export function crashPoint(serverSeed: string, clientSeed: string, nonce: number): number {
  const digest = createHmac("sha256", serverSeed).update(`${clientSeed}:${nonce}:crash`).digest("hex");
  const int = parseInt(digest.slice(0, 13), 16); // 52 bits
  const base = int / 2 ** 52; // [0,1)
  // 1 % de tours crashent instantanément à 1.00 (avantage maison)
  if (base < 0.01) return 1;
  const raw = 0.99 / (1 - base * 0.99);
  return Math.max(1, Math.floor(raw * 100) / 100);
}

/** Graine cliente par défaut, fournie par le joueur ou générée. */
export function normalizeClientSeed(input: unknown): string {
  if (typeof input === "string" && input.trim().length >= 1) return input.trim().slice(0, 64);
  return randomBytes(8).toString("hex");
}

/** Entier cryptographique équitable dans [min, max]. */
export function randomIntInclusive(min: number, max: number): number {
  return randomInt(min, max + 1);
}
