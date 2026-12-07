import { createHmac, timingSafeEqual } from "crypto";
import { env } from "./env";

function gameStateSecret(): string {
  if (env.gameStateSecret) return env.gameStateSecret;
  if (process.env.NODE_ENV !== "production") return "boula-dev-game-state";
  throw new Error("GAME_STATE_SECRET n'est pas configuré");
}

export function signToken(payload: Record<string, unknown>, ttlMs = 30 * 60 * 1000): string {
  const body = { ...payload, exp: Date.now() + ttlMs };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const signature = createHmac("sha256", gameStateSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyToken<T extends Record<string, unknown>>(token: unknown): T | null {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;

  let secret: string;
  try {
    secret = gameStateSecret();
  } catch {
    return null;
  }

  const expected = createHmac("sha256", secret).update(encoded).digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T & { exp?: number };
    if (typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
