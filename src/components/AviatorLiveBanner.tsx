"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Snapshot = {
  phase: "betting" | "flying" | "crashed";
  multiplier: number;
  roundNumber: number;
  players: number;
  totalStake: number;
  history: { roundNumber: number; crashAt: number }[];
};

export function AviatorLiveBanner() {
  const [state, setState] = useState<Snapshot | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/aviator/state", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { state?: Snapshot };
        if (active && data.state) setState(data.state);
      } catch {
        /* réseau */
      }
    };
    load();
    const interval = setInterval(load, 1500);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const multiplier = state?.multiplier ?? 1;
  const phase = state?.phase ?? "betting";
  const color = phase === "crashed" ? "#ff4d6d" : phase === "flying" ? "#16c784" : "#f5c451";

  return (
    <div className="card relative overflow-hidden p-4 sm:p-5">
      <div
        className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full blur-3xl"
        style={{ background: `${color}33` }}
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl"
            style={{ background: `${color}1f`, border: `1px solid ${color}44` }}
          >
            ✈️
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-black">Aviator</p>
              <span className="rounded-full bg-[#e11d48]/20 px-1.5 py-0.5 text-[8px] font-black tracking-widest text-[#ff8098]">
                LIVE
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-white/40">
              Tour #{state?.roundNumber ?? "—"} · {state?.players ?? 0} joueurs ·{" "}
              {Math.round(state?.totalStake ?? 0).toLocaleString("fr-FR")} FCFA en jeu
            </p>
            <div className="mt-2 flex gap-1">
              {(state?.history ?? []).slice(0, 6).map((round) => (
                <span
                  key={round.roundNumber}
                  className="rounded-md px-1.5 py-0.5 text-[9px] font-bold"
                  style={{
                    background:
                      round.crashAt >= 10
                        ? "rgba(245,196,81,.18)"
                        : round.crashAt >= 2
                          ? "rgba(22,199,132,.16)"
                          : "rgba(255,77,109,.14)",
                    color:
                      round.crashAt >= 10 ? "#f8d98a" : round.crashAt >= 2 ? "#6ee7b7" : "#ff9db0",
                  }}
                >
                  {round.crashAt.toFixed(2)}x
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <div className="text-right">
            <p className="text-3xl font-black tabular-nums sm:text-4xl" style={{ color }}>
              {multiplier.toFixed(2)}x
            </p>
            <p className="text-[10px] uppercase tracking-widest text-white/35">
              {phase === "betting" ? "Mises ouvertes" : phase === "flying" ? "En vol" : "Crashé"}
            </p>
          </div>
          <Link href="/game/aviator" className="btn btn-gold px-5 py-3 text-sm">
            Jouer
          </Link>
        </div>
      </div>
    </div>
  );
}
