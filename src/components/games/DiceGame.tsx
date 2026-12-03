"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Direction = "over" | "under";

export function DiceGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [target, setTarget] = useState(50);
  const [direction, setDirection] = useState<Direction>("over");
  const [busy, setBusy] = useState(false);
  const [lastRoll, setLastRoll] = useState<number | null>(null);
  const [won, setWon] = useState<boolean | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const chance = direction === "over" ? (100 - target) / 100 : target / 100;
  const multiplier = Math.max(1.01, Math.floor((0.99 / chance) * 100) / 100);
  const potential = Math.round(Number(stake || 0) * multiplier);

  async function play() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{
        balance: number;
        result: { roll: number };
        payout: number;
        multiplier: number;
      }>("/api/games/dice/play", {
        method: "POST",
        body: { stake: Number(stake), target, direction },
      });
      setBalance(data.balance);
      setLastRoll(data.result.roll);
      const isWin = data.payout > 0;
      setWon(isWin);
      setMessage({
        tone: isWin ? "ok" : "err",
        text: isWin
          ? `Roll ${data.result.roll} — gagné ${formatChips(data.payout)} (${data.multiplier}x)`
          : `Roll ${data.result.roll} — perdu`,
      });
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Mise refusée" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <GameSection
      aside={
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="label">Miser</span>
            <BalancePill balance={balance} />
          </div>
          <div className="mt-4 space-y-4">
            <StakeField value={stake} onChange={setStake} disabled={busy} />

            <div>
              <div className="flex items-center justify-between">
                <span className="label">Multiplicateur</span>
                <span className="text-lg font-black text-[#f8d98a]">{multiplier.toFixed(2)}x</span>
              </div>
              <p className="mt-1 text-[11px] text-white/35">
                Chance de gagner {(chance * 100).toFixed(2)} % · gain max {formatChips(potential)}
              </p>
            </div>

            <button type="button" onClick={play} disabled={busy} className="btn btn-gold w-full py-4 text-base">
              {busy ? "Lancer…" : "Lancer le dé"}
            </button>

            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Dice — plus ou moins</h3>
          <span className="text-[11px] text-white/30">RNG serveur · provably fair</span>
        </div>

        <div className="mt-8 flex flex-col items-center">
          <div
            className={`flex h-32 w-32 items-center justify-center rounded-3xl border text-5xl font-black tabular-nums transition ${
              won === null
                ? "border-white/10 bg-white/[0.03] text-white/70"
                : won
                  ? "border-[#16c784]/40 bg-[#16c784]/10 text-[#6ee7b7]"
                  : "border-[#ff4d6d]/40 bg-[#ff4d6d]/10 text-[#ff9db0]"
            }`}
          >
            {lastRoll === null ? "—" : lastRoll.toFixed(2)}
          </div>
          <p className="mt-3 text-xs text-white/40">
            Objectif : {direction === "over" ? `> ${target}` : `< ${target}`}
          </p>
        </div>

        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between text-[11px] text-white/40">
            <span>1</span>
            <span className="font-bold text-white/70">Seuil : {target}</span>
            <span>100</span>
          </div>
          <input
            type="range"
            min={5}
            max={95}
            value={target}
            onChange={(event) => setTarget(Number(event.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-[#f5c451]"
            style={{
              background: `linear-gradient(90deg, ${direction === "under" ? "#f5c451" : "rgba(255,255,255,0.1)"} ${target}%, rgba(255,255,255,0.1) ${target}%, ${direction === "over" ? "#f5c451" : "rgba(255,255,255,0.1)"} 100%)`,
            }}
          />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDirection("under")}
              className={`rounded-xl border py-3 text-sm font-bold transition ${
                direction === "under"
                  ? "border-[#f5c451]/60 bg-[#f5c451]/10 text-[#f8d98a]"
                  : "border-white/10 bg-white/[0.03] text-white/45"
              }`}
            >
              Moins de {target}
            </button>
            <button
              type="button"
              onClick={() => setDirection("over")}
              className={`rounded-xl border py-3 text-sm font-bold transition ${
                direction === "over"
                  ? "border-[#f5c451]/60 bg-[#f5c451]/10 text-[#f8d98a]"
                  : "border-white/10 bg-white/[0.03] text-white/45"
              }`}
            >
              Plus de {target}
            </button>
          </div>
        </div>
      </div>
    </GameSection>
  );
}
