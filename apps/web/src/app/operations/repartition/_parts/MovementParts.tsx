"use client";

// ============================================================================
// IRIS — pièces communes de la vue « Mouvements » : état, ponctualité, trajet,
// durées en heures et minutes, phrase d'un refus
// ============================================================================

import { useCallback } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { splitMinutes, type TransportMovement, type TransportStatus } from "@/lib/transport";
import type { TransportFailure } from "@/lib/store/slices/transport";
import type { ConduiteDict } from "@/lib/i18n/areas/conduite.fr";

export type TransportDict = ConduiteDict["transport"];

const STATUS_TONE: Record<TransportStatus, Tone> = { planned: "gray", en_route: "blue", arrived: "green", cancelled: "gray" };

/** L'état d'un mouvement : le libellé le dit, la couleur l'appuie. */
export function MovementStatusPill({ status, size }: { status: TransportStatus; size?: "sm" | "md" }) {
  const tr = useModules().conduite.transport;
  return <Pill tone={STATUS_TONE[status]} size={size} label={tr.statuses[status]} />;
}

/** En route : à l'heure, en retard, ou arrivée dépassée. Ailleurs : rien. */
export function Punctuality({ m }: { m: Pick<TransportMovement, "status" | "delayMin" | "overdue"> }) {
  const tr = useModules().conduite.transport;
  const f = useFormat();
  if (m.status !== "en_route") return null;
  if (m.overdue) return <Pill tone="red" size="sm" label={tr.overdue} />;
  if (m.delayMin > 0) return <Pill tone="amber" size="sm" label={tpl(tr.late, { n: f.n(m.delayMin) })} />;
  return <Pill tone="green" size="sm" label={tr.on_time} />;
}

/** Départ → destination. La flèche est une icône : elle se retourne en arabe, un caractère « → » non. */
export function Route({ from, to }: { from: string; to: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span dir="auto">{from}</span>
      <Icon path={UI_ICONS.arrowLeft} size={12} strokeWidth={2.2} className="shrink-0 rotate-180 text-fg-3 rtl:rotate-0" />
      <span dir="auto">{to}</span>
    </span>
  );
}

/** Une durée en minutes, dite en heures et minutes dans la langue de l'écran. */
export function useDuration(): (min: number) => string {
  const tr = useModules().conduite.transport;
  const f = useFormat();
  return useCallback(
    (min: number) => {
      const { h, m } = splitMinutes(min);
      if (h === 0) return tpl(tr.m, { m: f.n(m) });
      if (m === 0) return tpl(tr.h, { h: f.n(h) });
      return tpl(tr.hm, { h: f.n(h), m: f.n(m) });
    },
    [tr, f],
  );
}

/** Les plaques des véhicules nommés, ou les moyens écrits, ou un tiret. */
export function meansText(m: TransportMovement, tr: TransportDict): string {
  const plates = m.vehicles.map((v) => (v.found ? v.plate : tpl(tr.vehicle_gone, { plate: v.plate })));
  return [m.means, ...plates].filter(Boolean).join(" · ") || "—";
}

/** La phrase qui dit pourquoi un geste n'a pas abouti, dans la langue de l'écran. */
export function transportFailureText(r: { reason: TransportFailure }, tr: TransportDict): string {
  if (r.reason === "invalid") return tr.err_invalid;
  if (r.reason === "conflict") return tr.err_conflict;
  if (r.reason === "denied") return tr.err_denied;
  if (r.reason === "missing") return tr.err_missing;
  return tr.err_network;
}
