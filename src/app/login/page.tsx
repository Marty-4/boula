import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandStatic } from "@/components/Brand";
import { getSessionUser } from "@/lib/session";
import { demoMode } from "@/lib/env";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connecte-toi à Casino Boula avec ton numéro WhatsApp.",
  robots: { index: false, follow: true },
};

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) redirect("/lobby");

  return (
    <main className="relative flex min-h-dvh flex-col">
      <div className="pointer-events-none absolute inset-0 grid-lines opacity-[0.35]" />
      <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-[#f5c451]/15 blur-[100px]" />

      <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
        <BrandStatic />
        <Link href="/" className="text-sm text-white/50 transition hover:text-white">
          Accueil
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="card glow-gold p-6 sm:p-8">
            <p className="label text-[#f5c451]">Connexion sécurisée</p>
            <h1 className="mt-2 text-2xl font-black tracking-tight">Entre dans l&apos;arène</h1>
            <p className="mt-2 text-sm leading-relaxed text-white/50">
              Connecte-toi avec ton numéro. Un code à 6 chiffres t&apos;est envoyé par WhatsApp.
            </p>

            {demoMode && (
              <div className="mt-5 rounded-xl border border-[#f5c451]/25 bg-[#f5c451]/[0.07] px-3.5 py-3 text-xs leading-relaxed text-[#f8d98a]">
                <span className="font-bold">Mode démo actif.</span> Aucune base Supabase configurée :
                utilise le code <span className="font-mono font-bold">123456</span>. Le solde de
                démonstration est de 25 000 FCFA. Ajoute tes clés Supabase pour passer en réel.
              </div>
            )}

            <LoginForm />
          </div>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-white/30">
            En continuant, tu confirmes avoir 18 ans ou plus et accepter les conditions du casino.
            Le jeu peut être addictif — joue de manière responsable.
          </p>
        </div>
      </div>
    </main>
  );
}
