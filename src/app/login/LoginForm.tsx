"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

type Step = "phone" | "code";

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("+242 ");
  const [code, setCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function requestCode(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const data = await api<{ channel: string; hint?: string }>("/api/auth/request-code", {
        method: "POST",
        body: { phone },
      });
      setStep("code");
      setInfo(
        data.channel === "demo"
          ? "Mode démo : ton code est 123456"
          : "Code envoyé sur WhatsApp. Il expire dans quelques minutes.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le code");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api("/api/auth/verify-code", {
        method: "POST",
        body: { phone, token: code, firstName },
      });
      router.push("/lobby");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Code invalide");
      setLoading(false);
    }
  }

  return (
    <div className="mt-6">
      {step === "phone" ? (
        <form onSubmit={requestCode} className="space-y-4">
          <div>
            <label htmlFor="phone" className="label">
              Numéro de téléphone
            </label>
            <input
              id="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+242 06 000 00 00"
              className="field mt-2 text-base"
            />
            <p className="mt-2 text-[11px] text-white/35">
              Format international. Exemple : +242 06 123 45 67
            </p>
          </div>

          <button type="submit" disabled={loading} className="btn btn-gold w-full py-3.5 text-[15px]">
            {loading ? "Envoi du code…" : "Recevoir mon code"}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="space-y-4">
          <div>
            <label htmlFor="code" className="label">
              Code de vérification
            </label>
            <input
              id="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="••••••"
              className="field mt-2 text-center text-2xl font-bold tracking-[0.4em]"
            />
            <p className="mt-2 text-[11px] text-white/40">
              Envoyé à <span className="font-semibold text-white/70">{phone}</span> ·{" "}
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setCode("");
                  setError(null);
                }}
                className="text-[#f5c451] hover:underline"
              >
                changer
              </button>
            </p>
          </div>

          <div>
            <label htmlFor="firstName" className="label">
              Prénom (optionnel)
            </label>
            <input
              id="firstName"
              type="text"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Ex. Marti"
              className="field mt-2"
            />
          </div>

          <button type="submit" disabled={loading} className="btn btn-green w-full py-3.5 text-[15px]">
            {loading ? "Vérification…" : "Entrer dans le casino"}
          </button>
        </form>
      )}

      {info && (
        <p className="mt-4 rounded-xl border border-[#16c784]/25 bg-[#16c784]/10 px-3.5 py-2.5 text-xs text-[#7ef0bf]">
          {info}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-xl border border-[#ff4d6d]/30 bg-[#ff4d6d]/10 px-3.5 py-2.5 text-xs text-[#ff9db0]">
          {error}
        </p>
      )}
    </div>
  );
}
