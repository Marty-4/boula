"use client";

import { useEffect, useRef, useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

const SYMBOLS = ["7️⃣", "💎", "🔔", "🍫", "🍒"];

const PAYTABLE = [
  { symbols: "7️⃣ 7️⃣ 7️⃣", label: "Trois 7", payout: "25x" },
  { symbols: "💎 💎 💎", label: "Trois diamants", payout: "15x" },
  { symbols: "🔔 🔔 🔔", label: "Trois cloches", payout: "10x" },
  { symbols: "🍫 🍫 🍫", label: "Trois barres", payout: "6x" },
  { symbols: "🍒 🍒 🍒", label: "Trois cerises", payout: "4x" },
  { symbols: "🍒 🍒 —", label: "Une paire", payout: "1x" },
];

export function SlotsGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [reels, setReels] = useState<string[]>(["🍒", "🔔", "7️⃣"]);
  const [spinning, setSpinning] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  async function spin() {
    if (spinning) return;
    setSpinning(true);
    setMessage(null);
    intervalRef.current = setInterval(() => {
      setReels([
        SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
        SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
        SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
      ]);
    }, 90);

    try {
      const [data] = await Promise.all([
        api<{
          balance: number;
          payout: number;
          multiplier: number;
          result: { emojis: string[] };
        }>("/api/games/slots/play", { method: "POST", body: { stake: Number(stake) } }),
        new Promise((resolve) => setTimeout(resolve, 900)),
      ]);

      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      setReels(data.result.emojis);
      setBalance(data.balance);
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text:
          data.payout > 0
            ? `${data.multiplier}x — gagné ${formatChips(data.payout)}`
            : "Aucune ligne gagnante — retente",
      });
    } catch (error) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Mise refusée" });
    } finally {
      setSpinning(false);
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
            <StakeField value={stake} onChange={setStake} disabled={spinning} />
            <button type="button" onClick={spin} disabled={spinning} className="btn btn-gold w-full py-4 text-base">
              {spinning ? "Ça tourne…" : "Tourner les rouleaux"}
            </button>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>

          <div className="mt-5 border-t border-white/[0.06] pt-3">
            <p className="label">Table des gains</p>
            <ul className="mt-2 space-y-1.5">
              {PAYTABLE.map((row) => (
                <li key={row.label} className="flex items-center justify-between text-[11px] text-white/45">
                  <span className="tracking-wider">{row.symbols}</span>
                  <span className="font-bold text-white/70">{row.payout}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      }
    >
      <div className="card relative overflow-hidden p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Slots Boula</h3>
          <span className="text-[11px] text-white/30">3 rouleaux · RTP ~96 %</span>
        </div>

        <div className="relative mt-6 rounded-2xl border border-[#f5c451]/25 bg-[radial-gradient(ellipse_at_center,rgba(245,196,81,0.12),transparent_70%)] p-5">
          <div className="pointer-events-none absolute inset-x-6 top-1/2 h-px -translate-y-1/2 bg-[#f5c451]/30" />
          <div className="grid grid-cols-3 gap-3">
            {reels.map((symbol, index) => (
              <div
                key={index}
                className={`flex h-28 items-center justify-center rounded-xl border border-white/10 bg-black/50 text-5xl shadow-inner ${
                  spinning ? "animate-pulse" : ""
                }`}
              >
                {symbol}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {["25x", "15x", "10x"].map((value, index) => (
            <div key={value} className="card-flat py-2">
              <p className="text-lg">{SYMBOLS[index]}</p>
              <p className="text-[10px] font-bold text-white/50">{value}</p>
            </div>
          ))}
        </div>

        <p className="mt-4 text-center text-[11px] text-white/30">
          Trois symboles identiques paient le jackpot, une paire rembourse la mise.
        </p>
      </div>
    </GameSection>
  );
}
