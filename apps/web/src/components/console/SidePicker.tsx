"use client";

// ============================================================================
// IRIS — qui tient un abri ou une morgue : des militaires ou des civils
//
// Le choix a une conséquence, dite sous chaque tuile : un site militaire reste
// caché aux comptes civils tant que le PC FAR ne le partage pas.
// ============================================================================

import { ChoiceTiles } from "@/components/console/Composer";
import { SIDE_ICONS } from "@/components/console/SideMark";
import { useModules } from "@/lib/store";
import { SIDES, type Side } from "@/lib/sides";

export function SidePicker({ value, onChange }: { value: Side; onChange: (v: Side) => void }) {
  const d = useModules().moyens;
  const texte: Record<Side, { title: string; sub: string }> = {
    military: { title: d.side_held_military, sub: d.side_held_military_sub },
    civil: { title: d.side_held_civil, sub: d.side_held_civil_sub },
  };
  return (
    <ChoiceTiles
      label={d.side_held}
      columns="grid-cols-1 sm:grid-cols-2"
      tiles={SIDES.map((v) => ({ value: v, icon: SIDE_ICONS[v], ...texte[v] }))}
      value={value}
      onChange={onChange}
    />
  );
}
