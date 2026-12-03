"use client";

import { useState } from "react";
import { api, formatChips } from "@/lib/client";
import { BalancePill, Banner, GameSection, StakeField, useWallet } from "./shared";

type StartResponse = { token: string; balance: number; mines: number; multiplier: number };
type RevealResponse = {
  hitMine: boolean;
  exploded: boolean;
  mines: number[] | null;
  revealed: number[];
  multiplier: number;
  payout: number;
  balance: number;
  finished: boolean;
  cleared?: boolean;
  token?: string;
};

export function MinesGame({ initialBalance }: { initialBalance: number }) {
  const { balance, setBalance } = useWallet(initialBalance);
  const [stake, setStake] = useState("100");
  const [mineCount, setMineCount] = useState(3);
  const [token, setToken] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [mines, setMines] = useState<number[] | null>(null);
  const [exploded, setExploded] = useState(false);
  const [finished, setFinished] = useState(false);
  const [multiplier, setMultiplier] = useState(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const active = Boolean(token) && !finished;
  const potential = Math.round(Number(stake || 0) * multiplier);

  async function start() {
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<StartResponse>("/api/games/mines/start", {
        method: "POST",
        body: { stake: Number(stake), mines: mineCount },
      });
      setToken(data.token);
      setRevealed([]);
      setMines(null);
      setExploded(false);
      setFinished(false);
      setMultiplier(1);
      setBalance(data.balance);
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Impossible de démarrer" });
    } finally {
      setBusy(false);
    }
  }

  async function reveal(tile: number) {
    if (!token || finished || revealed.includes(tile) || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<RevealResponse>("/api/games/mines/reveal", {
        method: "POST",
        body: { token, tile },
      });
      setRevealed(data.revealed);
      setMultiplier(data.multiplier);
      setBalance(data.balance);

      if (data.exploded) {
        setMines(data.mines);
        setExploded(true);
        setFinished(true);
        setMessage({ tone: "err", text: "💥 Bombe ! La mise est perdue." });
      } else if (data.finished) {
        setMines(data.mines);
        setFinished(true);
        setMessage({ tone: "ok", text: `Toutes les gemmes trouvées — ${formatChips(data.payout)}` });
      } else if (data.token) {
        setToken(data.token);
      }
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Case invalide" });
    } finally {
      setBusy(false);
    }
  }

  async function cashout() {
    if (!token) return;
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<RevealResponse>("/api/games/mines/cashout", {
        method: "POST",
        body: { token },
      });
      setMines(data.mines);
      setRevealed(data.revealed);
      setFinished(true);
      setBalance(data.balance);
      setMessage({ tone: "ok", text: `Encaissé ${formatChips(data.payout)} à ${data.multiplier}x` });
    } catch (error) {
      setMessage({ tone: "err", text: error instanceof Error ? error.message : "Encaissement impossible" });
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setToken(null);
    setRevealed([]);
    setMines(null);
    setExploded(false);
    setFinished(false);
    setMultiplier(1);
    setMessage(null);
  }

  return (
    <GameSection
      aside={
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="label">Partie</span>
            <BalancePill balance={balance} />
          </div>
          <div className="mt-4 space-y-4">
            <StakeField value={stake} onChange={setStake} disabled={active || busy} />

            <div>
              <span className="label">Bombes</span>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[1, 3, 5, 10].map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={active}
                    onClick={() => setMineCount(value)}
                    className={`chip text-center ${mineCount === value ? "chip-active" : ""}`}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>

            {!active ? (
              <button type="button" onClick={start} disabled={busy} className="btn btn-gold w-full py-4 text-base">
                {busy ? "Préparation…" : finished ? "Rejouer" : "Commencer"}
              </button>
            ) : (
              <button type="button" onClick={cashout} disabled={busy || revealed.length === 0} className="btn btn-green w-full py-4 text-base">
                Encaisser {formatChips(potential)}
              </button>
            )}

            {active && (
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                <span className="text-[10px] uppercase tracking-wider text-white/35">Multiplicateur</span>
                <span className="text-base font-black text-[#f8d98a]">{multiplier.toFixed(2)}x</span>
              </div>
            )}

            {finished && (
              <button type="button" onClick={reset} className="btn btn-dark w-full py-2.5 text-xs">
                Nouvelle grille
              </button>
            )}

            {message && <Banner tone={message.tone}>{message.text}</Banner>}
          </div>
        </div>
      }
    >
      <div className="card p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Mines</h3>
          <span className="text-[11px] text-white/30">
            {active ? `${revealed.length} gemmes · ${mineCount} bombes` : `${mineCount} bombes`}
          </span>
        </div>

        <div className="mx-auto mt-5 grid max-w-md grid-cols-5 gap-2">
          {Array.from({ length: 25 }, (_, index) => {
            const isRevealed = revealed.includes(index);
            const isMine = isRevealed && exploded && (mines ?? []).includes(index);
            const showMine = !isRevealed && mines !== null && mines.includes(index);
            const gem = isRevealed && !isMine;

            return (
              <button
                key={index}
                type="button"
                onClick={() => reveal(index)}
                disabled={!active || isRevealed || busy}
                className={`flex aspect-square items-center justify-center rounded-xl border text-xl transition ${
                  isMine
                    ? "border-[#ff4d6d]/50 bg-[#ff4d6d]/15"
                    : gem
                      ? "border-[#f5c451]/40 bg-[#f5c451]/10"
                      : showMine
                        ? "border-[#ff4d6d]/30 bg-[#ff4d6d]/[0.07] opacity-70"
                        : "border-white/10 bg-white/[0.04] hover:-translate-y-0.5 hover:border-[#f5c451]/40 hover:bg-white/[0.08]"
                }`}
              >
                {isMine ? "💥" : gem ? "💎" : showMine ? "💣" : active ? "❔" : "•"}
              </button>
            );
          })}
        </div>

        <p className="mt-5 text-center text-[11px] text-white/30">
          {active
            ? "Clique sur les cases pour révéler les gemmes, puis encaisse avant de tomber sur une bombe."
            : finished
              ? "Partie terminée. Lance une nouvelle grille pour rejouer."
              : "Choisis ta mise et le nombre de bombes, puis démarre la partie."}
        </p>
      </div>
    </GameSection>
  );
}
