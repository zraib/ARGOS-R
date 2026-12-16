"use client";

// ============================================================================
// IRIS — écran Personnel, volet « Engagements »
//
// Les personnes engagées sur un incident, les plus anciennes d'abord : c'est
// dans cet ordre que tombent les relèves. Chaque ligne dit depuis quand, où
// en est le compteur avant relève, et signale ce qui attend une décision —
// une relève due, un incident déjà clos (l'engagement est à libérer). On
// filtre par incident, on choisit des lignes et on les libère d'un geste ;
// le nom ouvre la fiche, qui propose les relèves.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { Table, TR, TD, TD_MUTED } from "@/components/ui/Table";
import { FIELD, LABEL } from "@/app/administration/_parts/AdminUI";
import { Champ, Compteur, useNombre } from "@/components/opsnet/OpsnetParts";
import { SelectBox, SelectionBar, useEngagementRights } from "@/components/registres/RegistresParts";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { releaseTargetOf, type EngagementView, type PeopleDirectoryView, type ReleaseTarget } from "@/lib/registres";
import { engagementIncidents, openPersonEngagements, personEngagements, reliefProgress } from "@/lib/annuaire";
import { useDuree } from "@/components/annuaire/PeopleCharts";

/** Le compteur avant relève : une jauge courte, ambre une fois le seuil passé. */
function Jauge({ e, reliefHours }: { e: EngagementView; reliefHours: number }) {
  const a = useModules().annuaire;
  const duree = useDuree();
  const { n } = useFormat();
  const v = reliefProgress(e.hours, reliefHours);
  return (
    <div className="flex min-w-[7rem] flex-col gap-1">
      <span className="text-xs font-semibold tabular-nums text-fg">{duree(e.hours)}</span>
      <span className="block h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <span className={`block h-full rounded-full ${e.relief ? "bg-amber-500" : "bg-blue-500"}`} style={{ width: `${Math.round(v * 100)}%` }} />
      </span>
      <span className="sr-only">{tpl(a.e_progress, { dur: duree(e.hours), h: n(reliefHours) })}</span>
    </div>
  );
}

function Drapeaux({ e }: { e: EngagementView }) {
  const a = useModules().annuaire;
  if (!e.relief && e.incidentOpen) return <span className="text-fg-3">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {e.relief && <Pill tone="amber" label={a.e_relief} size="sm" />}
      {!e.incidentOpen && <Pill tone="red" label={a.e_closed} size="sm" />}
    </span>
  );
}

function Nom({ e, onOpen }: { e: EngagementView; onOpen: (id: string) => void }) {
  const a = useModules().annuaire;
  return (
    <button
      type="button"
      className="text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline"
      aria-label={tpl(a.open_profile, { nom: e.label })}
      onClick={() => onOpen(e.resourceId)}
    >
      <bdi>{e.label}</bdi>
    </button>
  );
}

export function PeopleEngagementsView({ dir, onOpen }: { dir: PeopleDirectoryView; onOpen: (id: string) => void }) {
  const m = useModules();
  const a = m.annuaire;
  const d = m.registres;
  const nombre = useNombre();
  const fmt = useFormat();
  const uid = useId();
  const rights = useEngagementRights();
  const canRelease = dir.canRelease && rights.canRelease;
  const [incident, setIncident] = useState<string>("all");
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [targets, setTargets] = useState<ReleaseTarget[] | null>(null);

  const all = useMemo(() => personEngagements(dir.open), [dir.open]);
  const incidents = useMemo(() => engagementIncidents(dir.open), [dir.open]);
  // Un incident choisi puis vidé (tout libéré) : on revient à « tous ».
  const courant = incident === "all" || incidents.some((i) => i.id === incident) ? incident : "all";
  const rows = useMemo(() => openPersonEngagements(dir.open, courant), [dir.open, courant]);
  const relief = all.filter((e) => e.relief).length;
  const stale = all.filter((e) => !e.incidentOpen).length;

  const chosen = all.filter((e) => ids.has(e.id));
  const allShown = rows.length > 0 && rows.every((e) => ids.has(e.id));
  const toggle = (id: string, on: boolean) =>
    setIds((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const setAll = (on: boolean) =>
    setIds((cur) => {
      const next = new Set(cur);
      for (const e of rows) {
        if (on) next.add(e.id);
        else next.delete(e.id);
      }
      return next;
    });
  const clear = () => setIds(new Set());

  if (all.length === 0) return <EmptyState carte label={a.e_empty} />;

  const headers = [a.e_col_person, a.e_col_holder, a.e_col_incident, a.e_col_since, a.e_col_flags];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <p className="min-w-0 flex-1 text-sm text-fg-2">
          {tpl(a.e_summary, { n: nombre(all.length), r: nombre(relief), c: nombre(stale) })}
        </p>
        <div className="w-full sm:w-80">
          <label htmlFor={`${uid}-inc`} className={LABEL}>{a.e_incident}</label>
          <select id={`${uid}-inc`} className={FIELD} value={courant} onChange={(e) => setIncident(e.target.value)}>
            <option value="all">{`${a.e_all_incidents} (${nombre(all.length)})`}</option>
            {incidents.map((i) => (
              <option key={i.id} value={i.id}>{`${i.label} (${nombre(i.n)})`}</option>
            ))}
          </select>
        </div>
        <Compteur n={rows.length} total={all.length} />
      </div>

      {rows.length === 0 && <EmptyState carte label={a.e_empty_filter} />}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table caption={a.e_caption} headers={canRelease ? [<SelectBox key="all" checked={allShown} onChange={setAll} label={d.select_all} />, ...headers] : headers}>
            {rows.map((e) => (
              <tr key={e.id} className={TR}>
                {canRelease && (
                  <td className="w-10 px-4 py-2.5">
                    <SelectBox checked={ids.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(d.select_row, { label: e.label })} />
                  </td>
                )}
                <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                  <Nom e={e} onOpen={onOpen} />
                  <span dir="auto" className="block max-w-[14rem] truncate text-[11px] text-fg-3 [text-align:match-parent]"><bdi>{e.detail || "—"}</bdi></span>
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[14rem] [text-align:match-parent]`}>
                  <span dir="auto" className="block line-clamp-2 break-words [text-align:match-parent]" title={e.holderName}><bdi>{e.holderName}</bdi></span>
                  <span className="block text-fg-3">{d.holder_kind[e.holderKind]}</span>
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[18rem] [text-align:match-parent]`}>
                  <span className="block truncate text-fg-2" title={e.incidentLabel}><bdi>{e.incidentLabel}</bdi></span>
                  {e.mission && <span className="block truncate text-fg-3" title={e.mission}><bdi>{e.mission}</bdi></span>}
                </td>
                <td className={TD}>
                  <Jauge e={e} reliefHours={dir.reliefHours} />
                  <span className="mt-1 block whitespace-nowrap text-[11px] text-fg-3" title={tpl(a.e_by, { name: e.assignedByName || e.assignedBy })}>{fmt.dayTime(e.assignedAt)}</span>
                </td>
                <td className={TD}><Drapeaux e={e} /></td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((e) => (
            <li key={e.id} className="carte flex flex-col gap-2.5 p-3">
              <div className="flex items-start justify-between gap-2">
                {canRelease && (
                  <span className="-ms-2 -mt-2 shrink-0">
                    <SelectBox checked={ids.has(e.id)} onChange={(on) => toggle(e.id, on)} label={tpl(d.select_row, { label: e.label })} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Nom e={e} onOpen={onOpen} />
                  <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]"><bdi>{e.holderName}</bdi></div>
                </div>
                <Drapeaux e={e} />
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={a.e_col_incident} className="col-span-2"><bdi>{e.incidentLabel}</bdi>{e.mission && <> · <bdi>{e.mission}</bdi></>}</Champ>
                <Champ label={a.e_col_since} className="col-span-2"><Jauge e={e} reliefHours={dir.reliefHours} /></Champ>
              </dl>
            </li>
          ))}
        </ul>
      )}

      {canRelease && (
        <SelectionBar
          count={chosen.length}
          onClear={clear}
          extra={
            chosen.length > 0 ? (
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => setTargets(chosen.map(releaseTargetOf))}>
                {chosen.length === 1 ? d.release.title : tpl(d.release.title_n, { n: nombre(chosen.length) })}
              </button>
            ) : undefined
          }
        />
      )}
      {targets && <ReleaseModal targets={targets} onClose={() => setTargets(null)} onDone={clear} />}
    </div>
  );
}
