"use client";

// ============================================================================
// IRIS — pièces communes à la liste nominative et au parc de véhicules d'une
// unité (ADR 0026) : pastilles d'état, historique d'une fiche, phrase d'échec.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill, type Tone } from "@/components/ui/Pill";
import { historyOf, type MemberStatus, type RosterEvent, type VehicleStatus } from "@/lib/roster";
import type { RosterFailure } from "@/lib/store/slices/roster";
import type { CapaciteDict } from "@/lib/i18n/areas/capacite.fr";

type Dict = CapaciteDict["roster"];

// Déployé ou engagé : bleu, comme une unité déployée — une information, pas une alerte.
const MEMBER_TONES: Record<MemberStatus, Tone> = { deployed: "blue", available: "green", rest: "gray", unavailable: "amber" };
const VEHICLE_TONES: Record<VehicleStatus, Tone> = { engaged: "blue", available: "green", maintenance: "amber", out_of_service: "red" };

export function MemberStatusPill({ status }: { status: MemberStatus }) {
  const r = useModules().capacite.roster;
  return <Pill tone={MEMBER_TONES[status]} label={r.member_status[status]} />;
}

export function VehicleStatusPill({ status }: { status: VehicleStatus }) {
  const r = useModules().capacite.roster;
  return <Pill tone={VEHICLE_TONES[status]} label={r.vehicle_status[status]} />;
}

/** La phrase qui dit pourquoi un geste n'a pas abouti. */
export function failureText(reason: RosterFailure, r: Dict, register: "members" | "vehicles"): string {
  if (reason === "denied") return r.err_denied;
  if (reason === "missing") return r.err_missing;
  if (reason === "conflict") return register === "members" ? r.err_conflict_member : r.err_conflict_vehicle;
  if (reason === "invalid") return r.err_invalid;
  return r.err_network;
}

/** L'historique d'une fiche, le plus récent d'abord : ce qui s'est passé, qui, quand. */
export function HistoryList({ card, register, headingId }: { card: { history: RosterEvent[] }; register: "members" | "vehicles"; headingId: string }) {
  const r = useModules().capacite.roster;
  const fmt = useFormat();
  const statut = (v: string | undefined) => {
    if (!v) return "—";
    return register === "members" ? (r.member_status[v as MemberStatus] ?? v) : (r.vehicle_status[v as VehicleStatus] ?? v);
  };
  const quoi = (e: RosterEvent) => {
    if (e.kind === "added") return r.ev_added;
    if (e.kind === "changed") {
      const champs = (e.fields ?? []).map((f) => r.fields[f as keyof Dict["fields"]] ?? f).join(", ");
      return tpl(r.ev_changed, { fields: champs || "—" });
    }
    if (e.kind === "status") return tpl(register === "members" ? r.ev_status_member : r.ev_status_vehicle, { from: statut(e.from), to: statut(e.to) });
    return tpl(register === "members" ? r.ev_transferred_member : r.ev_transferred_vehicle, { from: e.fromName ?? "—", to: e.toName ?? "—" });
  };
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className="surtitre">{r.history}</h3>
      <ol className="flex flex-col">
        {historyOf(card).map((e, i) => (
          <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
            <p dir="auto" className="text-sm leading-snug text-fg [text-align:match-parent]">{quoi(e)}</p>
            <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(r.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
