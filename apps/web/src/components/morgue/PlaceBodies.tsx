"use client";

// ============================================================================
// IRIS — les morts d'un établissement, et leur morgue (ADR 0070)
//
// Le même volet pour un hôpital et pour un hôpital de campagne : ceux qui
// attendent une morgue, ceux qui sont partis et que la morgue n'a pas encore
// reçus, et le geste qui en annonce un.
// ============================================================================

import { useState, type ReactNode } from "react";
import { DeathModal, type DeathPlace } from "@/components/morgue/DeathModal";
import { useMortuaryRegistry } from "@/components/morgue/useMortuaryRegistry";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS } from "@/lib/icons";
import { freePlaces, levelOf, nearestSites, sitesOfHospital } from "@/lib/morgue";
import { HREF } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { bodiesWaiting, patientsOf, type TriageVictim } from "@/lib/triage";
import type { MortuaryRecord } from "@/lib/types";

export interface PlaceDeaths {
  records: readonly MortuaryRecord[];
  /** Partis d'ici, pas encore reçus. */
  leaving: readonly MortuaryRecord[];
  /** Constatés morts ici, sans morgue. */
  waiting: readonly TriageVictim[];
  /** Suivis au tri et soignés ici : leur décès se déclare sur leur fiche. */
  patients: readonly TriageVictim[];
  reload: () => Promise<void>;
}

export function usePlaceDeaths({ kind, id }: Pick<DeathPlace, "kind" | "id">): PlaceDeaths {
  const { records, reload } = useMortuaryRegistry();
  const board = useArgos((s) => s.triageBoard);
  return {
    records,
    reload,
    leaving: records.filter((r) => r.origin?.kind === kind && r.origin.id === id && r.pendingReceipt),
    waiting: board ? bodiesWaiting(board, kind, id) : [],
    patients: board ? patientsOf(board.victims, kind, id) : [],
  };
}

export function PlaceBodies({
  place,
  deaths,
  canDeclare,
  ll,
  region,
  hospitalId,
  incidentId,
  onChanged,
  children,
}: {
  place: DeathPlace;
  deaths: PlaceDeaths;
  canDeclare: boolean;
  ll?: [number, number];
  region?: string;
  /** L'établissement dont la morgue passe d'abord : lui-même, ou celui de rattachement. */
  hospitalId?: string;
  /** L'opération que l'établissement sert. */
  incidentId?: string;
  onChanged?: () => void;
  /** Un geste de plus, à côté de l'annonce. */
  children?: ReactNode;
}) {
  const m = useModules();
  const d = m.deces;
  const { n } = useFormat();
  const morgues = useArgos((s) => s.morgues);
  const [open, setOpen] = useState<"new" | TriageVictim | null>(null);
  const { records, leaving, waiting, patients, reload } = deaths;
  const attached = place.kind === "hospital" ? sitesOfHospital(place.id, morgues) : [];
  const nearest = attached.length === 0 ? nearestSites(ll, morgues, records, { region, hospitalId })[0]?.site : undefined;
  const done = () => {
    setOpen(null);
    void reload();
    onChanged?.();
  };

  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="corps-ici">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="corps-ici" className="flex items-center gap-2 text-[13px] font-semibold text-fg">
          <Icon path={NAV_ICONS.morgue} size={15} className="text-fg-3" />
          {d.place[place.kind]}
        </h3>
        <ScreenLink href={HREF.morgue} className="cible-tactile inline-flex items-center text-xs font-medium text-accent hover:underline">
          {m.morgue.open_service}
        </ScreenLink>
      </div>
      <ul className="flex flex-col gap-1 text-[13px] text-fg-2">
        {attached.map((site) => (
          <li key={site.id}>
            <span dir="auto" className="text-fg">{site.nom}</span> · {{ mobile: m.morgue.level_mobile, regional: m.morgue.level_regional, city: m.morgue.level_city }[levelOf(site)]} ·{" "}
            <span className="tabular-nums">{tpl(m.sante.hn_svc_free, { f: n(Math.max(0, freePlaces(site, records))), t: n(site.capacity) })}</span>
          </li>
        ))}
        {attached.length === 0 && (
          <li>
            {d.place_none[place.kind]}
            {nearest && (
              <>
                {" "}· {d.nearest} <span dir="auto" className="text-fg">{nearest.nom}</span> (<span dir="auto">{nearest.ville}</span>)
              </>
            )}
          </li>
        )}
      </ul>

      {waiting.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line" aria-label={d.waiting}>
          {waiting.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-mono text-sm font-semibold text-fg">{v.tag}</p>
                <p dir="auto" className="text-xs leading-snug text-fg-3 [text-align:match-parent]">{[d.waits, v.note].filter(Boolean).join(" ")}</p>
              </div>
              <button type="button" onClick={() => setOpen(v)} className="btn-primaire cible-tactile text-[13px] max-sm:w-full">
                {d.entrust}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
        {canDeclare && (
          <button type="button" onClick={() => setOpen("new")} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
            {d.declare}
          </button>
        )}
        {children}
        <p className="min-w-0 flex-1 basis-48 text-xs text-fg-2">
          {leaving.length === 0 ? d.pending_none : leaving.map((r) => tpl(d.pending, { ref: r.reference, name: morgues.find((x) => x.id === r.mid)?.nom ?? r.mid })).join(" · ")}
        </p>
      </div>
      {open === "new" && <DeathModal place={place} patients={patients} defaultIncident={incidentId} onClose={() => setOpen(null)} onDone={done} />}
      {open && open !== "new" && <DeathModal victim={open} onClose={() => setOpen(null)} onDone={done} />}
    </section>
  );
}
