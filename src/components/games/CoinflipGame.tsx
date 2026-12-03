"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Side = "heads" | "tails";

export function CoinflipGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [choice, setChoice] = useState<Side>("heads");
  const [busy, setBusy] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [result, setResult] = useState<{ value: Side; win: boolean; payout: number } | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function play(side: Side) {
    setChoice(side);
    setBusy(true);
    setFlipping(true);
    setMessage(null);
    setResult(null);
    try {
      const [data] = await Promise.all([
        api<{ balance: number; result: { value: Side }; payout: number }>("/api/games/coinflip/play", {
          method: "POST",
          body: { stake: Number(stake), choice: side },
        }),
        new Promise((resolve) => setTimeout(resolve, 1100)),
      ]);
      setBalance(data.balance);
      setResult({ value: data.result.value, win: data.payout > 0, payout: data.payout });
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text:
          data.payout > 0
            ? `${data.result.value === "heads" ? "Pile" : "Face"} — gagné ${formatChips(data.payout)}`
            : `${data.result.value === "heads" ? "Pile" : "Face"} — perdu`,
      });
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Mise refusée" });
    } finally {
      setBusy(false);
      setFlipping(false);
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
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] text-white/45">
              Gain : <span className="font-bold text-[#f8d98a]">1.98x</span> · soit{" "}
              {formatChips(Math.round(Number(stake || 0) * 1.98))}
            </div>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Coinflip</h3>
          <span className="text-[11px] text-white/30">Pile ou face · 50 / 50</span>
        </div>

        <div className="mt-8 flex flex-col items-center">
          <div
            className={`flex h-36 w-36 items-center justify-center rounded-full border-4 text-6xl shadow-2xl ${
              flipping ? "animate-coin" : ""
            } ${
              result?.win
                ? "border-[#16c784]/50 bg-[#16c784]/10"
                : result
                  ? "border-[#ff4d6d]/50 bg-[#ff4d6d]/10"
                  : "border-[#f5c451]/40 bg-gradient-to-br from-[#f8d98a]/20 to-[#c98a1b]/10"
            }`}
          >
            {result ? (result.value === "heads" ? "🪙" : "🎭") : "🪙"}
          </div>
          <p className="mt-4 text-sm font-bold text-white/70">
            {result
              ? `${result.value === "heads" ? "Pile" : "Face"} · ${result.win ? "gagné" : "perdu"}`
              : "Choisis ton côté"}
          </p>

          <div className="mt-8 grid w-full max-w-md grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => play("heads")}
              disabled={busy}
              className={`btn py-4 text-base ${
                choice === "heads" ? "btn-gold" : "btn-dark"
              }`}
            >
              Pile
            </button>
            <button
              type="button"
              onClick={() => play("tails")}
              disabled={busy}
              className={`btn py-4 text-base ${
                choice === "tails" ? "btn-gold" : "btn-dark"
              }`}
            >
              Face
            </button>
          </div>
        </div>
      </div>
    </GameSection>
  );
}
