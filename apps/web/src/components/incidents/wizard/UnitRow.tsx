"use client";

import { SideMark } from "@/components/console";
import { tpl } from "@/lib/i18n/format";
import { sideOfUnit } from "@/lib/sides";
import { useModules } from "@/lib/store";
import type { UnitPost } from "@/lib/useUnitPosts";
import { ResponderRow } from "./ResponderRow";

/** Une unité à cocher : d'où elle partira, ou qui la tient quand ce compte ne peut pas la déplacer. */
export function UnitRow({
  unit,
  post,
  selected,
  suggested,
  marked,
  disabled = false,
  onToggle,
}: {
  unit: { id: string; nom: string; ville: string; km: number | null; corps?: string };
  post: UnitPost;
  selected: boolean;
  suggested: boolean;
  /** Les deux côtés se côtoient dans la liste : chaque ligne dit le sien. */
  marked: boolean;
  disabled?: boolean;
  onToggle: (id: string) => void;
}) {
  const wz = useModules().operations.wizard;
  const from = post.elsewhere.join(", ");
  const note = !post.movable ? wz.unit_held : from ? tpl(selected ? wz.unit_leaves : wz.unit_serves, { from }) : post.away ? wz.unit_away : undefined;
  return (
    <ResponderRow
      item={unit}
      selected={selected}
      suggested={suggested}
      marks={marked ? <SideMark side={sideOfUnit(unit)} size="xs" /> : undefined}
      note={note}
      disabled={disabled || !post.movable}
      onToggle={onToggle}
    />
  );
}
