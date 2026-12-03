"use client";

import { useState } from "react";
import { announceBalance } from "@/lib/client";

export function useWallet(initial: number) {
  const [balance, setBalanceRaw] = useState(initial);
  function setBalance(value: number) {
    setBalanceRaw(value);
    announceBalance(value);
  }
  return { balance, setBalance };
}

export function BalancePill({ balance }: { balance: number }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5">
      <span className="h-1.5 w-1.5 rounded-full bg-[#16c784]" />
      <span className="text-xs font-bold text-[#f8d98a]">
        {Math.round(balance).toLocaleString("fr-FR")} FCFA
      </span>
    </div>
  );
}

export function StakeField({
  value,
  onChange,
  disabled,
  min = 100,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  min?: number;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="label" htmlFor="stake">
          Mise
        </label>
        <span className="text-[10px] text-white/30">min {min}</span>
      </div>
      <input
        id="stake"
        type="number"
        inputMode="numeric"
        min={min}
        step={100}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="field mt-2 font-bold"
      />
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {[100, 500, 1000, 5000].map((amount) => (
          <button
            key={amount}
            type="button"
            disabled={disabled}
            onClick={() => onChange(String(amount))}
            className="chip text-center"
          >
            {amount >= 1000 ? `${amount / 1000}k` : amount}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Banner({ tone, children }: { tone: "ok" | "err"; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p
      className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
        tone === "ok"
          ? "border-[#16c784]/25 bg-[#16c784]/10 text-[#7ef0bf]"
          : "border-[#ff4d6d]/30 bg-[#ff4d6d]/10 text-[#ff9db0]"
      }`}
    >
      {children}
    </p>
  );
}

export function GameSection({
  children,
  aside,
}: {
  children: React.ReactNode;
  aside: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* Mobile : le panneau de mise passe avant le plateau, sinon il faut
          défiler pour miser pendant les 10 s de compte à rebours. */}
      <div className="order-2 min-w-0 lg:order-1">{children}</div>
      <div className="order-1 space-y-3 lg:order-2">{aside}</div>
    </div>
  );
}

export function MultiplierBadge({ value, tone }: { value: string; tone?: string }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${tone ?? "bg-white/10 text-white/70"}`}>
      {value}
    </span>
  );
}
