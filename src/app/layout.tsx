import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Casino Boula — Aviator & jeux exclusifs",
  description:
    "Casino en ligne nouvelle génération : Aviator, Mines, Plinko, Roulette, Blackjack. Dépôts et retraits Mobile Money avec Yabetoo Pay.",
  applicationName: "Casino Boula",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#06060a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
