"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand, BrandStatic } from "@/components/Brand";
import { formatChips } from "@/lib/client";
import { GAMES } from "@/lib/games/catalog";

type NavItem = { href: string; label: string; icon: React.ReactNode };

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const HOME = "M3 10.5 12 3l9 7.5M5.5 9.5V21h13V9.5";
const PLANE = "M2.5 13.5 21 4l-4.8 17-4.2-6.6-6.9-1.2 2.9-2.4";
const WALLET = "M3 7.5A2.5 2.5 0 0 1 5.5 5H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5.5A2.5 2.5 0 0 1 3 16.5v-9ZM3 8h16M16.5 13h2";
const CLOCK = "M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z";
const USER = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5a7.5 7.5 0 0 1 15 0";

const NAV: NavItem[] = [
  { href: "/lobby", label: "Accueil", icon: <Icon path={HOME} /> },
  { href: "/game/aviator", label: "Aviator", icon: <Icon path={PLANE} /> },
  { href: "/wallet", label: "Wallet", icon: <Icon path={WALLET} /> },
  { href: "/history", label: "Historique", icon: <Icon path={CLOCK} /> },
  { href: "/account", label: "Compte", icon: <Icon path={USER} /> },
];

export function AppShell({
  children,
  user,
  balance: initialBalance,
  demo,
}: {
  children: React.ReactNode;
  user: { displayName: string | null; phone: string | null };
  balance: number;
  demo: boolean;
}) {
  const pathname = usePathname();
  const [balance, setBalance] = useState(initialBalance);

  useEffect(() => {
    const handler = (event: Event) => {
      const value = (event as CustomEvent<number>).detail;
      if (typeof value === "number") setBalance(value);
    };
    window.addEventListener("boula:balance", handler);
    return () => window.removeEventListener("boula:balance", handler);
  }, []);

  const isActive = (href: string) =>
    href === "/lobby" ? pathname === "/lobby" : pathname.startsWith(href);

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.06] bg-[#08080d]/95 px-4 py-5 backdrop-blur-xl lg:flex">
        <Brand />
        <nav className="mt-8 space-y-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                isActive(item.href)
                  ? "bg-[#f5c451]/12 text-[#f8d98a]"
                  : "text-white/55 hover:bg-white/[0.05] hover:text-white"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-8 min-h-0 flex-1">
          <p className="label px-2">Jeux</p>
          <div className="no-scrollbar mt-2 max-h-full space-y-0.5 overflow-y-auto pb-4">
            {GAMES.map((game) => (
              <Link
                key={game.slug}
                href={`/game/${game.slug}`}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-[13px] transition ${
                  pathname === `/game/${game.slug}`
                    ? "bg-white/[0.07] text-white"
                    : "text-white/45 hover:bg-white/[0.04] hover:text-white/80"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="text-sm">{game.emoji}</span>
                  {game.name}
                </span>
                {game.badge && (
                  <span className="rounded-full bg-[#f5c451]/15 px-1.5 py-0.5 text-[8px] font-black tracking-wide text-[#f5c451]">
                    {game.badge}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>

        <div className="card-flat mt-2 p-3 text-[10px] leading-relaxed text-white/35">
          <span className="font-black text-white/60">18+</span> Jeu responsable. Limites et
          auto-exclusion disponibles dans ton compte.
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#06060a]/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <div className="lg:hidden">
              <Brand />
            </div>
            <div className="hidden items-center gap-2 lg:flex">
              <span className="text-sm text-white/40">
                Salut {user.displayName ?? user.phone ?? "joueur"}
              </span>
              {demo && (
                <span className="rounded-full border border-[#f5c451]/25 bg-[#f5c451]/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#f5c451]">
                  Démo
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/wallet"
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 transition hover:bg-white/[0.07]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#16c784]" />
                <span className="text-[13px] font-bold text-[#f8d98a]">{formatChips(balance)}</span>
              </Link>
              <Link href="/wallet" className="btn btn-gold px-3.5 py-2.5 text-xs">
                Déposer
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-3 pb-28 pt-4 sm:px-4 lg:pb-10">{children}</main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#08080d]/95 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 py-1.5">
          {NAV.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition ${
                  active ? "text-[#f5c451]" : "text-white/40"
                }`}
              >
                <span className={active ? "text-[#f5c451]" : "text-white/40"}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function MiniBrand() {
  return <BrandStatic />;
}
