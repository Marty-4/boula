"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

type BetType = "red" | "black" | "even" | "odd" | "low" | "high" | "number";

const OUTSIDE: { id: BetType; label: string; payout: string }[] = [
  { id: "red", label: "Rouge", payout: "2x" },
  { id: "black", label: "Noir", payout: "2x" },
  { id: "even", label: "Pair", payout: "2x" },
  { id: "odd", label: "Impair", payout: "2x" },
  { id: "low", label: "1-18", payout: "2x" },
  { id: "high", label: "19-36", payout: "2x" },
];

export function RouletteGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [bet, setBet] = useState<BetType>("red");
  const [number, setNumber] = useState(7);
  const [busy, setBusy] = useState(false);
  const [spins, setSpins] = useState<{ spin: number; color: string; win: boolean }[]>([]);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const last = spins[0];

  async function play(selected?: BetType, selectedNumber?: number) {
    const betType = selected ?? bet;
    const value = selectedNumber ?? number;
    setBet(betType);
    if (selectedNumber !== undefined) setNumber(selectedNumber);
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{
        balance: number;
        payout: number;
        result: { spin: number; color: string };
      }>("/api/games/roulette/play", {
        method: "POST",
        body: { stake: Number(stake), bet: betType, value },
      });
      setBalance(data.balance);
      setSpins((prev) => [{ spin: data.result.spin, color: data.result.color, win: data.payout > 0 }, ...prev].slice(0, 14));
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text: `${data.result.spin} ${data.result.color === "red" ? "rouge" : data.result.color === "black" ? "noir" : "vert"} — ${
          data.payout > 0 ? `gagné ${formatChips(data.payout)}` : "perdu"
        }`,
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
            <div className="rounded-xl border border-white/10 bg-black/25 p-3">
              <p className="text-[10px] uppercase tracking-wider text-white/35">Pari sélectionné</p>
              <p className="mt-1 text-sm font-bold text-white/80">
                {bet === "number"
                  ? `Numéro ${number} plein`
                  : OUTSIDE.find((item) => item.id === bet)?.label}
              </p>
            </div>
            <button type="button" onClick={() => play()} disabled={busy} className="btn btn-gold w-full py-4 text-base">
              {busy ? "La bille tourne…" : "Lancer la bille"}
            </button>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Roulette européenne</h3>
          <span className="text-[11px] text-white/30">Zéro unique · 37 numéros</span>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <div
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-2xl font-black ${
              !last
                ? "border border-white/10 bg-white/[0.04] text-white/30"
                : last.color === "red"
                  ? "bg-[#e11d48] text-white"
                  : last.color === "black"
                    ? "bg-black text-white ring-1 ring-white/20"
                    : "bg-[#16c784] text-[#04150e]"
            }`}
          >
            {last ? last.spin : "—"}
          </div>
          <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
            {spins.map((item, index) => (
              <span
                key={`${item.spin}-${index}`}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  item.color === "red"
                    ? "bg-[#e11d48]/80 text-white"
                    : item.color === "black"
                      ? "bg-black text-white/80 ring-1 ring-white/15"
                      : "bg-[#16c784]/80 text-[#04150e]"
                }`}
              >
                {item.spin}
              </span>
            ))}
            {spins.length === 0 && <span className="text-[11px] text-white/30">Aucun tour joué</span>}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-1.5">
          {OUTSIDE.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => play(item.id)}
              disabled={busy}
              className={`rounded-xl border px-2 py-3 text-xs font-bold transition ${
                bet === item.id
                  ? "border-[#f5c451]/60 bg-[#f5c451]/10 text-[#f8d98a]"
                  : "border-white/10 bg-white/[0.03] text-white/60 hover:bg-white/[0.07]"
              }`}
            >
              {item.label}
              <span className="ml-1 text-[9px] font-normal text-white/30">{item.payout}</span>
            </button>
          ))}
        </div>

        <div className="mt-5">
          <p className="mb-2 text-[10px] uppercase tracking-wider text-white/35">
            Numéros pleins — paiement 36x
          </p>
          <div className="grid grid-cols-6 gap-1 sm:grid-cols-9">
            <button
              type="button"
              onClick={() => play("number", 0)}
              disabled={busy}
              className={`col-span-1 rounded-lg py-2 text-xs font-bold ${
                bet === "number" && number === 0 ? "ring-2 ring-[#f5c451]" : ""
              } bg-[#16c784]/80 text-[#04150e]`}
            >
              0
            </button>
            {Array.from({ length: 36 }, (_, index) => index + 1).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => play("number", value)}
                disabled={busy}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  RED.has(value) ? "bg-[#e11d48]/80 text-white" : "bg-black text-white/80 ring-1 ring-white/15"
                } ${bet === "number" && number === value ? "ring-2 ring-[#f5c451]" : "hover:brightness-125"}`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </div>
    </GameSection>
  );
}
