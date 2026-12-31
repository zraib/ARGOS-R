import type { FeedItem } from "@/lib/types";

/**
 * La couleur du point d'une ligne du fil. Le serveur envoie une teinte, pas une
 * classe à poser telle quelle : une classe que la feuille de style ne contient
 * pas laissait un trou à la place du point.
 */
const DOT: Record<FeedItem["c"], string> = {
  "bg-danger-500": "bg-danger-500",
  "bg-or-500": "bg-amber-500",
  "bg-blue-500": "bg-blue-500",
  "bg-green-500": "bg-emerald-500",
  "bg-rdia-500": "bg-fg-3",
  "bg-sky-500": "bg-sky-500",
  "bg-slate-500": "bg-fg-3",
  "bg-gray-400": "bg-fg-3",
};

/** Une ligne d'une version antérieure peut porter une autre teinte : elle garde un point neutre. */
export const feedDot = (c: FeedItem["c"]): string => DOT[c] ?? "bg-fg-3";
