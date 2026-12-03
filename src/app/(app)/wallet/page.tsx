import { getSessionUser } from "@/lib/session";
import { getStore } from "@/lib/db";
import { env, yabetooConfigured } from "@/lib/env";
import type { WalletTxType } from "@/lib/db/types";
import { reconcileWithdrawals } from "@/lib/wallet-reconcile";
import { WalletClient } from "./WalletClient";

export const dynamic = "force-dynamic";

const STATUS_LABELS: Record<string, string> = {
  completed: "réussi",
  processing: "en cours",
  pending: "en attente",
  failed: "échoué",
  cancelled: "annulé",
};

const TX_LABELS: Record<WalletTxType, { label: string; icon: string }> = {
  deposit: { label: "Dépôt", icon: "↓" },
  withdrawal: { label: "Retrait", icon: "↑" },
  bet: { label: "Mise", icon: "🎯" },
  win: { label: "Gain", icon: "🏆" },
  refund: { label: "Remboursement", icon: "↩" },
  bonus: { label: "Bonus", icon: "🎁" },
};

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) return null;
  const { tab } = await searchParams;

  // Retraits bloqués : lot plafonné (RECONCILE_BATCH) et vérifications Yabetoo
  // parallèles, donc au pire un seul délai d'appel avant l'affichage.
  await reconcileWithdrawals({ userId: user.id }).catch((error) =>
    console.error("[wallet] réconciliation des retraits", error),
  );

  const store = getStore();
  const [balance, transactions] = await Promise.all([
    store.getBalance(user.id),
    store.listTransactions(user.id, 40),
  ]);

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">Wallet</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Ton argent, ton contrôle</h1>
        </div>
        <div className="card-flat px-4 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-white/35">Solde disponible</p>
          <p className="text-xl font-black text-[#f8d98a]">
            {Math.round(balance).toLocaleString("fr-FR")} {env.currency}
          </p>
        </div>
      </section>

      <WalletClient
        phone={user.phone}
        demo={user.demo}
        defaultTab={tab === "withdraw" ? "withdraw" : "deposit"}
        minDeposit={env.minDeposit}
        minWithdrawal={env.minWithdrawal}
        currency={env.currency}
        yabetooReady={yabetooConfigured}
      />

      <section className="card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold">Transactions récentes</h2>
          <span className="text-[11px] text-white/30">{transactions.length} opérations</span>
        </div>

        {transactions.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/35">Aucune transaction pour le moment.</p>
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {transactions.map((tx) => {
              const meta = TX_LABELS[tx.type] ?? { label: tx.type, icon: "•" };
              const positive = tx.amount > 0;
              return (
                <li key={tx.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-sm">
                      {meta.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{meta.label}</p>
                      <p className="text-[11px] text-white/35">
                        {new Date(tx.createdAt).toLocaleString("fr-FR", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {tx.status !== "completed" ? ` · ${STATUS_LABELS[tx.status] ?? tx.status}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        positive ? "text-[#16c784]" : "text-white/80"
                      }`}
                    >
                      {positive ? "+" : ""}
                      {Math.round(tx.amount).toLocaleString("fr-FR")} {env.currency}
                    </p>
                    <p className="text-[10px] text-white/25">
                      solde {Math.round(tx.balanceAfter).toLocaleString("fr-FR")}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card-flat p-4 text-xs leading-relaxed text-white/40">
        <p className="font-bold text-white/70">Comment fonctionne le wallet&nbsp;?</p>
        <p className="mt-1.5">
          Chaque dépôt crée un <span className="text-white/60">payment intent</span> Yabetoo Pay
          confirmé par Mobile Money. Chaque retrait déclenche un{" "}
          <span className="text-white/60">disbursement</span> vers ton numéro MTN MoMo ou Airtel
          Money. Les soldes sont débités/crédités de façon atomique côté serveur.
        </p>
      </section>
    </div>
  );
}
