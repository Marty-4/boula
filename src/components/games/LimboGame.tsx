"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

export function LimboGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [target, setTarget] = useState("2.00");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ value: number; win: boolean; payout: number } | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const targetValue = Math.max(1.01, Number(target) || 1.01);
  const potential = Math.round(Number(stake || 0) * targetValue);

  async function play() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{
        balance: number;
        result: { value: number };
        payout: number;
      }>("/api/games/limbo/play", {
        method: "POST",
        body: { stake: Number(stake), target: targetValue },
      });
      setBalance(data.balance);
      setOutcome({ value: data.result.value, win: data.payout > 0, payout: data.payout });
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text:
          data.payout > 0
            ? `Résultat ${data.result.value.toFixed(2)}x — gagné ${formatChips(data.payout)}`
            : `Résultat ${data.result.value.toFixed(2)}x — sous l'objectif`,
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
              <label className="label" htmlFor="target">
                Multiplicateur visé
              </label>
              <input
                id="target"
                type="number"
                step={0.1}
                min={1.01}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                className="field mt-2 font-bold"
              />
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[1.5, 2, 5, 10].map((value) => (
                  <button key={value} type="button" onClick={() => setTarget(value.toFixed(2))} className="chip">
                    {value}x
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={play} disabled={busy} className="btn btn-gold w-full py-4 text-base">
              {busy ? "Tirage…" : `Jouer pour ${formatChips(potential)}`}
            </button>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card relative overflow-hidden p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Limbo</h3>
          <span className="text-[11px] text-white/30">Objectif {targetValue.toFixed(2)}x</span>
        </div>

        <div className="relative mt-10 flex h-64 flex-col items-center justify-center">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(244,114,182,0.12),transparent_65%)]" />
          <p
            className={`relative text-7xl font-black tabular-nums transition ${
              outcome === null ? "text-white/25" : outcome.win ? "text-[#6ee7b7]" : "text-[#ff9db0]"
            }`}
          >
            {outcome === null ? "0.00x" : `${outcome.value.toFixed(2)}x`}
          </p>
          <p className="relative mt-3 text-[11px] uppercase tracking-[0.3em] text-white/35">
            {outcome === null ? "Prêt à décoller" : outcome.win ? "Objectif atteint" : "Sous l'objectif"}
          </p>
          <div className="relative mt-8 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#f472b6] to-[#f5c451] transition-all duration-500"
              style={{
                width: `${Math.min(100, ((outcome?.value ?? 1) / Math.max(2, targetValue * 2)) * 100)}%`,
              }}
            />
            <div
              className="absolute top-1/2 h-4 w-[2px] -translate-y-1/2 bg-white/60"
              style={{ left: `${Math.min(100, (targetValue / Math.max(2, targetValue * 2)) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </GameSection>
  );
}
