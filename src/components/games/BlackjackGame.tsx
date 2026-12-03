"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Card = { rank: string; suit: string; hidden?: boolean };

type HandResponse = {
  finished: boolean;
  token?: string | null;
  player: Card[];
  dealer: Card[];
  playerValue: number;
  dealerValue: number;
  outcome?: "win" | "lose" | "push" | "blackjack";
  payout?: number;
  balance: number;
};

function PlayingCard({ card }: { card: Card }) {
  if (card.hidden) {
    return (
      <div className="flex h-20 w-14 items-center justify-center rounded-lg border border-white/15 bg-gradient-to-br from-[#2a1b0d] to-[#120d08] text-lg text-[#f5c451]/50">
        ✦
      </div>
    );
  }
  const red = card.suit === "♥" || card.suit === "♦";
  return (
    <div className="flex h-20 w-14 flex-col justify-between rounded-lg border border-black/10 bg-[#f7f4ea] p-1.5 text-[#16161c] shadow-lg">
      <span className="text-xs font-black">{card.rank}</span>
      <span className={`text-center text-xl leading-none ${red ? "text-[#d11b3f]" : "text-[#16161c]"}`}>
        {card.suit}
      </span>
    </div>
  );
}

const OUTCOME_LABEL: Record<string, string> = {
  win: "Gagné",
  lose: "Perdu",
  push: "Égalité",
  blackjack: "Blackjack !",
};

export function BlackjackGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [hand, setHand] = useState<HandResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function deal() {
    setBusy(true);
    setMessage(null);
    setHand(null);
    try {
      const data = await api<HandResponse>("/api/games/blackjack/deal", {
        method: "POST",
        body: { stake: Number(stake) },
      });
      setHand(data);
      setBalance(data.balance);
      if (data.finished) reportOutcome(data);
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Distribution impossible" });
    } finally {
      setBusy(false);
    }
  }

  async function act(action: "hit" | "stand" | "double") {
    if (!hand?.token) return;
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<HandResponse>("/api/games/blackjack/action", {
        method: "POST",
        body: { token: hand.token, action },
      });
      setHand((prev) => ({ ...data, token: data.token ?? prev?.token }));
      setBalance(data.balance);
      if (data.finished) reportOutcome(data);
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Action impossible" });
    } finally {
      setBusy(false);
    }
  }

  function reportOutcome(data: HandResponse) {
    if (!data.outcome) return;
    setMessage({
      tone: data.outcome === "lose" ? "err" : "ok",
      text:
        data.outcome === "lose"
          ? "Main perdue — retente ta chance"
          : `${OUTCOME_LABEL[data.outcome]} · ${formatChips(data.payout ?? 0)}`,
    });
  }

  const active = Boolean(hand?.token) && !hand?.finished;

  return (
    <GameSection
      aside={
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="label">Miser</span>
            <BalancePill balance={balance} />
          </div>
          <div className="mt-4 space-y-4">
            <StakeField value={stake} onChange={setStake} disabled={active || busy} />
            {!active && (
              <button type="button" onClick={deal} disabled={busy} className="btn btn-gold w-full py-4 text-base">
                {busy ? "Distribution…" : "Distribuer"}
              </button>
            )}
            {active && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => act("hit")} disabled={busy} className="btn btn-green py-3.5 text-sm">
                  Tirer
                </button>
                <button type="button" onClick={() => act("stand")} disabled={busy} className="btn btn-dark py-3.5 text-sm">
                  Rester
                </button>
                <button
                  type="button"
                  onClick={() => act("double")}
                  disabled={busy || (hand?.player.length ?? 0) !== 2}
                  className="btn btn-dark col-span-2 py-2.5 text-xs"
                >
                  Doubler ({formatChips(Number(stake || 0))})
                </button>
              </div>
            )}
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
            <p className="text-[10px] leading-relaxed text-white/30">
              Blackjack payé 3:2 · Égalité remboursée · Le croupier tire à 16 et reste à 17.
            </p>
          </div>
        </div>
      }
    >
      <div className="card p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Blackjack</h3>
          <span className="text-[11px] text-white/30">Sabot de 6 jeux · provably fair</span>
        </div>

        <div className="mt-6 rounded-2xl border border-[#16c784]/15 bg-[radial-gradient(ellipse_at_top,rgba(22,199,132,0.09),transparent_65%)] p-4 sm:p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="label">Croupier</span>
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-bold text-white/70">
                {hand ? hand.dealerValue : "—"}
              </span>
            </div>
            <div className="mt-2 flex min-h-[80px] flex-wrap gap-2">
              {hand ? (
                hand.dealer.map((card, index) => <PlayingCard key={`dealer-${index}`} card={card} />)
              ) : (
                <span className="text-xs text-white/25">En attente de la distribution…</span>
              )}
            </div>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/[0.07]" />
            <span className="text-[9px] uppercase tracking-[0.3em] text-white/25">Table 21</span>
            <div className="h-px flex-1 bg-white/[0.07]" />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="label">Toi</span>
              <span className="rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-bold text-[#f8d98a]">
                {hand ? hand.playerValue : "—"}
              </span>
            </div>
            <div className="mt-2 flex min-h-[80px] flex-wrap gap-2">
              {hand ? (
                hand.player.map((card, index) => <PlayingCard key={`player-${index}`} card={card} />)
              ) : (
                <span className="text-xs text-white/25">Place ta mise pour commencer.</span>
              )}
            </div>
          </div>
        </div>

        {hand?.finished && hand.outcome && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-center text-sm font-bold ${
              hand.outcome === "lose"
                ? "border-[#ff4d6d]/30 bg-[#ff4d6d]/10 text-[#ff9db0]"
                : "border-[#16c784]/30 bg-[#16c784]/10 text-[#6ee7b7]"
            }`}
          >
            {OUTCOME_LABEL[hand.outcome]} · {formatChips(hand.payout ?? 0)}
          </div>
        )}
      </div>
    </GameSection>
  );
}
