"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { announceBalance, api } from "@/lib/client";

type Tab = "deposit" | "withdraw";
type Operator = "mtn" | "airtel";

export function WalletClient({
  phone: initialPhone,
  demo,
  defaultTab,
  minDeposit,
  minWithdrawal,
  currency,
  yabetooReady,
}: {
  phone: string | null;
  demo: boolean;
  defaultTab: Tab;
  minDeposit: number;
  minWithdrawal: number;
  currency: string;
  yabetooReady: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(defaultTab);
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState(initialPhone ?? "+242 ");
  const [operator, setOperator] = useState<Operator>("mtn");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const minimum = tab === "deposit" ? minDeposit : minWithdrawal;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const data = await api<{ status: string; message?: string; balance?: number }>(
        tab === "deposit" ? "/api/wallet/deposit" : "/api/wallet/withdraw",
        {
          method: "POST",
          body:
            tab === "deposit"
              ? { amount: Number(amount), phone, operator }
              : { amount: Number(amount), phone, operator, firstName, lastName },
        },
      );
      if (typeof data.balance === "number") announceBalance(data.balance);
      setSuccess(data.message ?? "Opération effectuée.");
      setAmount("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Opération impossible");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex gap-2 rounded-xl bg-black/30 p-1">
        {(["deposit", "withdraw"] as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTab(value);
              setError(null);
              setSuccess(null);
            }}
            className={`flex-1 rounded-lg py-2.5 text-sm font-bold transition ${
              tab === value
                ? "bg-gradient-to-b from-[#f8d98a] to-[#e9b53c] text-[#1a1305]"
                : "text-white/45 hover:text-white"
            }`}
          >
            {value === "deposit" ? "Déposer" : "Retirer"}
          </button>
        ))}
      </div>

      {!yabetooReady && (
        <p className="mt-4 rounded-xl border border-[#f5c451]/25 bg-[#f5c451]/[0.07] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#f8d98a]">
          {demo
            ? "Mode démo : les opérations sont simulées et créditées instantanément."
            : "Paiements Mobile Money indisponibles : ajoute YABETOO_SECRET_KEY côté serveur pour les activer."}
        </p>
      )}

      <form onSubmit={submit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="amount" className="label">
            Montant ({currency})
          </label>
          <input
            id="amount"
            type="number"
            inputMode="numeric"
            min={minimum}
            step={100}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`Minimum ${minimum}`}
            className="field mt-2 text-lg font-bold"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            {[1000, 2500, 5000, 10000, 25000].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setAmount(String(value))}
                className="chip"
              >
                {value.toLocaleString("fr-FR")}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="momo" className="label">
            Numéro Mobile Money
          </label>
          <input
            id="momo"
            type="tel"
            inputMode="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+242 06 000 00 00"
            className="field mt-2"
          />
        </div>

        <div>
          <span className="label">Opérateur</span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                { id: "mtn", label: "MTN MoMo", color: "#f5c451" },
                { id: "airtel", label: "Airtel Money", color: "#ff4d6d" },
              ] as { id: Operator; label: string; color: string }[]
            ).map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => setOperator(op.id)}
                className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-bold transition ${
                  operator === op.id
                    ? "border-[#f5c451]/60 bg-[#f5c451]/10 text-white"
                    : "border-white/10 bg-white/[0.03] text-white/45"
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: op.color }} />
                {op.label}
              </button>
            ))}
          </div>
        </div>

        {tab === "withdraw" && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="firstName" className="label">
                Prénom
              </label>
              <input
                id="firstName"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="field mt-2"
              />
            </div>
            <div>
              <label htmlFor="lastName" className="label">
                Nom
              </label>
              <input
                id="lastName"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="field mt-2"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className={`btn w-full py-3.5 text-[15px] ${tab === "deposit" ? "btn-gold" : "btn-green"}`}
        >
          {loading
            ? "Traitement en cours…"
            : tab === "deposit"
              ? `Déposer ${amount ? `${Number(amount).toLocaleString("fr-FR")} ${currency}` : ""}`
              : `Retirer ${amount ? `${Number(amount).toLocaleString("fr-FR")} ${currency}` : ""}`}
        </button>
      </form>

      {success && (
        <p className="mt-4 rounded-xl border border-[#16c784]/25 bg-[#16c784]/10 px-3.5 py-2.5 text-xs text-[#7ef0bf]">
          {success}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl border border-[#ff4d6d]/30 bg-[#ff4d6d]/10 px-3.5 py-2.5 text-xs text-[#ff9db0]">
          {error}
        </p>
      )}

      <p className="mt-4 text-[10px] leading-relaxed text-white/30">
        {demo ? "Mode démo : " : ""}
        Dépôt minimum {minDeposit.toLocaleString("fr-FR")} {currency} · Retrait minimum{" "}
        {minWithdrawal.toLocaleString("fr-FR")} {currency}. Les retraits sont vérifiés et peuvent
        demander quelques minutes selon l&apos;opérateur.
      </p>
    </section>
  );
}
