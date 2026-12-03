export type GameCategory = "exclusif" | "instantane" | "table" | "machine";

export type GameMeta = {
  slug: string;
  name: string;
  tagline: string;
  category: GameCategory;
  accent: string;
  emoji: string;
  badge?: string;
};

export const GAMES: GameMeta[] = [
  {
    slug: "aviator",
    name: "Aviator",
    tagline: "L'avion décolle, encaisse avant le crash",
    category: "exclusif",
    accent: "#e11d48",
    emoji: "✈️",
    badge: "LIVE",
  },
  {
    slug: "mines",
    name: "Mines",
    tagline: "Révèle les gemmes, évite les bombes",
    category: "exclusif",
    accent: "#22d3ee",
    emoji: "💎",
    badge: "POPULAIRE",
  },
  {
    slug: "plinko",
    name: "Plinko",
    tagline: "Lâche la bille, touche le jackpot",
    category: "exclusif",
    accent: "#a78bfa",
    emoji: "🔻",
  },
  {
    slug: "dice",
    name: "Dice",
    tagline: "Plus ou moins, à toi de voir",
    category: "instantane",
    accent: "#34d399",
    emoji: "🎲",
  },
  {
    slug: "limbo",
    name: "Limbo",
    tagline: "Vise le multiplicateur, tente la lune",
    category: "instantane",
    accent: "#f472b6",
    emoji: "🚀",
  },
  {
    slug: "wheel",
    name: "Wheel",
    tagline: "La roue tourne, le risque paie",
    category: "instantane",
    accent: "#fbbf24",
    emoji: "🎡",
  },
  {
    slug: "coinflip",
    name: "Coinflip",
    tagline: "Pile ou face, doublé ou rien",
    category: "instantane",
    accent: "#60a5fa",
    emoji: "🪙",
  },
  {
    slug: "roulette",
    name: "Roulette",
    tagline: "Roulette européenne, zéro unique",
    category: "table",
    accent: "#f87171",
    emoji: "🎯",
  },
  {
    slug: "blackjack",
    name: "Blackjack",
    tagline: "Approche 21 sans dépasser",
    category: "table",
    accent: "#4ade80",
    emoji: "🃏",
  },
  {
    slug: "slots",
    name: "Slots Boula",
    tagline: "3 rouleaux, 25x maximum",
    category: "machine",
    accent: "#fb923c",
    emoji: "🎰",
  },
];

export function gameBySlug(slug: string): GameMeta | null {
  return GAMES.find((game) => game.slug === slug) ?? null;
}

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  exclusif: "Jeux exclusifs",
  instantane: "Jeux instantanés",
  table: "Jeux de table",
  machine: "Machines à sous",
};
