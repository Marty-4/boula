import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import { maskPhone } from "@/lib/phone";
import { LogoutButton } from "./LogoutButton";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section>
        <p className="label">Compte</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Mon profil</h1>
      </section>

      <section className="card p-5">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f8d98a] to-[#c98a1b] text-xl font-black text-[#1a1305]">
            {(user.displayName ?? user.phone ?? "B").slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{user.displayName ?? "Joueur Boula"}</p>
            <p className="truncate text-sm text-white/40">{maskPhone(user.phone)}</p>
          </div>
          <span className="ml-auto shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/50">
            {user.demo ? "Compte démo" : "Vérifié par WhatsApp"}
          </span>
        </div>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2">
          {[
            ["Identifiant", user.id.slice(0, 18)],
            ["Devise", "XAF (FCFA)"],
            ["Wallet", "Yabetoo Pay · Mobile Money"],
            ["Statut KYC", "Standard"],
          ].map(([label, value]) => (
            <div key={label} className="card-flat px-3.5 py-3">
              <dt className="text-[10px] uppercase tracking-wider text-white/30">{label}</dt>
              <dd className="mt-1 truncate text-sm font-semibold text-white/80">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/wallet" className="btn btn-gold px-4 py-2.5 text-xs">
            Gérer mon wallet
          </Link>
          <LogoutButton />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold">Provably fair</h2>
        <p className="mt-2 text-xs leading-relaxed text-white/45">
          Avant chaque tour, le serveur génère une graine secrète et publie son hash SHA-256. La
          graine est révélée à la fin du tour : tu peux recalculer le résultat avec la graine cliente
          et le compteur. Les résultats des jeux instantanés sont calculés exclusivement côté
          serveur — aucune donnée envoyée par le navigateur n&apos;influence le tirage.
        </p>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold">Jeu responsable</h2>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-white/45">
          <li>• Fixe-toi un budget et une limite de temps avant de jouer.</li>
          <li>• Ne cherche jamais à récupérer une perte en augmentant les mises.</li>
          <li>• Interdit aux moins de 18 ans. Le jeu peut créer une dépendance.</li>
          <li>
            • Demande une auto-exclusion depuis le support si tu sens que le jeu devient
            problématique.
          </li>
        </ul>
      </section>

      <section className="card-flat p-4 text-[10px] leading-relaxed text-white/30">
        L&apos;exploitation d&apos;un casino en ligne et l&apos;acceptation de paiements de jeu sont
        encadrées par la loi. Avant toute mise en production, assure-toi de disposer d&apos;une
        licence délivrée par l&apos;autorité compétente et valide les conditions d&apos;utilisation
        de Yabetoo Pay pour les activités de jeu.
      </section>
    </div>
  );
}
