import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import { getStore } from "@/lib/db";
import type { AviatorRoundRecord, PendingAviatorBet } from "@/lib/db/types";
import { crashPoint, hashSeed, newServerSeed } from "@/lib/fair";
import { payoutFor } from "@/lib/money";
import { MIN_STAKE, MAX_STAKE } from "@/lib/games/engine";

const BETTING_MS = 10_000;
const COOLDOWN_MS = 4_000;
const TICK_MS = 100;
/** multiplicateur(t) = e^(GROWTH * secondes) */
const GROWTH = 0.13;
const HISTORY_SIZE = 24;
const CLIENT_SEED = "boula-aviator";

export type AviatorPhase = "betting" | "flying" | "crashed";

type Bet = {
  userId: string;
  betId: string;
  stake: number;
  autoCashout: number | null;
  cashedOutAt: number | null;
  payout: number;
};

type Round = {
  id: string;
  number: number;
  serverSeed: string;
  serverSeedHash: string;
  crashAt: number;
  phase: AviatorPhase;
  bettingEndsAt: number;
  startedAt: number | null;
  endedAt: number | null;
  bets: Map<string, Bet>;
};

export type AviatorSnapshot = {
  roundId: string;
  roundNumber: number;
  phase: AviatorPhase;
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

/** Durée de vol (ms) pour un point de crash donné. */
function flightDuration(crashAt: number): number {
  return (Math.log(Math.max(crashAt, 1.01)) / GROWTH) * 1000;
}

class AviatorEngine {
  private round: Round;
  private history: { roundNumber: number; crashAt: number }[] = [];
  private emitter = new EventEmitter();
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastNumber = 0;
  private booted = false;
  private boot: Promise<void>;
  private persistQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.emitter.setMaxListeners(0);
    this.round = this.createRound();
    this.boot = this.restore()
      .catch((error) => console.error("[aviator] initialisation", error))
      .finally(() => {
        this.booted = true;
        this.emit();
      });
    this.startTicker();
  }

  private createRound(): Round {
    this.lastNumber += 1;
    const serverSeed = newServerSeed();
    const crashAt = crashPoint(serverSeed, CLIENT_SEED, this.lastNumber);
    return {
      id: randomUUID(),
      number: this.lastNumber,
      serverSeed,
      serverSeedHash: hashSeed(serverSeed),
      crashAt,
      phase: "betting",
      bettingEndsAt: Date.now() + BETTING_MS,
      startedAt: null,
      endedAt: null,
      bets: new Map(),
    };
  }

  // -------------------------------------------------------------------------
  // Persistance / reprise
  // -------------------------------------------------------------------------
  /**
   * Écritures sérialisées : sans file d'attente, un `flying` puis un `crashed`
   * pourraient arriver dans le désordre et faire rejouer une manche terminée.
   */
  private persist(round = this.round) {
    const record: AviatorRoundRecord = {
      id: round.id,
      roundNumber: round.number,
      serverSeed: round.serverSeed,
      serverSeedHash: round.serverSeedHash,
      crashAt: round.crashAt,
      phase: round.phase,
      bettingEndsAt: new Date(round.bettingEndsAt).toISOString(),
      startedAt: round.startedAt ? new Date(round.startedAt).toISOString() : null,
      endedAt: round.endedAt ? new Date(round.endedAt).toISOString() : null,
    };
    this.persistQueue = this.persistQueue
      .then(() => getStore().saveAviatorRound(record))
      .catch((error) => console.error("[aviator] persistance de la manche impossible", error));
  }

  private betsFromPending(pending: PendingAviatorBet[]): Map<string, Bet> {
    return new Map(
      pending.map((bet) => [
        bet.userId,
        {
          userId: bet.userId,
          betId: bet.id,
          stake: bet.stake,
          autoCashout: bet.autoCashout,
          cashedOutAt: null,
          payout: 0,
        },
      ]),
    );
  }

  /**
   * Au démarrage : reprend la manche en cours si elle est encore jouable,
   * sinon rembourse toutes les mises restées en attente.
   */
  private async restore() {
    const store = getStore();
    try {
      // La numérotation reprend après la dernière manche, terminée ou non.
      this.lastNumber = Math.max(this.lastNumber, await store.getLatestAviatorRoundNumber());
      const saved = await store.getActiveAviatorRound();

      if (saved) {
        this.lastNumber = Math.max(this.lastNumber, saved.roundNumber);
        const pending = await store.listPendingAviatorBets(saved.roundNumber);
        const bettingEndsAt = Date.parse(saved.bettingEndsAt);
        const startedAt = saved.startedAt ? Date.parse(saved.startedAt) : null;
        const now = Date.now();
        const crashedWhileDown =
          startedAt !== null && now >= startedAt + flightDuration(saved.crashAt);

        if (saved.phase === "flying" && startedAt !== null && !crashedWhileDown) {
          this.round = {
            id: saved.id,
            number: saved.roundNumber,
            serverSeed: saved.serverSeed,
            serverSeedHash: saved.serverSeedHash,
            crashAt: saved.crashAt,
            phase: "flying",
            bettingEndsAt,
            startedAt,
            endedAt: null,
            bets: this.betsFromPending(pending),
          };
          console.warn(
            `[aviator] manche #${saved.roundNumber} reprise en vol (${pending.length} mise(s) restaurée(s))`,
          );
          await this.refundOrphans(new Set(pending.map((bet) => bet.id)));
          return;
        }

        if (saved.phase === "betting" && now < bettingEndsAt) {
          this.round = {
            id: saved.id,
            number: saved.roundNumber,
            serverSeed: saved.serverSeed,
            serverSeedHash: saved.serverSeedHash,
            crashAt: saved.crashAt,
            phase: "betting",
            bettingEndsAt,
            startedAt: null,
            endedAt: null,
            bets: this.betsFromPending(pending),
          };
          console.warn(
            `[aviator] manche #${saved.roundNumber} reprise pendant les mises (${pending.length} mise(s))`,
          );
          await this.refundOrphans(new Set(pending.map((bet) => bet.id)));
          return;
        }

        if (saved.phase === "flying" && startedAt !== null) {
          // Le vol s'est terminé pendant l'arrêt : on le solde, sans rejouer.
          await this.settleInterruptedFlight(saved, pending, startedAt);
        } else {
          await this.refundBets(
            pending,
            saved.phase === "betting" ? "server_restart_before_takeoff" : "server_restart_during_flight",
          );
          await store.saveAviatorRound({
            ...saved,
            phase: "cancelled",
            endedAt: new Date(now).toISOString(),
          });
        }
      }

      await this.refundOrphans(new Set());
    } catch (error) {
      console.error("[aviator] reprise impossible, remboursement de secours", error);
      try {
        await this.refundBets(await getStore().listPendingAviatorBets(), "server_restart_fallback");
      } catch (refundError) {
        console.error("[aviator] remboursement de secours impossible", refundError);
      }
    }

    this.round = this.createRound();
    this.persist(this.round);
  }

  /**
   * Vol terminé hors ligne : les encaissements auto sous le point de crash sont
   * honorés, les autres mises sont perdues (et non remboursées en plus du gain).
   */
  private async settleInterruptedFlight(
    saved: AviatorRoundRecord,
    pending: PendingAviatorBet[],
    startedAt: number,
  ) {
    const store = getStore();
    for (const bet of pending) {
      try {
        if (bet.autoCashout !== null && bet.autoCashout < saved.crashAt) {
          const multiplier = Math.max(1, Math.floor(bet.autoCashout * 100) / 100);
          const payout = payoutFor(bet.stake, multiplier);
          await store.updateBet(bet.id, {
            status: "cashed_out",
            payout,
            multiplier,
            result: { round: saved.roundNumber, crashAt: saved.crashAt, cashout: multiplier, recovered: true },
          });
          await store.credit(bet.userId, payout, "win", bet.id, {
            game: "aviator",
            multiplier,
            recovered: true,
          });
        } else {
          await store.updateBet(bet.id, {
            status: "lost",
            payout: 0,
            multiplier: 0,
            result: { round: saved.roundNumber, crashAt: saved.crashAt, recovered: true },
          });
        }
      } catch (error) {
        console.error(`[aviator] clôture de la mise ${bet.id} impossible`, error);
      }
    }

    this.history.unshift({ roundNumber: saved.roundNumber, crashAt: saved.crashAt });
    this.history = this.history.slice(0, HISTORY_SIZE);
    await store.saveAviatorRound({
      ...saved,
      phase: "crashed",
      endedAt: new Date(startedAt + flightDuration(saved.crashAt)).toISOString(),
    });
    console.warn(
      `[aviator] manche #${saved.roundNumber} clôturée après redémarrage (${pending.length} mise(s))`,
    );
  }

  private async refundOrphans(keep: Set<string>) {
    const orphans = (await getStore().listPendingAviatorBets()).filter((bet) => !keep.has(bet.id));
    await this.refundBets(orphans, "orphan_round");
  }

  private async refundBets(bets: PendingAviatorBet[], reason: string) {
    const store = getStore();
    for (const bet of bets) {
      try {
        const refunded = await store.refundPendingBet(bet, reason);
        if (refunded) {
          console.warn(`[aviator] mise ${bet.id} remboursée (${reason})`);
        }
      } catch (error) {
        console.error(`[aviator] remboursement impossible pour ${bet.id}`, error);
      }
    }
  }

  // -------------------------------------------------------------------------
  // Boucle de jeu
  // -------------------------------------------------------------------------
  private startTicker() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.timer.unref?.();
  }

  multiplierAt(now: number, round = this.round): number {
    if (!round.startedAt) return 1;
    const seconds = Math.max(0, (now - round.startedAt) / 1000);
    return Math.max(1, Math.round(Math.exp(GROWTH * seconds) * 100) / 100);
  }

  private tick() {
    if (!this.booted) return;
    const now = Date.now();
    const round = this.round;

    if (round.phase === "betting" && now >= round.bettingEndsAt) {
      round.phase = "flying";
      round.startedAt = round.bettingEndsAt;
      this.persist(round);
    }

    if (round.phase === "flying") {
      const multiplier = this.multiplierAt(now);
      for (const bet of round.bets.values()) {
        if (
          bet.cashedOutAt === null &&
          bet.autoCashout &&
          multiplier >= bet.autoCashout &&
          bet.autoCashout < round.crashAt
        ) {
          void this.settle(bet, bet.autoCashout);
        }
      }
      if (multiplier >= round.crashAt) {
        void this.crash(now);
      }
    }

    if (round.phase === "crashed" && round.endedAt && now >= round.endedAt + COOLDOWN_MS) {
      this.round = this.createRound();
      this.persist(this.round);
    }

    this.emit();
  }

  private async crash(now: number) {
    const round = this.round;
    if (round.phase === "crashed") return;
    round.phase = "crashed";
    round.endedAt = now;

    this.history.unshift({ roundNumber: round.number, crashAt: round.crashAt });
    this.history = this.history.slice(0, HISTORY_SIZE);

    const store = getStore();
    for (const bet of round.bets.values()) {
      if (bet.cashedOutAt === null) {
        bet.cashedOutAt = 0;
        // Une mise non réglée ne doit pas bloquer le règlement des suivantes.
        await store
          .updateBet(bet.betId, { status: "lost", payout: 0, multiplier: 0 })
          .catch((error) => console.error(`[aviator] mise ${bet.betId} non réglée`, error));
      }
    }
    this.persist(round);
  }

  private async settle(bet: Bet, rawMultiplier: number) {
    if (bet.cashedOutAt !== null) return;
    const multiplier = Math.max(1, Math.floor(rawMultiplier * 100) / 100);
    bet.cashedOutAt = multiplier;
    bet.payout = payoutFor(bet.stake, multiplier);

    const store = getStore();
    // Le statut est écrit AVANT le crédit : une mise déjà réglée ne sera jamais
    // remboursée en plus du gain si le serveur redémarre entre les deux appels.
    await store.updateBet(bet.betId, {
      status: "cashed_out",
      payout: bet.payout,
      multiplier,
      result: { round: this.round.number, crashAt: this.round.crashAt, cashout: multiplier },
    });

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await store.credit(bet.userId, bet.payout, "win", bet.betId, { game: "aviator", multiplier });
        return;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    console.error(
      `[aviator] crédit du gain impossible bet=${bet.betId} user=${bet.userId} payout=${bet.payout}`,
      lastError,
    );
  }

  private emit() {
    this.emitter.emit("state");
  }

  /** Attend la fin de la reprise au démarrage (avant tout snapshot). */
  async ready() {
    await this.boot;
  }

  subscribe(listener: () => void) {
    this.emitter.on("state", listener);
    return () => this.emitter.off("state", listener);
  }

  snapshot(userId?: string): AviatorSnapshot {
    const round = this.round;
    const now = Date.now();
    const bet = userId ? round.bets.get(userId) : undefined;

    return {
      roundId: round.id,
      roundNumber: round.number,
      phase: round.phase,
      multiplier:
        round.phase === "betting"
          ? 1
          : round.phase === "crashed"
            ? round.crashAt
            : this.multiplierAt(now),
      crashAt: round.phase === "crashed" ? round.crashAt : null,
      bettingEndsAt: round.bettingEndsAt,
      startedAt: round.startedAt,
      serverSeedHash: round.serverSeedHash,
      serverSeed: round.phase === "crashed" ? round.serverSeed : null,
      history: this.history,
      players: round.bets.size,
      totalStake: Array.from(round.bets.values()).reduce((sum, b) => sum + b.stake, 0),
      myBet: bet
        ? {
            stake: bet.stake,
            autoCashout: bet.autoCashout,
            cashedOutAt: bet.cashedOutAt,
            payout: bet.payout,
          }
        : null,
    };
  }

  async placeBet(userId: string, rawStake: unknown, rawAutoCashout: unknown) {
    await this.boot;

    const round = this.round;
    if (round.phase !== "betting") throw new Error("Les mises sont fermées, attends le prochain tour");
    if (round.bets.has(userId)) throw new Error("Tu as déjà une mise sur ce tour");

    const stake = Math.round(Number(rawStake));
    if (!Number.isFinite(stake) || stake < MIN_STAKE) throw new Error(`Mise minimum : ${MIN_STAKE}`);
    if (stake > MAX_STAKE) throw new Error(`Mise maximum : ${MAX_STAKE}`);

    const autoCashoutRaw = Number(rawAutoCashout);
    const autoCashout =
      Number.isFinite(autoCashoutRaw) && autoCashoutRaw >= 1.01
        ? Math.min(1000, Math.floor(autoCashoutRaw * 100) / 100)
        : null;

    const betId = randomUUID();
    const store = getStore();

    // Réservation immédiate : empêche deux mises simultanées du même joueur.
    round.bets.set(userId, {
      userId,
      betId,
      stake,
      autoCashout,
      cashedOutAt: null,
      payout: 0,
    });

    try {
      await store.debit(userId, stake, "bet", betId, { game: "aviator", round: round.number });
    } catch (error) {
      round.bets.delete(userId);
      throw error;
    }

    try {
      await store.insertBet({
        id: betId,
        userId,
        game: "aviator",
        stake,
        payout: 0,
        multiplier: null,
        status: "pending",
        result: { round: round.number, autoCashout },
        fair: { serverSeedHash: round.serverSeedHash, round: round.number },
      });
    } catch (error) {
      // Le débit a réussi : sans cette restitution, la mise serait perdue sans partie.
      round.bets.delete(userId);
      await store
        .credit(userId, stake, "refund", betId, { reason: "bet_record_failed", game: "aviator" })
        .catch((refundError) =>
          console.error(`[aviator] restitution de la mise ${betId} impossible`, refundError),
        );
      throw error;
    }

    this.emit();
    return { balance: await store.getBalance(userId), betId };
  }

  async cashout(userId: string) {
    await this.boot;

    const round = this.round;
    if (round.phase !== "flying") throw new Error("L'avion n'est pas en vol");
    const bet = round.bets.get(userId);
    if (!bet) throw new Error("Aucune mise sur ce tour");
    if (bet.cashedOutAt !== null) throw new Error("Encaissement déjà effectué");

    const current = this.multiplierAt(Date.now());
    if (current >= round.crashAt) throw new Error("L'avion s'est écrasé");

    await this.settle(bet, current);
    return {
      multiplier: bet.cashedOutAt ?? current,
      payout: bet.payout,
      balance: await getStore().getBalance(userId),
    };
  }
}

const globalForAviator = globalThis as unknown as { __boulaAviator?: AviatorEngine };

export function aviator(): AviatorEngine {
  if (!globalForAviator.__boulaAviator) {
    globalForAviator.__boulaAviator = new AviatorEngine();
  }
  return globalForAviator.__boulaAviator;
}
