"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Risk = "low" | "medium" | "high";

type PlayResponse = {
  balance: number;
  payout: number;
  multiplier: number;
  result: { slot: number; path: number[]; multipliers: number[]; risk: Risk };
};

const SLOT_COLORS: Record<string, string> = {
  high: "bg-[#ff4d6d]/15 text-[#ff9db0]",
  mid: "bg-[#f5c451]/15 text-[#f8d98a]",
  low: "bg-[#16c784]/15 text-[#6ee7b7]",
};

function slotClass(value: number): string {
  if (value >= 3) return SLOT_COLORS.high;
  if (value >= 1) return SLOT_COLORS.mid;
  return SLOT_COLORS.low;
}

export function PlinkoGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [risk, setRisk] = useState<Risk>("medium");
  const [busy, setBusy] = useState(false);
  const [ball, setBall] = useState<{ row: number; x: number } | null>(null);
  const [result, setResult] = useState<PlayResponse["result"] | null>(null);
  const [payout, setPayout] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function drop() {
    setBusy(true);
    setMessage(null);
    setResult(null);
    setPayout(null);
    setBall({ row: 0, x: 50 });
    try {
      const data = await api<PlayResponse>("/api/games/plinko/play", {
        method: "POST",
        body: { stake: Number(stake), risk },
      });
      setBalance(data.balance);

      let rights = 0;
      for (let row = 0; row < data.result.path.length; row += 1) {
        rights += data.result.path[row];
        const offset = rights - (row + 1) / 2;
        setBall({ row: row + 1, x: 50 + offset * (100 / 14) });
        await new Promise((resolve) => setTimeout(resolve, 85));
      }

      setResult(data.result);
      setPayout(data.payout);
      setBall(null);
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text:
          data.payout > 0
            ? `Case ${data.result.slot + 1} · ${data.multiplier}x — ${formatChips(data.payout)}`
            : "Case perdante — retente ta chance",
      });
    } catch (error) {
      setBall(null);
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Mise refusée" });
    } finally {
      setBusy(false);
    }
  }

  const multipliers = result?.multipliers ?? [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33];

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
              <span className="label">Risque</span>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(["low", "medium", "high"] as Risk[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={busy}
                    onClick={() => setRisk(value)}
                    className={`chip text-center ${risk === value ? "chip-active" : ""}`}
                  >
                    {value === "low" ? "Bas" : value === "medium" ? "Moyen" : "Élevé"}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={drop} disabled={busy} className="btn btn-gold w-full py-4 text-base">
              {busy ? "Chute…" : "Lâcher la bille"}
            </button>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Plinko</h3>
          <span className="text-[11px] text-white/30">12 rangées · multiplicateurs jusqu&apos;à 170x</span>
        </div>

        <div className="relative mx-auto mt-5 h-[360px] max-w-xl">
          {Array.from({ length: 12 }, (_, row) =>
            Array.from({ length: row + 3 }, (_, index) => {
              const count = row + 3;
              const left = ((index + 0.5) / count) * 100;
              const top = (row / 12) * 100;
              return (
                <span
                  key={`${row}-${index}`}
                  className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/25"
                  style={{ left: `${left}%`, top: `${top}%` }}
                />
              );
            }),
          )}

          {ball && (
            <span
              className="absolute z-10 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f5c451] shadow-[0_0_18px_rgba(245,196,81,0.9)] transition-all duration-[85ms] ease-linear"
              style={{ left: `${ball.x}%`, top: `${(ball.row / 12) * 100}%` }}
            />
          )}

          <div className="absolute inset-x-0 bottom-0 grid grid-cols-13 gap-0.5" style={{ gridTemplateColumns: "repeat(13, minmax(0, 1fr))" }}>
            {multipliers.map((value, index) => (
              <div
                key={`${index}-${value}`}
                className={`flex h-9 items-center justify-center rounded-md text-[9px] font-black transition ${slotClass(value)} ${
                  result?.slot === index ? "ring-2 ring-white/70" : ""
                }`}
              >
                {value}x
              </div>
            ))}
          </div>
        </div>

        {payout !== null && (
          <p className="mt-3 text-center text-xs text-white/45">
            Dernier lâcher : <span className="font-bold text-white/80">{formatChips(payout)}</span>
          </p>
        )}
      </div>
    </GameSection>
  );
}
