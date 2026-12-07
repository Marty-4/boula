import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandStatic } from "@/components/Brand";
import { getSessionUser } from "@/lib/session";
import { GAMES } from "@/lib/games/catalog";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const STEPS = [
  {
    title: "Connecte-toi",
    text: "Ton numéro de téléphone suffit. Code WhatsApp en 10 secondes, aucun mot de passe à retenir.",
    icon: "📱",
  },
  {
    title: "Dépose par Mobile Money",
    text: "MTN MoMo ou Airtel Money via Yabetoo Pay. Validation USSD sur ton téléphone.",
    icon: "💸",
  },
  {
    title: "Joue & retire",
    text: "Aviator, Mines, Plinko, Roulette… Retrait Mobile Money en quelques minutes.",
    icon: "🏆",
  },
];

const SITE_URL = env.appUrl.replace(/\/+$/, "");
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Casino Boula",
      url: SITE_URL,
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "Casino Boula",
      description:
        "Casino en ligne : Aviator, Mines, Plinko, Roulette, Blackjack. Dépôts et retraits Mobile Money via Yabetoo Pay.",
      inLanguage: "fr-FR",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default async function LandingPage() {
  const user = await getSessionUser();
  if (user) redirect("/lobby");

  return (
    <main className="min-h-dvh">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#06060a]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <BrandStatic />
          <nav className="hidden items-center gap-7 text-sm text-white/60 md:flex">
            <a className="transition hover:text-white" href="#jeux">Jeux</a>
            <a className="transition hover:text-white" href="#paiement">Paiement</a>
            <a className="transition hover:text-white" href="#responsable">Jeu responsable</a>
          </nav>
          <Link href="/login" className="btn btn-gold px-4 py-2.5 text-sm">
            Jouer maintenant
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src="/images/hero.jpg"
            alt="Aviator, l'avion du casino Boula"
            fill
            priority
            sizes="100vw"
            className="object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06060a] via-[#06060a]/85 to-[#06060a]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06060a] via-transparent to-transparent" />
        </div>

        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 md:pb-24 md:pt-20 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#f5c451]/30 bg-[#f5c451]/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#f8d98a]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#16c784]" />
              Aviator en direct
            </span>
            <h1 className="mt-5 text-[38px] font-black leading-[1.05] tracking-tight sm:text-6xl">
              L&apos;avion décolle.
              <br />
              <span className="gold-text">Encaisse avant le crash.</span>
            </h1>
            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-white/65">
              Le casino nouvelle génération pensé pour l&apos;Afrique centrale. Aviator multi-joueurs,
              Mines, Plinko, Roulette, Blackjack et machines à sous — avec dépôts et retraits
              Mobile Money via <span className="font-semibold text-white">Yabetoo Pay</span>.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/login" className="btn btn-gold px-6 py-3.5 text-[15px]">
                Créer mon compte
              </Link>
              <Link href="/login" className="btn btn-dark px-6 py-3.5 text-[15px]">
                J&apos;ai déjà un compte
              </Link>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[
                ["10 s", "pour s'inscrire"],
                ["MTN / Airtel", "Mobile Money"],
                ["24/7", "Aviator en direct"],
              ].map(([value, label]) => (
                <div key={label}>
                  <dt className="text-lg font-black text-white">{value}</dt>
                  <dd className="text-[11px] uppercase tracking-wider text-white/40">{label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative hidden lg:block">
            <div className="absolute -inset-6 rounded-[32px] bg-[#f5c451]/10 blur-2xl" />
            <div className="card glow-gold relative overflow-hidden p-5">
              <div className="flex items-center justify-between text-xs text-white/50">
                <span className="font-bold text-white">Aviator</span>
                <span className="rounded-full bg-[#16c784]/15 px-2 py-0.5 font-bold text-[#16c784]">
                  EN VOL
                </span>
              </div>
              <div className="mt-6 flex h-44 items-end">
                <svg viewBox="0 0 320 160" className="w-full">
                  <defs>
                    <linearGradient id="planeCurve" x1="0" y1="1" x2="1" y2="0">
                      <stop offset="0%" stopColor="#f5c451" stopOpacity="0.1" />
                      <stop offset="100%" stopColor="#ff4d6d" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M8 152 C 70 148, 110 120, 150 92 S 240 30, 312 12"
                    fill="none"
                    stroke="url(#planeCurve)"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <circle cx="312" cy="12" r="6" fill="#ff4d6d" />
                </svg>
              </div>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-white/40">Multiplicateur</p>
                  <p className="text-5xl font-black text-[#16c784]">3.47x</p>
                </div>
                <div className="text-right text-xs text-white/50">
                  <p>128 joueurs</p>
                  <p className="text-white/30">mise totale 84 500 FCFA</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="jeux" className="mx-auto max-w-6xl px-4 py-14">
        <div className="flex items-end justify-between">
          <div>
            <p className="label">La sélection</p>
            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Tous les jeux, un seul wallet</h2>
          </div>
          <Link href="/login" className="hidden text-sm font-semibold text-[#f5c451] hover:underline sm:block">
            Voir le lobby →
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GAMES.map((game) => (
            <Link
              key={game.slug}
              href="/login"
              className="card group relative overflow-hidden p-4 transition hover:-translate-y-0.5 hover:border-white/20"
            >
              <div
                className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-25 blur-2xl transition group-hover:opacity-50"
                style={{ background: game.accent }}
              />
              <span className="text-2xl">{game.emoji}</span>
              <p className="mt-3 text-sm font-bold">{game.name}</p>
              <p className="mt-1 text-[11px] leading-snug text-white/40">{game.tagline}</p>
            </Link>
          ))}
        </div>
      </section>

      <section id="paiement" className="mx-auto max-w-6xl px-4 py-10">
        <div className="card grid gap-8 p-6 sm:p-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="label text-[#f5c451]">Wallet Yabetoo Pay</p>
            <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Dépose et retire en Mobile Money
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/55">
              Ton solde est tenu dans un wallet unique. Chaque dépôt passe par un payment intent
              Yabetoo Pay confirmé par USSD, chaque retrait par un disbursement vers ton compte
              MTN MoMo ou Airtel Money.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["MTN MoMo", "Airtel Money", "XAF", "Retraits rapides"].map((tag) => (
                <span key={tag} className="chip cursor-default">{tag}</span>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {STEPS.map((step, index) => (
              <div key={step.title} className="card-flat p-4">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{step.icon}</span>
                  <span className="text-[10px] font-black text-white/30">0{index + 1}</span>
                </div>
                <p className="mt-2 text-sm font-bold">{step.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-white/45">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="responsable" className="mx-auto max-w-6xl px-4 pb-16 pt-6">
        <div className="card-flat flex flex-col gap-4 p-5 text-xs leading-relaxed text-white/45 sm:flex-row sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-sm font-black text-white/70">
            18+
          </span>
          <p>
            Les jeux d&apos;argent comportent des risques : endettement, isolement, dépendance.
            Interdit aux mineurs. Ne joue que l&apos;argent que tu peux perdre. Limites de dépôt,
            auto-exclusion et assistance sont disponibles depuis ton compte. L&apos;exploitation
            d&apos;un casino en ligne est soumise à licence locale.
          </p>
        </div>
        <footer className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-white/[0.07] pt-6 text-xs text-white/30 sm:flex-row">
          <BrandStatic />
          <p>© {new Date().getFullYear()} Casino Boula — Paiements Yabetoo Pay</p>
        </footer>
      </section>
    </main>
  );
}
