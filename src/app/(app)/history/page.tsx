import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { env } from "@/lib/env";
import { gameBySlug } from "@/lib/games/catalog";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; className: string }> = {
  won: { label: "Gagné", className: "bg-[#16c784]/15 text-[#6ee7b7]" },
  cashed_out: { label: "Encaissé", className: "bg-[#16c784]/15 text-[#6ee7b7]" },
  lost: { label: "Perdu", className: "bg-[#ff4d6d]/15 text-[#ff9db0]" },
  pending: { label: "En cours", className: "bg-[#f5c451]/15 text-[#f8d98a]" },
  cancelled: { label: "Annulé", className: "bg-white/10 text-white/60" },
};

export default async function HistoryPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const store = getStore();
  const [bets, stats] = await Promise.all([
    store.listBets(user.id, 60),
    store.getStats(user.id),
  ]);

  const net = stats.won - stats.wagered;

  return (
    <div className="space-y-5">
      <section>
        <p className="label">Historique</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Tes paris</h1>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Paris", value: stats.bets.toLocaleString("fr-FR") },
          { label: "Misé", value: `${Math.round(stats.wagered).toLocaleString("fr-FR")} ${env.currency}` },
          { label: "Gagné", value: `${Math.round(stats.won).toLocaleString("fr-FR")} ${env.currency}` },
          {
            label: "Net",
            value: `${net >= 0 ? "+" : ""}${Math.round(net).toLocaleString("fr-FR")} ${env.currency}`,
            tone: net >= 0 ? "text-[#16c784]" : "text-[#ff8098]",
          },
        ].map((card) => (
          <div key={card.label} className="card-flat p-3.5">
            <p className="text-[10px] uppercase tracking-wider text-white/35">{card.label}</p>
            <p className={`mt-1.5 text-base font-black tabular-nums ${card.tone ?? "text-white"}`}>
              {card.value}
            </p>
          </div>
        ))}
      </section>

      <section className="card p-4 sm:p-5">
        {bets.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-3xl">🎲</p>
            <p className="mt-3 text-sm font-semibold text-white/60">Aucun pari pour l&apos;instant</p>
            <p className="mt-1 text-xs text-white/35">Lance une partie pour voir ton historique ici.</p>
            <Link href="/lobby" className="btn btn-gold mt-5 px-5 py-2.5 text-xs">
              Découvrir les jeux
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {bets.map((bet) => {
              const meta = gameBySlug(bet.game);
              const status = STATUS[bet.status] ?? STATUS.pending;
              return (
                <li key={bet.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-base">
                      {meta?.emoji ?? "🎰"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{meta?.name ?? bet.game}</p>
                      <p className="text-[11px] text-white/35">
                        {new Date(bet.createdAt).toLocaleString("fr-FR", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {" · "}
                        mise {Math.round(bet.stake).toLocaleString("fr-FR")}
                        {bet.multiplier ? ` · ${bet.multiplier.toFixed(2)}x` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${status.className}`}>
                      {status.label}
                    </span>
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        bet.payout > 0 ? "text-[#16c784]" : "text-white/25"
                      }`}
                    >
                      {bet.payout > 0 ? `+${Math.round(bet.payout).toLocaleString("fr-FR")}` : "0"}{" "}
                      {env.currency}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
