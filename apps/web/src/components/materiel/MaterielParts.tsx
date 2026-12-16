"use client";

// ============================================================================
// IRIS — Moyens et équipement : petites pièces partagées par les vues
// (pastilles d'état du matériel, de nature d'un engagement, de ce qu'il
// appelle ; nom d'une entité avec sa ville).
// ============================================================================

import { useModules } from "@/lib/store";
import { Pill, type Tone } from "@/components/ui/Pill";
import type { EquipCondition } from "@/lib/data/modules";
import { engagementFlag } from "@/lib/materiel";
import type { EngagementKind, EngagementView } from "@/lib/registres";

const CONDITION: Record<EquipCondition, { tone: Tone; key: "cond_ok" | "cond_repair" | "cond_oos" }> = {
  ok: { tone: "green", key: "cond_ok" },
  repair: { tone: "amber", key: "cond_repair" },
  oos: { tone: "red", key: "cond_oos" },
};

/** L'état d'un article : opérationnel, à réparer, hors service. */
export function CondPill({ cond, size }: { cond: string; size?: "sm" | "md" }) {
  const m = useModules();
  const c = CONDITION[cond as EquipCondition] ?? CONDITION.ok;
  return <Pill tone={c.tone} label={m.equip[c.key]} size={size} />;
}

const KIND_TONE: Record<EngagementKind, Tone> = { person: "blue", vehicle: "purple", stock: "amber" };

/** La nature d'un moyen engagé : véhicule ou matériel. */
export function KindPill({ kind }: { kind: EngagementKind }) {
  const d = useModules().registres;
  return <Pill tone={KIND_TONE[kind]} label={d.kind[kind]} size="sm" />;
}

/** Ce qu'appelle un engagement ouvert : libérer (incident clos), relever (trop long). Rien sinon. */
export function FlagPill({ engagement }: { engagement: EngagementView }) {
  const d = useModules().registres;
  const flag = engagementFlag(engagement);
  if (flag === "closed") return <Pill tone="red" label={d.incident_closed} size="sm" />;
  if (flag === "relief") return <Pill tone="amber" label={d.relief} size="sm" />;
  return null;
}

/** Une entité et sa ville, sur deux lignes, chacune dans son sens d'écriture. */
export function HolderCell({ name, city }: { name: string; city?: string }) {
  return (
    <span className="block min-w-0">
      <span dir="auto" className="block truncate text-[13px] text-fg [text-align:match-parent]">
        <bdi>{name}</bdi>
      </span>
      {city && (
        <span dir="auto" className="block truncate text-[11px] text-fg-3 [text-align:match-parent]">
          <bdi>{city}</bdi>
        </span>
      )}
    </span>
  );
}
