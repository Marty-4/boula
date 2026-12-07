import type { Metadata, Viewport } from "next";
import { env } from "@/lib/env";
import "./globals.css";

const SITE_URL = env.appUrl.replace(/\/+$/, "");
const DESCRIPTION =
  "Casino en ligne nouvelle génération au Congo : Aviator, Mines, Plinko, Roulette, Blackjack. Dépôts et retraits Mobile Money (MTN MoMo, Airtel Money) avec Yabetoo Pay.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Casino Boula — Aviator & jeux exclusifs",
    template: "%s | Casino Boula",
  },
  description: DESCRIPTION,
  applicationName: "Casino Boula",
  keywords: [
    "casino en ligne Congo",
    "Casino Boula",
    "Aviator",
    "jeux d'argent en ligne",
    "casino Mobile Money",
    "MTN MoMo",
    "Airtel Money",
    "Yabetoo Pay",
    "Mines",
    "Plinko",
    "Roulette",
    "Blackjack",
  ],
  authors: [{ name: "Casino Boula", url: SITE_URL }],
  creator: "Casino Boula",
  publisher: "Casino Boula",
  category: "games",
  appleWebApp: {
    capable: true,
    title: "Casino Boula",
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    siteName: "Casino Boula",
    title: "Casino Boula — Aviator & jeux exclusifs",
    description: DESCRIPTION,
    images: [
      {
        url: "/images/hero.jpg",
        width: 1392,
        height: 752,
        alt: "Aviator, le jeu phare du Casino Boula",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Casino Boula — Aviator & jeux exclusifs",
    description: DESCRIPTION,
    images: ["/images/hero.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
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
