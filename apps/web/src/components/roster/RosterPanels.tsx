"use client";

// ============================================================================
// IRIS — volets « Personnel » et « Véhicules » d'une entité (ADR 0026, 0032)
//
// La liste nominative et le parc de véhicules d'une unité, d'un établissement
// de santé, d'un abri ou d'un site mortuaire viennent du serveur
// (`/<entités>/:id/members|vehicles`). Chaque volet se filtre par
// disponibilité ou par état, se cherche, et ouvre la fiche d'une ligne ; le
// bouton d'ajout n'apparaît que si le serveur dit que le compte peut ajouter.
// Un compte qui engage (`assignments:create`) choisit des lignes libres et les
// engage sur un incident ; un compte qui libère (`assignments:update`) libère
// celles qui sont engagées.
// ============================================================================

import { useEffect, useState, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MONO, TD_MUTED } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { Champ, Chargement, Compteur, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";
import {
  MEMBER_STATUSES,
  VEHICLE_STATUSES,
  countBy,
  filterMembers,
  filterVehicles,
  type CardEngagement,
  type HolderKind,
  type MemberStatus,
  type MemberView,
  type VehicleStatus,
  type VehicleView,
} from "@/lib/roster";
import { isFree, type Pick, type ReleaseTarget } from "@/lib/registres";
import { MemberStatusPill, VehicleStatusPill } from "@/components/roster/RosterParts";
import { SelectBox, SelectionBar, useEngagementRights } from "@/components/registres/RegistresParts";
import { AssignModal } from "@/components/registres/AssignModal";
import { ReleaseModal } from "@/components/registres/ReleaseModal";
import { MemberModal } from "@/components/roster/MemberModal";
import { VehicleModal } from "@/components/roster/VehicleModal";

/**
 * Tient la liste nominative et le parc de véhicules d'une entité ouverts tant
 * que l'écran est affiché, et les relit dès que les droits sont connus. Les
 * fiches d'unité, d'établissement, d'abri, de site mortuaire et le parc du
 * responsable d'équipement s'en servent.
 */
export function useHolderRoster(kind: HolderKind, id: string): void {
  const permissions = useArgos((s) => s.permissions);
  const openRoster = useArgos((s) => s.openRoster);
  const loadRoster = useArgos((s) => s.loadRoster);
  useEffect(() => {
    openRoster({ kind, id });
  }, [kind, id, openRoster]);
  useEffect(() => () => openRoster(null), [openRoster]);
  useEffect(() => {
    void loadRoster();
  }, [kind, id, permissions, loadRoster]);
}

export const useUnitRoster = (unitId: string) => useHolderRoster("unit", unitId);

/** Ce que le volet engage ou libère : un lot choisi, ou des engagements. */
type Geste = { kind: "assign"; picks: Pick[]; skipped: number } | { kind: "release"; targets: ReleaseTarget[] } | null;

const releaseOf = (e: CardEngagement, kind: "person" | "vehicle", label: string, detail: string): ReleaseTarget => ({
  id: e.engagementId,
  kind,
  label,
  detail,
  incidentLabel: e.incidentLabel,
  qty: 1,
});

/** L'incident d'une ligne engagée, sous sa pastille. */
function SurIncident({ engagement, wide = false }: { engagement: CardEngagement | null; wide?: boolean }) {
  if (!engagement) return null;
  return (
    <span dir="auto" className={`block truncate text-[11px] text-fg-2 [text-align:match-parent] ${wide ? "-mt-1" : "mt-1 max-w-[11rem]"}`} title={engagement.incidentLabel}>
      <bdi>{engagement.incidentLabel}</bdi>
    </span>
  );
}

/** La sélection d'un volet : des identifiants, vidée quand la liste change d'entité. */
function useSelection(scope: string) {
  const [sel, setSel] = useState<{ scope: string; ids: Set<string> }>({ scope, ids: new Set() });
  const ids = sel.scope === scope ? sel.ids : new Set<string>();
  const toggle = (id: string, on: boolean) =>
    setSel(() => {
      const next = new Set(ids);
      if (on) next.add(id);
      else next.delete(id);
      return { scope, ids: next };
    });
  const setAll = (all: readonly string[], on: boolean) =>
    setSel(() => {
      const next = new Set(ids);
      for (const id of all) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return { scope, ids: next };
    });
  const clear = () => setSel({ scope, ids: new Set() });
  return { ids, toggle, setAll, clear };
}

/** Les boutons de la barre de sélection : libérer ce qui est engagé. */
function ReleaseButton({ n, onClick }: { n: number; onClick: () => void }): ReactNode {
  const d = useModules().registres;
  if (n === 0) return null;
  return (
    <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={onClick}>
      <Icon path={UI_ICONS.check} size={14} />
      {n === 1 ? d.release.title : tpl(d.release.title_n, { n: String(n) })}
    </button>
  );
}

/** La ligne ouverte : `null` fermé, `{ id: null }` une inscription. */
type Ouvert = { id: string | null } | null;

/** Le bouton qui ouvre une fiche depuis le tableau : le nom, souligné au survol. */
function Ouvrir({ label, onClick, children, mono }: { label: string; onClick: () => void; children: string; mono?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`text-start font-semibold text-fg underline-offset-2 hover:underline focus-visible:underline ${mono ? "font-mono tabular-nums" : ""}`}
      onClick={onClick}
    >
      <bdi>{children}</bdi>
    </button>
  );
}

export function MembersPanel() {
  const m = useModules();
  const r = m.capacite.roster;
  const d = m.registres;
  const n = useNombre();
  const view = useArgos((s) => s.holderMembers);
  const status = useArgos((s) => s.membersStatus);
  const rights = useEngagementRights();
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<MemberStatus | "all">("all");
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  const [geste, setGeste] = useState<Geste>(null);
  const sel = useSelection(view ? `${view.holderKind}:${view.holderId}` : "");

  if (status === "denied") return <EmptyState carte label={r.denied_members} />;
  if (status === "error") return <EmptyState carte label={r.error} />;
  if (!view) return <Chargement />;

  const counts = countBy(view.members, MEMBER_STATUSES);
  const rows = filterMembers(view.members, q, filtre);
  const options: SegmentedOption<MemberStatus | "all">[] = [
    { value: "all", label: m.common.all, count: view.members.length },
    ...MEMBER_STATUSES.map((s) => ({ value: s, label: r.member_status[s], count: counts[s] })),
  ];
  const selected = ouvert?.id ? view.members.find((x) => x.id === ouvert.id) ?? null : null;
  const nomDe = (p: { grade: string; nom: string }) => [p.grade, p.nom].filter(Boolean).join(" ");
  const selectable = rights.canAssign || rights.canRelease;
  const chosen = view.members.filter((p) => sel.ids.has(p.id));
  const free = chosen.filter(isFree);
  const engagedChosen = rights.canRelease ? chosen.filter((p) => p.engagement) : [];
  const pickOf = (p: MemberView): Pick => ({ kind: "person", id: p.id, label: nomDe(p), detail: [p.fonction, p.spec].filter(Boolean).join(" · "), holderName: view.holderName });
  const allShown = rows.length > 0 && rows.every((p) => sel.ids.has(p.id));
  // Cinq colonnes : la fiche d'une entité tient la liste dans une colonne
  // d'environ 800 px. Le grade précède le nom, la catégorie suit la fonction.
  const headers = [r.col_matricule, r.col_nom, r.col_fonction, r.col_skills, r.col_status];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-2">{tpl(r.named, { n: n(view.members.length), declared: n(view.declared) })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={filtre} onChange={setFiltre} label={r.filter_members} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={r.search_members} className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
          <Compteur n={rows.length} total={view.members.length} />
          {view.canAdd && (
            <button type="button" className="btn-primaire text-sm max-sm:w-full" onClick={() => setOuvert({ id: null })}>
              <Icon path={UI_ICONS.plus} size={15} />
              {r.add_member}
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 && <EmptyState carte label={view.members.length === 0 ? r.empty_members : m.common.none} />}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table
            caption={`${r.members_caption} — ${view.holderName}`}
            headers={selectable ? [<SelectBox key="all" checked={allShown} onChange={(on) => sel.setAll(rows.map((p) => p.id), on)} label={d.select_all} />, ...headers] : headers}
          >
            {rows.map((p) => (
              <tr key={p.id} className={TR}>
                {selectable && (
                  <td className="w-10 px-4 py-2.5">
                    <SelectBox checked={sel.ids.has(p.id)} onChange={(on) => sel.toggle(p.id, on)} label={tpl(d.select_row, { label: nomDe(p) })} />
                  </td>
                )}
                <td className={TD_MONO}>{p.matricule}</td>
                <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                  {p.grade && <span className="block text-[11px] font-medium text-fg-3"><bdi>{p.grade}</bdi></span>}
                  <Ouvrir label={tpl(r.open_member, { nom: nomDe(p) })} onClick={() => setOuvert({ id: p.id })}>{p.nom}</Ouvrir>
                  {p.spec && <span dir="auto" className="block text-[11px] text-fg-2 [text-align:match-parent]"><bdi>{p.spec}</bdi></span>}
                </td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>
                  <bdi>{p.fonction || "—"}</bdi>
                  <span className="block text-[11px] text-fg-3">{r.category[p.category]}</span>
                </td>
                <td dir="auto" className={`${TD_MUTED} max-w-[16rem] [text-align:match-parent]`}>
                  {p.skills.length === 0 ? "—" : <span className="line-clamp-2"><bdi>{p.skills.join(" · ")}</bdi></span>}
                </td>
                <td className={TD}>
                  <MemberStatusPill status={p.status} />
                  <SurIncident engagement={p.engagement} />
                </td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((p) => (
            <li key={p.id} className="carte flex flex-col gap-2.5 p-3">
              <div className="flex items-start justify-between gap-2">
                {selectable && (
                  <span className="-ms-2 -mt-2 shrink-0">
                    <SelectBox checked={sel.ids.has(p.id)} onChange={(on) => sel.toggle(p.id, on)} label={tpl(d.select_row, { label: nomDe(p) })} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Ouvrir label={tpl(r.open_member, { nom: nomDe(p) })} onClick={() => setOuvert({ id: p.id })}>{p.nom}</Ouvrir>
                  <div className="mt-0.5 text-xs text-fg-2">{[p.grade, r.category[p.category]].filter(Boolean).join(" · ")}</div>
                </div>
                <span className="shrink-0">
                  <MemberStatusPill status={p.status} />
                </span>
              </div>
              {p.engagement && <SurIncident engagement={p.engagement} wide />}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={r.col_matricule} mono>{p.matricule}</Champ>
                <Champ label={r.col_fonction}>{p.fonction || "—"}</Champ>
                <Champ label={r.col_spec}>{p.spec || "—"}</Champ>
                {p.skills.length > 0 && <Champ label={r.col_skills}>{p.skills.join(" · ")}</Champ>}
              </dl>
            </li>
          ))}
        </ul>
      )}

      {selectable && (
        <SelectionBar
          count={chosen.length}
          onClear={sel.clear}
          onAssign={rights.canAssign && free.length > 0 ? () => setGeste({ kind: "assign", picks: free.map(pickOf), skipped: chosen.length - free.length }) : undefined}
          extra={
            <ReleaseButton
              n={engagedChosen.length}
              onClick={() => setGeste({ kind: "release", targets: engagedChosen.map((p) => releaseOf(p.engagement!, "person", nomDe(p), p.fonction)) })}
            />
          }
        />
      )}

      {ouvert && (ouvert.id === null || selected) && (
        <MemberModal key={ouvert.id ?? "nouveau"} view={view} member={selected} onClose={() => setOuvert(null)} />
      )}
      {geste?.kind === "assign" && <AssignModal picks={geste.picks} skipped={geste.skipped} onClose={() => setGeste(null)} onDone={sel.clear} />}
      {geste?.kind === "release" && <ReleaseModal targets={geste.targets} onClose={() => setGeste(null)} onDone={sel.clear} />}
    </div>
  );
}

export function VehiclesPanel() {
  const m = useModules();
  const r = m.capacite.roster;
  const d = m.registres;
  const view = useArgos((s) => s.holderVehicles);
  const status = useArgos((s) => s.vehiclesStatus);
  const rights = useEngagementRights();
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<VehicleStatus | "all">("all");
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  const [geste, setGeste] = useState<Geste>(null);
  const sel = useSelection(view ? `${view.holderKind}:${view.holderId}` : "");

  if (status === "denied") return <EmptyState carte label={r.denied_vehicles} />;
  if (status === "error") return <EmptyState carte label={r.error} />;
  if (!view) return <Chargement />;

  const counts = countBy(view.vehicles, VEHICLE_STATUSES);
  const rows = filterVehicles(view.vehicles, q, filtre);
  const options: SegmentedOption<VehicleStatus | "all">[] = [
    { value: "all", label: m.common.all, count: view.vehicles.length },
    ...VEHICLE_STATUSES.map((s) => ({ value: s, label: r.vehicle_status[s], count: counts[s] })),
  ];
  const selected = ouvert?.id ? view.vehicles.find((x) => x.id === ouvert.id) ?? null : null;
  const selectable = rights.canAssign || rights.canRelease;
  const chosen = view.vehicles.filter((v) => sel.ids.has(v.id));
  const free = chosen.filter(isFree);
  const engagedChosen = rights.canRelease ? chosen.filter((v) => v.engagement) : [];
  const pickOf = (v: VehicleView): Pick => ({ kind: "vehicle", id: v.id, label: v.plate, detail: [r.vehicle_kind[v.kind], v.model].filter(Boolean).join(" · "), holderName: view.holderName });
  const allShown = rows.length > 0 && rows.every((v) => sel.ids.has(v.id));
  const headers = [r.col_plate, r.col_kind, r.col_model, r.col_vstatus, r.col_note];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={filtre} onChange={setFiltre} label={r.filter_vehicles} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={r.search_vehicles} className="min-w-0 flex-1 sm:w-64 sm:flex-none" />
          <Compteur n={rows.length} total={view.vehicles.length} />
          {view.canAdd && (
            <button type="button" className="btn-primaire text-sm max-sm:w-full" onClick={() => setOuvert({ id: null })}>
              <Icon path={UI_ICONS.plus} size={15} />
              {r.add_vehicle}
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 && <EmptyState carte label={view.vehicles.length === 0 ? r.empty_vehicles : m.common.none} />}

      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table
            caption={`${r.vehicles_caption} — ${view.holderName}`}
            headers={selectable ? [<SelectBox key="all" checked={allShown} onChange={(on) => sel.setAll(rows.map((v) => v.id), on)} label={d.select_all} />, ...headers] : headers}
          >
            {rows.map((v) => (
              <tr key={v.id} className={TR}>
                {selectable && (
                  <td className="w-10 px-4 py-2.5">
                    <SelectBox checked={sel.ids.has(v.id)} onChange={(on) => sel.toggle(v.id, on)} label={tpl(d.select_row, { label: v.plate })} />
                  </td>
                )}
                <td className={TD}>
                  <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => setOuvert({ id: v.id })} mono>{v.plate}</Ouvrir>
                </td>
                <td className={TD_MUTED}>{r.vehicle_kind[v.kind]}</td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{v.model || "—"}</td>
                <td className={TD}>
                  <VehicleStatusPill status={v.status} />
                  <SurIncident engagement={v.engagement} />
                </td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{v.note || "—"}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((v) => (
            <li key={v.id} className="carte flex flex-col gap-2.5 p-3">
              <div className="flex items-start justify-between gap-2">
                {selectable && (
                  <span className="-ms-2 -mt-2 shrink-0">
                    <SelectBox checked={sel.ids.has(v.id)} onChange={(on) => sel.toggle(v.id, on)} label={tpl(d.select_row, { label: v.plate })} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => setOuvert({ id: v.id })} mono>{v.plate}</Ouvrir>
                  <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]">{v.model || r.vehicle_kind[v.kind]}</div>
                </div>
                <span className="shrink-0">
                  <VehicleStatusPill status={v.status} />
                </span>
              </div>
              {v.engagement && <SurIncident engagement={v.engagement} wide />}
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={r.col_kind}>{r.vehicle_kind[v.kind]}</Champ>
                <Champ label={r.col_note}>{v.note || "—"}</Champ>
              </dl>
            </li>
          ))}
        </ul>
      )}

      {selectable && (
        <SelectionBar
          count={chosen.length}
          onClear={sel.clear}
          onAssign={rights.canAssign && free.length > 0 ? () => setGeste({ kind: "assign", picks: free.map(pickOf), skipped: chosen.length - free.length }) : undefined}
          extra={
            <ReleaseButton
              n={engagedChosen.length}
              onClick={() => setGeste({ kind: "release", targets: engagedChosen.map((v) => releaseOf(v.engagement!, "vehicle", v.plate, v.model)) })}
            />
          }
        />
      )}

      {ouvert && (ouvert.id === null || selected) && (
        <VehicleModal key={ouvert.id ?? "nouveau"} view={view} vehicle={selected} onClose={() => setOuvert(null)} />
      )}
      {geste?.kind === "assign" && <AssignModal picks={geste.picks} skipped={geste.skipped} onClose={() => setGeste(null)} onDone={sel.clear} />}
      {geste?.kind === "release" && <ReleaseModal targets={geste.targets} onClose={() => setGeste(null)} onDone={sel.clear} />}
    </div>
  );
}
