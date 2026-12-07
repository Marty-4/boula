import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Casino Boula — Aviator & jeux exclusifs",
    short_name: "Casino Boula",
    description:
      "Casino en ligne : Aviator, Mines, Plinko, Roulette, Blackjack. Dépôts et retraits Mobile Money via Yabetoo Pay.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#06060a",
    theme_color: "#06060a",
    lang: "fr",
    dir: "ltr",
    categories: ["games", "entertainment"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
