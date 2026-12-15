"use client";

// ============================================================================
// IRIS — volets « Personnel » et « Véhicules » d'une unité (ADR 0026)
//
// La liste nominative et le parc de véhicules viennent du serveur
// (`/units/:id/members`, `/units/:id/vehicles`). Chaque volet se filtre par
// disponibilité ou par état, se cherche, et ouvre la fiche d'une ligne ; le
// bouton d'ajout n'apparaît que si le serveur dit que le compte peut ajouter.
// ============================================================================

import { useEffect, useState } from "react";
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
  type MemberStatus,
  type VehicleStatus,
} from "@/lib/roster";
import { MemberStatusPill, VehicleStatusPill } from "@/components/roster/RosterParts";
import { MemberModal } from "@/components/roster/MemberModal";
import { VehicleModal } from "@/components/roster/VehicleModal";

/**
 * Tient la liste nominative et le parc de véhicules de `unitId` ouverts tant
 * que l'écran est affiché, et les relit dès que les droits sont connus. La
 * fiche d'une unité et le parc du responsable d'équipement s'en servent.
 */
export function useUnitRoster(unitId: string): void {
  const permissions = useArgos((s) => s.permissions);
  const openRoster = useArgos((s) => s.openRoster);
  const loadRoster = useArgos((s) => s.loadRoster);
  useEffect(() => {
    openRoster(unitId);
  }, [unitId, openRoster]);
  useEffect(() => () => openRoster(null), [openRoster]);
  useEffect(() => {
    void loadRoster();
  }, [unitId, permissions, loadRoster]);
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
  const n = useNombre();
  const view = useArgos((s) => s.unitMembers);
  const status = useArgos((s) => s.membersStatus);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<MemberStatus | "all">("all");
  const [ouvert, setOuvert] = useState<Ouvert>(null);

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
          <Table caption={r.members_caption} headers={[r.col_matricule, r.col_grade, r.col_nom, r.col_fonction, r.col_spec, r.col_status]}>
            {rows.map((p) => (
              <tr key={p.id} className={TR}>
                <td className={TD_MONO}>{p.matricule}</td>
                <td className={TD_MUTED}>{p.grade || "—"}</td>
                <td dir="auto" className={`${TD} [text-align:match-parent]`}>
                  <Ouvrir label={tpl(r.open_member, { nom: nomDe(p) })} onClick={() => setOuvert({ id: p.id })}>{p.nom}</Ouvrir>
                </td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{p.fonction || "—"}</td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{p.spec || "—"}</td>
                <td className={TD}><MemberStatusPill status={p.status} /></td>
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
                <div className="min-w-0">
                  <Ouvrir label={tpl(r.open_member, { nom: nomDe(p) })} onClick={() => setOuvert({ id: p.id })}>{p.nom}</Ouvrir>
                  <div className="mt-0.5 text-xs text-fg-2">{p.grade}</div>
                </div>
                <span className="shrink-0"><MemberStatusPill status={p.status} /></span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={r.col_matricule} mono>{p.matricule}</Champ>
                <Champ label={r.col_fonction}>{p.fonction || "—"}</Champ>
                <Champ label={r.col_spec}>{p.spec || "—"}</Champ>
              </dl>
            </li>
          ))}
        </ul>
      )}

      {ouvert && (ouvert.id === null || selected) && (
        <MemberModal key={ouvert.id ?? "nouveau"} view={view} member={selected} onClose={() => setOuvert(null)} />
      )}
    </div>
  );
}

export function VehiclesPanel() {
  const m = useModules();
  const r = m.capacite.roster;
  const view = useArgos((s) => s.unitVehicles);
  const status = useArgos((s) => s.vehiclesStatus);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<VehicleStatus | "all">("all");
  const [ouvert, setOuvert] = useState<Ouvert>(null);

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
          <Table caption={r.vehicles_caption} headers={[r.col_plate, r.col_kind, r.col_model, r.col_vstatus, r.col_note]}>
            {rows.map((v) => (
              <tr key={v.id} className={TR}>
                <td className={TD}>
                  <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => setOuvert({ id: v.id })} mono>{v.plate}</Ouvrir>
                </td>
                <td className={TD_MUTED}>{r.vehicle_kind[v.kind]}</td>
                <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{v.model || "—"}</td>
                <td className={TD}><VehicleStatusPill status={v.status} /></td>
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
                <div className="min-w-0">
                  <Ouvrir label={tpl(r.open_vehicle, { plate: v.plate })} onClick={() => setOuvert({ id: v.id })} mono>{v.plate}</Ouvrir>
                  <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]">{v.model || r.vehicle_kind[v.kind]}</div>
                </div>
                <span className="shrink-0"><VehicleStatusPill status={v.status} /></span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={r.col_kind}>{r.vehicle_kind[v.kind]}</Champ>
                <Champ label={r.col_note}>{v.note || "—"}</Champ>
              </dl>
            </li>
          ))}
        </ul>
      )}

      {ouvert && (ouvert.id === null || selected) && (
        <VehicleModal key={ouvert.id ?? "nouveau"} view={view} vehicle={selected} onClose={() => setOuvert(null)} />
      )}
    </div>
  );
}
