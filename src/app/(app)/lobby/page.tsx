import Link from "next/link";
import { AviatorLiveBanner } from "@/components/AviatorLiveBanner";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { CATEGORY_LABELS, GAMES, type GameCategory } from "@/lib/games/catalog";

export const dynamic = "force-dynamic";

const ORDER: GameCategory[] = ["exclusif", "instantane", "table", "machine"];

export default async function LobbyPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const store = getStore();
  const [balance, stats] = await Promise.all([
    store.getBalance(user.id),
    store.getStats(user.id),
  ]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="label">Lobby</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
            Prêt à décoller&nbsp;?
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/wallet" className="btn btn-gold px-4 py-2.5 text-xs">
            Déposer
          </Link>
          <Link href="/wallet?tab=withdraw" className="btn btn-dark px-4 py-2.5 text-xs">
            Retirer
          </Link>
        </div>
      </section>

      <AviatorLiveBanner />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Solde disponible", value: `${Math.round(balance).toLocaleString("fr-FR")} FCFA`, tone: "text-[#f8d98a]" },
          { label: "Total misé", value: `${Math.round(stats.wagered).toLocaleString("fr-FR")} FCFA`, tone: "text-white" },
          { label: "Total gagné", value: `${Math.round(stats.won).toLocaleString("fr-FR")} FCFA`, tone: "text-[#16c784]" },
          { label: "Paris joués", value: stats.bets.toLocaleString("fr-FR"), tone: "text-white" },
        ].map((card) => (
          <div key={card.label} className="card-flat p-3.5">
            <p className="text-[10px] uppercase tracking-wider text-white/35">{card.label}</p>
            <p className={`mt-1.5 text-lg font-black tabular-nums ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </section>

      {ORDER.map((category) => {
        const games = GAMES.filter((game) => game.category === category);
        if (games.length === 0) return null;
        return (
          <section key={category}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">{CATEGORY_LABELS[category]}</h2>
              <span className="text-[11px] text-white/30">{games.length} jeux</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {games.map((game) => (
                <Link
                  key={game.slug}
                  href={`/game/${game.slug}`}
                  className="card group relative overflow-hidden p-4 transition hover:-translate-y-0.5 hover:border-white/20"
                >
                  <div
                    className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full opacity-25 blur-2xl transition group-hover:opacity-60"
                    style={{ background: game.accent }}
                  />
                  <div className="flex items-start justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-lg">
                      {game.emoji}
                    </span>
                    {game.badge && (
                      <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[8px] font-black tracking-wider text-white/60">
                        {game.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-sm font-bold">{game.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-white/40">
                    {game.tagline}
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[10px] font-bold text-white/30">
                    <span>Jouer</span>
                    <span className="transition group-hover:translate-x-0.5">→</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}

      <section className="card-flat flex flex-col gap-3 p-4 text-xs leading-relaxed text-white/40 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-bold text-white/70">Provably fair.</span> Chaque résultat est dérivé
          d&apos;une graine serveur hachée avant la mise et d&apos;une graine cliente : vérifiable
          après le tour, impossible à manipuler.
        </p>
        <Link href="/account" className="shrink-0 text-[#f5c451] hover:underline">
          En savoir plus →
        </Link>
      </section>
    </div>
  );
}
