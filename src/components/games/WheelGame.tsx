"use client";

import { useMemo, useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Risk = "low" | "medium" | "high";

const SEGMENTS: Record<Risk, number[]> = {
  low: [0, 1.2, 1.5, 2, 3, 1.2, 0, 1.2, 1.5, 1.2, 2, 1.2],
  medium: [0, 1.5, 2, 3, 5, 1.5, 0, 2, 10, 1.5, 25, 0],
  high: [0, 3, 6, 12, 30, 100, 0, 3, 6, 12, 0, 0],
};

export function WheelGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [risk, setRisk] = useState<Risk>("medium");
  const [busy, setBusy] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<{ value: number; payout: number } | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const segments = SEGMENTS[risk];
  const slice = 360 / segments.length;

  const background = useMemo(() => {
    const colors = ["#2a0f18", "#3a2410", "#12251d", "#1c1c2a"];
    return `conic-gradient(${segments
      .map((value, index) => {
        const color = value === 0 ? "#1a1114" : value >= 10 ? "#7a4d0d" : value >= 3 ? "#3c2a0e" : value >= 2 ? "#12342a" : colors[index % colors.length];
        return `${color} ${index * slice}deg ${(index + 1) * slice}deg`;
      })
      .join(", ")})`;
  }, [segments, slice]);

  async function spin() {
    setBusy(true);
    setMessage(null);
    setResult(null);
    try {
      const data = await api<{ balance: number; payout: number; result: { index: number; value: number } }>(
        "/api/games/wheel/play",
        { method: "POST", body: { stake: Number(stake), risk } },
      );
      setBalance(data.balance);
      const target = 360 * 5 - (data.result.index * slice + slice / 2);
      setRotation((prev) => prev + target);
      await new Promise((resolve) => setTimeout(resolve, 2600));
      setResult({ value: data.result.value, payout: data.payout });
      setMessage({
        tone: data.payout > 0 ? "ok" : "err",
        text:
          data.payout > 0
            ? `${data.result.value}x — gagné ${formatChips(data.payout)}`
            : "Segment vide — perdu",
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
              <span className="label">Risque</span>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {(["low", "medium", "high"] as Risk[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRisk(value);
                      setResult(null);
                      setMessage(null);
                    }}
                    className={`chip text-center ${risk === value ? "chip-active" : ""}`}
                  >
                    {value === "low" ? "Bas" : value === "medium" ? "Moyen" : "Élevé"}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={spin} disabled={busy} className="btn btn-gold w-full py-4 text-base">
              {busy ? "La roue tourne…" : "Tourner la roue"}
            </button>
            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-5 sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Wheel</h3>
          <span className="text-[11px] text-white/30">
            {risk === "high" ? "Jusqu'à 100x" : risk === "medium" ? "Jusqu'à 25x" : "Jusqu'à 3x"}
          </span>
        </div>

        <div className="relative mx-auto mt-6 flex h-[300px] w-[300px] items-center justify-center sm:h-[340px] sm:w-[340px]">
          <div className="absolute -top-1 z-20 text-2xl">▼</div>
          <div
            className="absolute inset-4 rounded-full border-4 border-[#f5c451]/30 shadow-[0_0_60px_-10px_rgba(245,196,81,0.4)]"
            style={{
              background,
              transform: `rotate(${rotation}deg)`,
              transition: "transform 2.6s cubic-bezier(0.12, 0.75, 0.05, 1)",
            }}
          >
            {segments.map((value, index) => {
              const angle = index * slice + slice / 2;
              return (
                <span
                  key={index}
                  className="absolute left-1/2 top-1/2 origin-left text-[10px] font-black text-white/80"
                  style={{
                    transform: `rotate(${angle}deg) translate(34%, -50%)`,
                  }}
                >
                  {value === 0 ? "•" : `${value}x`}
                </span>
              );
            })}
          </div>
          <div className="z-10 flex h-16 w-16 flex-col items-center justify-center rounded-full border border-white/15 bg-[#0b0b12] text-center">
            <span className="text-[8px] uppercase tracking-wider text-white/35">Gain</span>
            <span className="text-sm font-black text-[#f8d98a]">
              {result ? (result.value === 0 ? "0" : `${result.value}x`) : "—"}
            </span>
          </div>
        </div>

        <p className="mt-4 text-center text-[11px] text-white/30">
          Le multiplicateur est tiré côté serveur selon les probabilités du niveau de risque.
        </p>
      </div>
    </GameSection>
  );
}
