export function formatChips(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(safe)} FCFA`;
}

export function formatMultiplier(value: number): string {
  return `${value.toFixed(2)}x`;
}

export async function api<T = Record<string, unknown>>(
  path: string,
  init?: Omit<RequestInit, "body"> & { body?: unknown },
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    /* réponse vide */
  }

  if (!response.ok || payload.ok === false) {
    throw new Error(typeof payload.error === "string" ? payload.error : "Une erreur est survenue");
  }
  return payload as T;
}

export function announceBalance(balance: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("boula:balance", { detail: balance }));
}
