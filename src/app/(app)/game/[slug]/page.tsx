import Link from "next/link";
import { notFound } from "next/navigation";
import type { ComponentType } from "react";
import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { gameBySlug } from "@/lib/games/catalog";
import { AviatorGame } from "@/components/games/AviatorGame";
import { DiceGame } from "@/components/games/DiceGame";
import { MinesGame } from "@/components/games/MinesGame";
import { PlinkoGame } from "@/components/games/PlinkoGame";
import { LimboGame } from "@/components/games/LimboGame";
import { WheelGame } from "@/components/games/WheelGame";
import { CoinflipGame } from "@/components/games/CoinflipGame";
import { RouletteGame } from "@/components/games/RouletteGame";
import { BlackjackGame } from "@/components/games/BlackjackGame";
import { SlotsGame } from "@/components/games/SlotsGame";

export const dynamic = "force-dynamic";

const REGISTRY: Record<string, ComponentType<{ initialBalance: number }>> = {
  aviator: AviatorGame,
  mines: MinesGame,
  plinko: PlinkoGame,
  dice: DiceGame,
  limbo: LimboGame,
  wheel: WheelGame,
  coinflip: CoinflipGame,
  roulette: RouletteGame,
  blackjack: BlackjackGame,
  slots: SlotsGame,
};

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meta = gameBySlug(slug);
  const Game = REGISTRY[slug];
  if (!meta || !Game) notFound();

  const user = await getSessionUser();
  if (!user) return null;

  const balance = await getStore().getBalance(user.id);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            href="/lobby"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-sm text-white/60 transition hover:bg-white/[0.08]"
            aria-label="Retour au lobby"
          >
            ←
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black tracking-tight">{meta.name}</h1>
              <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/45">
                {meta.category}
              </span>
            </div>
            <p className="text-[11px] text-white/35">{meta.tagline}</p>
          </div>
        </div>
        <span className="rounded-full border border-[#16c784]/25 bg-[#16c784]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#6ee7b7]">
          Provably fair
        </span>
      </div>

      <Game initialBalance={balance} />
    </div>
  );
}
