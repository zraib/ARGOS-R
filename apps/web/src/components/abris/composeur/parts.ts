"use client";

// Les composants, nommés et rangés pour qui compose : la palette, la liste
// « composant à régler », les phrases des contrôles parlent les mêmes mots.

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { SERVICE_ICON } from "@/components/abris/maquette/texts";
import { FAMILY_ICON } from "@/components/abris/signals";
import { UI_ICONS } from "@/lib/icons";
import { partCodes, type PartType, type ShelterPart } from "@/lib/maquette";

const BED = "M3 18V7 M3 14h18v4 M21 14v-2a3 3 0 00-3-3h-7v5 M7 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3";
const HALL = "M3 21V11c0-4 4-7 9-7s9 3 9 7v10 M2 21h20 M9 21v-5h6v5";
const LAMP = "M12 21V9 M8 21h8 M9 9h6l-1-4h-4z M6 6l-2-1 M18 6l2-1";
const ROAD = "M7 21L10 3 M17 21L14 3 M12 5v2 M12 11v2 M12 17v2";
const PITCH = "M3 5h18v14H3z M12 5v14 M12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5";
const TREE = "M12 21v-7 M12 14a5 5 0 005-5c0-3-2-6-5-6S7 6 7 9a5 5 0 005 5z M12 17l3-2";
const CABINS = "M4 20V5h16v15 M9.3 5v15 M14.7 5v15 M2 20h20";

export const PART_ICON: Record<PartType, string> = {
  tents: UI_ICONS.tent,
  wing: FAMILY_ICON.dur,
  dorm: BED,
  hall: HALL,
  reception: SERVICE_ICON.reception,
  medical: SERVICE_ICON.medical,
  kitchen: SERVICE_ICON.kitchen,
  store: SERVICE_ICON.store,
  children: SERVICE_ICON.children,
  water: SERVICE_ICON.water,
  toilets: CABINS,
  parking: SERVICE_ICON.parking,
  mast: LAMP,
  road: ROAD,
  pitch: PITCH,
  tree: TREE,
};

export const PART_GROUPS = [
  { key: "sleep", parts: ["tents", "wing", "dorm", "hall"] },
  { key: "water", parts: ["toilets", "water"] },
  { key: "services", parts: ["reception", "medical", "kitchen", "store", "children", "parking"] },
  { key: "ground", parts: ["road", "mast", "tree", "pitch"] },
] as const satisfies readonly { key: string; parts: readonly PartType[] }[];

/** Le nom de chaque composant du plan : son repère s'il en a un, un numéro d'ordre quand il y en a plusieurs. */
export function usePartNames(parts: readonly ShelterPart[]): Map<string, string> {
  const q = useModules().composeur;
  return useMemo(() => {
    const codes = partCodes(parts);
    const total = new Map<PartType, number>();
    for (const p of parts) total.set(p.type, (total.get(p.type) ?? 0) + 1);
    const seen = new Map<PartType, number>();
    return new Map(
      parts.map((p) => {
        const rank = (seen.get(p.type) ?? 0) + 1;
        seen.set(p.type, rank);
        const mark = codes.get(p.id) ?? ((total.get(p.type) ?? 0) > 1 ? String(rank) : "");
        return [p.id, `${q[`p_${p.type}`]} ${mark}`.trim()];
      }),
    );
  }, [parts, q]);
}
