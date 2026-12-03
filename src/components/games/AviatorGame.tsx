"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type Snapshot = {
  roundId: string;
  roundNumber: number;
  phase: "betting" | "flying" | "crashed";
  multiplier: number;
  crashAt: number | null;
  bettingEndsAt: number;
  startedAt: number | null;
  serverSeedHash: string;
  serverSeed: string | null;
  history: { roundNumber: number; crashAt: number }[];
  players: number;
  totalStake: number;
  myBet: null | {
    stake: number;
    autoCashout: number | null;
    cashedOutAt: number | null;
    payout: number;
  };
};

export function AviatorGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [state, setState] = useState<Snapshot | null>(null);
  const [points, setPoints] = useState<number[]>([]);
  const [stake, setStake] = useState("100");
  const [auto, setAuto] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [crashFlash, setCrashFlash] = useState(false);
  const lastRound = useRef<string>("");
  const lastPhase = useRef<string>("");

  useEffect(() => {
    const source = new EventSource("/api/aviator/stream");
    const onState = (event: MessageEvent) => {
      try {
        setState(JSON.parse(event.data) as Snapshot);
      } catch {
        /* payload partiel */
      }
    };
    source.addEventListener("state", onState as EventListener);
    return () => source.close();
  }, []);

  useEffect(() => {
    if (!state) return;
    if (state.roundId !== lastRound.current) {
      lastRound.current = state.roundId;
      setPoints([]);
      setMessage(null);
    }
    if (state.phase === "betting") {
      setPoints([]);
    } else {
      setPoints((prev) => [...prev.slice(-180), state.multiplier]);
    }
    if (state.phase === "crashed" && lastPhase.current === "flying") {
      setCrashFlash(true);
    }
    // Le flux SSE re-rend le composant toutes les 100 ms : le flash doit être
    // piloté par un état local, sinon son timer est annulé avant de s'exécuter.
    if (state.phase === "betting") setCrashFlash(false);
    lastPhase.current = state.phase;
  }, [state]);

  useEffect(() => {
    if (!crashFlash) return;
    const timer = setTimeout(() => setCrashFlash(false), 1200);
    return () => clearTimeout(timer);
  }, [crashFlash]);

  const phase = state?.phase ?? "betting";
  const multiplier = state?.multiplier ?? 1;
  const myBet = state?.myBet ?? null;
  const secondsLeft = state ? Math.max(0, Math.ceil((state.bettingEndsAt - Date.now()) / 1000)) : 0;

  const potential = useMemo(() => {
    if (!myBet) return 0;
    return Math.round(myBet.stake * multiplier);
  }, [myBet, multiplier]);

  const graph = useMemo(() => {
    const width = 640;
    const height = 260;
    const max = Math.max(2, ...points, multiplier) * 1.08;
    if (points.length < 2) return { line: "", area: "", width, height };
    const line = points
      .map((value, index) => {
        const x = (index / (points.length - 1)) * width;
        const y = height - ((value - 1) / (max - 1)) * height;
        return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    const area = `${line} L${width},${height} L0,${height} Z`;
    return { line, area, width, height };
  }, [points, multiplier]);

  async function placeBet() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{ balance: number }>("/api/aviator/bet", {
        method: "POST",
        body: { stake: Number(stake), autoCashout: auto ? Number(auto) : null },
      });
      setBalance(data.balance);
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Mise refusée" });
    } finally {
      setBusy(false);
    }
  }

  async function cashout() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{ balance: number; multiplier: number; payout: number }>(
        "/api/aviator/cashout",
        { method: "POST", body: {} },
      );
      setBalance(data.balance);
      setMessage({
        tone: "ok",
        text: `Encaissé à ${data.multiplier.toFixed(2)}x — ${formatChips(data.payout)}`,
      });
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Encaissement impossible" });
    } finally {
      setBusy(false);
    }
  }

  const color = phase === "crashed" ? "#ff4d6d" : phase === "flying" ? "#16c784" : "#f5c451";

  return (
    <GameSection
      aside={
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="label">Miser</span>
            <BalancePill balance={balance} />
          </div>

          <div className="mt-4 space-y-3">
            <StakeField value={stake} onChange={setStake} disabled={phase !== "betting" && !!myBet} />
            <div>
              <label className="label" htmlFor="auto">
                Encaissement auto (optionnel)
              </label>
              <input
                id="auto"
                type="number"
                step={0.1}
                min={1.01}
                value={auto}
                onChange={(event) => setAuto(event.target.value)}
                placeholder="Ex. 2.00"
                className="field mt-2"
                disabled={!!myBet}
              />
            </div>

            {phase === "betting" && !myBet && (
              <button type="button" onClick={placeBet} disabled={busy} className="btn btn-gold w-full py-4 text-base">
                {busy ? "Envoi…" : `Miser ${Number(stake || 0).toLocaleString("fr-FR")}`}
              </button>
            )}

            {myBet && myBet.cashedOutAt === null && phase === "flying" && (
              <button type="button" onClick={cashout} disabled={busy} className="btn btn-green w-full py-4 text-base">
                Encaisser {formatChips(potential)}
              </button>
            )}

            {myBet && myBet.cashedOutAt !== null && myBet.cashedOutAt > 0 && (
              <div className="rounded-xl border border-[#16c784]/30 bg-[#16c784]/10 px-3.5 py-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-[#7ef0bf]">Encaissé</p>
                <p className="text-xl font-black text-[#6ee7b7]">
                  {myBet.cashedOutAt.toFixed(2)}x · {formatChips(myBet.payout)}
                </p>
              </div>
            )}

            {myBet && myBet.cashedOutAt === 0 && (
              <div className="rounded-xl border border-[#ff4d6d]/30 bg-[#ff4d6d]/10 px-3.5 py-3 text-center text-sm font-bold text-[#ff9db0]">
                Crashé — mise perdue
              </div>
            )}

            {!myBet && phase !== "betting" && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-center">
                <p className="text-[10px] uppercase tracking-wider text-white/35">Prochain tour</p>
                <p className="text-lg font-black text-white/70">
                  {phase === "crashed" ? `Crash à ${(state?.crashAt ?? 0).toFixed(2)}x` : "En vol…"}
                </p>
              </div>
            )}

            {message && <Banner tone={message.tone}>{message.text}</Banner>}

            {myBet && (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-white/45">
                Ta mise : <span className="font-bold text-white/80">{formatChips(myBet.stake)}</span>
                {myBet.autoCashout ? ` · auto ${myBet.autoCashout.toFixed(2)}x` : ""}
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-white/30">
            Tour #{state?.roundNumber ?? "—"} · {state?.players ?? 0} joueurs ·{" "}
            {Math.round(state?.totalStake ?? 0).toLocaleString("fr-FR")} FCFA en jeu
            <br />
            Graine : <span className="font-mono">{state?.serverSeedHash.slice(0, 20) ?? "…"}…</span>
          </div>
        </div>
      }
    >
      <div className="card relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-lg">✈️</span>
            <span className="text-sm font-black">Aviator</span>
            <span className="rounded-full bg-[#e11d48]/20 px-1.5 py-0.5 text-[8px] font-black tracking-widest text-[#ff8098]">
              LIVE
            </span>
          </div>
          <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto">
            {(state?.history ?? []).slice(0, 10).map((round) => (
              <span
                key={round.roundNumber}
                className="shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-bold"
                style={{
                  background:
                    round.crashAt >= 10
                      ? "rgba(245,196,81,.18)"
                      : round.crashAt >= 2
                        ? "rgba(22,199,132,.16)"
                        : "rgba(255,77,109,.14)",
                  color: round.crashAt >= 10 ? "#f8d98a" : round.crashAt >= 2 ? "#6ee7b7" : "#ff9db0",
                }}
              >
                {round.crashAt.toFixed(2)}x
              </span>
            ))}
          </div>
        </div>

        <div className={`relative ${crashFlash ? "animate-crash" : ""}`}>
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(245,196,81,0.06),transparent_70%)]" />
          <svg viewBox="0 0 640 260" className="h-[260px] w-full sm:h-[320px]" preserveAspectRatio="none">
            <defs>
              <linearGradient id="avLine" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor={color} stopOpacity="0.35" />
                <stop offset="100%" stopColor={color} />
              </linearGradient>
              <linearGradient id="avFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity="0.35" />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((ratio) => (
              <line
                key={ratio}
                x1="0"
                x2="640"
                y1={260 * ratio}
                y2={260 * ratio}
                stroke="rgba(255,255,255,0.05)"
                strokeDasharray="4 6"
              />
            ))}
            {graph.area && <path d={graph.area} fill="url(#avFill)" />}
            {graph.line && (
              <path d={graph.line} fill="none" stroke="url(#avLine)" strokeWidth="3" strokeLinecap="round" />
            )}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p
              className="text-6xl font-black tabular-nums drop-shadow-[0_10px_40px_rgba(0,0,0,0.6)] sm:text-7xl"
              style={{ color }}
            >
              {multiplier.toFixed(2)}x
            </p>
            <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.25em] text-white/40">
              {phase === "betting"
                ? `Départ dans ${secondsLeft}s`
                : phase === "flying"
                  ? "L'avion monte…"
                  : "Crashé"}
            </p>
            {crashFlash && state?.phase === "crashed" && (
              <p className="mt-2 rounded-full bg-[#ff4d6d]/20 px-3 py-1 text-xs font-bold text-[#ff9db0]">
                L&apos;avion s&apos;est écrasé à {(state.crashAt ?? 0).toFixed(2)}x
              </p>
            )}
          </div>

          {phase === "betting" && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/5">
              <div
                className="h-full bg-[#f5c451] transition-[width] duration-100"
                style={{ width: `${Math.min(100, Math.max(0, 100 - (secondsLeft / 10) * 100))}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[10px] text-white/30">
          <span>Provably fair · SHA-256</span>
          <span>
            {state?.serverSeed
              ? `Graine révélée : ${state.serverSeed.slice(0, 16)}…`
              : `Engagement : ${state?.serverSeedHash.slice(0, 16) ?? "…"}…`}
          </span>
        </div>
      </div>
    </GameSection>
  );
}
