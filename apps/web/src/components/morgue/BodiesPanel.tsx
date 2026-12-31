"use client";

// ============================================================================
// IRIS — les corps d'une morgue : une fiche de présentation par dossier
//
// Ceux que les hôpitaux et le terrain annoncent se réceptionnent ; les autres
// s'enregistrent ici. Puis, selon la morgue : identifier, prélever, remettre à
// la famille, transférer. Une morgue mobile reçoit, prélève et transfère ; le
// reste se fait dans une morgue fixe (ADR 0050).
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { levelOf } from "@/lib/morgue";
import { namedAs, personName, whenShort } from "@/lib/victims";
import { DVI_TONES, IconButton } from "@/components/responsibility/Shared";
import { AdmitBodyModal } from "@/components/morgue/AdmitBodyModal";
import { RecordDetailModal, authorityLine } from "@/components/morgue/RecordDetailModal";
import { GestureButtons, useBodyGestures } from "@/components/morgue/useBodyGestures";
import type { MorgueSite, MortuaryRecord } from "@/lib/types";

export function BodiesPanel({
  site,
  corps,
  records,
  canWrite,
  onChanged,
}: {
  site: MorgueSite;
  /** Les dossiers de ce site, dans l'ordre du registre. */
  corps: readonly MortuaryRecord[];
  /** Tout le registre lisible : le transfert y compte les places des autres sites. */
  records: readonly MortuaryRecord[];
  canWrite: boolean;
  onChanged: () => void;
}) {
  const m = useModules();
  const b = m.poste.body;
  const morgues = useArgos((s) => s.morgues);
  const [admitting, setAdmitting] = useState(false);
  const [detail, setDetail] = useState<MortuaryRecord | null>(null);
  const gestures = useBodyGestures({ keeps: (mid) => canWrite && mid === site.id, records, onChanged });
  const mobile = levelOf(site) === "mobile";

  const fait = (label: string, value: string, mono = false) => (
    <div className="min-w-0">
      <dt className="text-fg-3">{label}</dt>
      <dd className={`break-words text-fg ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
  return (
    <>
      {canWrite && (
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="min-w-0 flex-1 basis-56 text-xs text-fg-3">{mobile ? b.mobile_hint : null}</p>
          <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => setAdmitting(true)}>
            <Icon path={UI_ICONS.plus} size={14} />
            {b.admit}
          </button>
        </header>
      )}
      {corps.length === 0 ? (
        <EmptyState carte label={m.morgue.no_record} />
      ) : (
        <ul className="flex flex-col gap-2">
          {corps.map((r) => {
            const connu = !r.namesHidden && !!(r.identifiedAs || personName(r));
            return (
              <li key={r.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-line bg-surface-2 p-3">
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[13px] font-semibold text-fg">{r.reference}</span>
                    <Pill tone={DVI_TONES[r.status]} label={m.resp.dvi_status[r.status]} />
                    {r.pendingReceipt && <Pill tone="amber" label={m.morgue.pending_badge} />}
                  </div>
                  <p className={`mt-1 text-sm ${connu ? "font-semibold text-fg" : "text-fg-2"}`}>{namedAs(r, m.victims)}</p>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">
                    {fait(m.victims.death_at, whenShort(r.deathAt) ?? m.victims.time_unknown)}
                    {fait(m.resp.g_sex, m.resp.dvi_sex[r.sex ?? "unknown"])}
                    {fait(m.victims.f_age, r.age !== undefined ? `${r.age} ${m.victims.years}` : r.ageRange ?? m.victims.age_unknown)}
                    {!r.namesHidden && fait(m.victims.f_cni, r.cni ?? "—", true)}
                    <div className="col-span-2 min-w-0">
                      <dt className="text-fg-3">{m.morgue.col_origin}</dt>
                      <dd className="break-words text-fg">
                        {r.origin ? (r.origin.kind === "hospital" ? `${m.morgue.origin_hospital} · ${r.origin.label}` : `${m.morgue.origin_field}${r.origin.label ? ` · ${r.origin.label}` : ""}`) : (r.foundAt ?? "—")}
                        {r.incidentId ? ` · ${r.incidentId}` : ""}
                      </dd>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <dt className="text-fg-3">{m.morgue.id_method}</dt>
                      <dd dir="auto" className="break-words text-fg [text-align:match-parent]">{r.idMethod ? `${m.morgue.id_methods[r.idMethod]} · ${whenShort(r.identifiedAt) ?? ""} · ${r.identifiedBy ?? ""}` : m.morgue.id_none}</dd>
                    </div>
                    {r.idAuthority && (
                      <div className="col-span-2 min-w-0">
                        <dt className="text-fg-3">{m.pertes.body.authority}</dt>
                        <dd dir="auto" className="break-words text-fg [text-align:match-parent]">{authorityLine(m, r)}</dd>
                      </div>
                    )}
                  </dl>
                  {r.note && <p className="mt-2 text-xs leading-relaxed text-fg-2">{r.note}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <IconButton icon={UI_ICONS.info} label={`${m.morgue.detail} — ${r.reference}`} onClick={() => setDetail(r)} />
                  <GestureButtons gestures={gestures} record={r} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {admitting && <AdmitBodyModal site={site} onClose={() => setAdmitting(false)} onDone={() => { setAdmitting(false); onChanged(); }} />}
      {detail && <RecordDetailModal record={detail} sites={morgues} gestures={gestures} onClose={() => setDetail(null)} />}
      {gestures.windows}
    </>
  );
}
