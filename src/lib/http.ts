import { NextResponse } from "next/server";

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export function jsonOk<T extends Record<string, unknown>>(data: T = {} as T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, ...data }, init);
}

/** Refuse les requêtes mutantes venant d'une autre origine (CSRF). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // fetch same-origin sans Origin (mobile / curl)
  const host = request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const store = globalThis as unknown as { __boulaRate?: Map<string, number[]> };
  if (!store.__boulaRate) store.__boulaRate = new Map();
  const now = Date.now();
  const hits = (store.__boulaRate.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) return false;
  hits.push(now);
  store.__boulaRate.set(key, hits);
  return true;
}
