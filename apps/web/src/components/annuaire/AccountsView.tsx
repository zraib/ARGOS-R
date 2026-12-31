"use client";

// ============================================================================
// IRIS — écran Personnel, volet « Comptes de la plateforme »
//
// Les comptes qui se connectent à IRIS (le « staff » de la station : cellules,
// commandement, responsables d'entité) et leur déploiement sur un incident.
// C'est l'ancien écran Personnel, gardé tel quel dans son propre volet : les
// personnes inscrites dans les entités (sans compte) sont dans « Recherche ».
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { StatTile } from "@/components/ui/StatTile";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { KPI_ICONS, UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import {
  filterPersonnel,
  personnelFromDirectory,
  personnelFromUsers,
  type HeldEntity,
  type ManagedUser,
  type PersonnelRow,
} from "@/lib/personnel";
import type { DirectoryEntry } from "@/lib/types";
import { Champ, Chargement, Compteur, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";

type Source = { kind: "users"; users: ManagedUser[] } | { kind: "directory"; entries: DirectoryEntry[] } | { kind: "none" };
type Filter = "all" | "deployed" | "not_deployed";

/**
 * Comptes de la plateforme — les comptes réels de la station et leur
 * déploiement courant. La liste complète (`/iam/users`) n'est servie qu'à
 * l'administration ; les autres rôles voient l'annuaire des comptes joignables
 * (`/comms/directory`). Un rôle qui ne peut lire ni l'un ni l'autre voit
 * l'état vide, pas une erreur.
 */
export function AccountsView() {
  const m = useModules();
  const t = useDict();
  const c = m.capacite;
  const n = useNombre();
  const responsables = useArgos((s) => s.responsables);
  const rtOnline = useArgos((s) => s.rtOnline);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const [source, setSource] = useState<Source | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let vivant = true;
    void (async () => {
      // Le registre des comptes pour qui peut le lire, l'annuaire pour les autres.
      const users = mayRead(await loadMyPermissions(), "users:view") ? await api.listUsers().catch(() => null) : null;
      if (!vivant) return;
      if (users?.data && Array.isArray(users.data)) {
        setSource({ kind: "users", users: users.data });
        return;
      }
      const dir = await api.getCommsDirectory().catch(() => null);
      if (!vivant) return;
      setSource(dir?.data && Array.isArray(dir.data) ? { kind: "directory", entries: dir.data } : { kind: "none" });
    })();
    return () => {
      vivant = false;
    };
  }, []);

  const all: PersonnelRow[] = useMemo(() => {
    if (!source || source.kind === "none") return [];
    if (source.kind === "users") return personnelFromUsers(source.users, responsables);
    return personnelFromDirectory(source.entries, responsables, new Set(rtOnline.map((u) => u.matricule)));
  }, [source, responsables, rtOnline]);
  const rows = useMemo(() => filterPersonnel(all, q, filter), [all, q, filter]);

  const total = all.length;
  const deployed = all.filter((p) => p.deployedOn).length;
  const online = all.filter((p) => p.online).length;
  // Disponible : ni déployé, ni compte inactif — celui qu'on peut encore affecter.
  const available = all.filter((p) => !p.deployedOn && p.active !== false).length;
  const chiffre = (v: number) => (source ? n(v) : "—");

  const roleLabel = (r: string) => m.roles[r as Role] ?? r;
  const incidentLabel = (id: string) => {
    const inc = incidents.find((i) => i.id === id);
    return inc ? `${id} — ${inc.titre}` : id;
  };
  const entityName = (h: HeldEntity) => {
    const list = h.kind === "unit" ? units : h.kind === "field_hospital" ? fieldHosps : h.kind === "hospital" ? hospitals : h.kind === "shelter" ? shelters : h.kind === "morgue" ? morgues : units;
    return list.find((x) => x.id === h.entityId)?.nom ?? h.entityId;
  };
  const affectation = (p: PersonnelRow) => [...p.holds.map(entityName), ...(p.region ? [p.region] : [])].join(" · ") || "—";
  // Déployé : bleu, comme une unité déployée — une information, pas une alerte.
  const status = (p: PersonnelRow) =>
    p.active === false ? <Pill tone="gray" label={m.personnel.inactive} />
    : p.deployedOn ? <Pill tone="blue" label={m.personnel.av_deployed} />
    : <Pill tone="green" label={m.personnel.not_deployed} />;
  /** Point de présence : toujours doublé de son libellé pour qui ne le voit pas. */
  const presence = (p: PersonnelRow) =>
    p.online ? (
      <span className="inline-flex shrink-0 items-center" title={m.personnel.kpi_online}>
        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
        <span className="sr-only">{m.personnel.kpi_online}</span>
      </span>
    ) : null;

  const options: SegmentedOption<Filter>[] = [
    { value: "all", label: m.common.all, count: source ? total : undefined },
    { value: "deployed", label: m.personnel.av_deployed, count: source ? deployed : undefined },
    { value: "not_deployed", label: m.personnel.not_deployed, count: source ? total - deployed : undefined },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.personnel.kpi_total} value={chiffre(total)} icon={KPI_ICONS.personnel} tint="gray" />
        <StatTile label={m.personnel.kpi_available} value={chiffre(available)} icon={UI_ICONS.check} tint="green" />
        <StatTile label={m.personnel.kpi_deployed} value={chiffre(deployed)} icon={UI_ICONS.send} tint="blue" />
        <StatTile label={m.personnel.kpi_online} value={chiffre(online)} icon={UI_ICONS.activity} tint="green" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={filter} onChange={setFilter} label={c.personnel.filter} />
        <div className="flex min-w-0 items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={m.personnel.search} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          <Compteur n={rows.length} total={total} />
        </div>
      </div>

      {source?.kind === "directory" && (
        <p className="flex items-start gap-2 text-xs leading-snug text-fg-3">
          <Icon path={UI_ICONS.info} size={14} className="mt-px shrink-0" />
          {m.personnel.source_directory}
        </p>
      )}

      {source === null && <Chargement />}
      {source !== null && rows.length === 0 && <EmptyState carte label={total === 0 ? m.personnel.empty : m.common.none} />}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table caption={c.personnel.caption} headers={[m.personnel.col_matricule, t.h_grade, t.h_name, m.personnel.col_roles, m.personnel.col_deployment, t.h_assign, m.common.status]}>
            {rows.map((p) => (
              <tr key={p.matricule} className={TR}>
                <td className={TD_MONO}>{p.matricule}</td>
                <td className={TD_MUTED}>{p.grade}</td>
                <td className={TD_STRONG}>
                  <span className="inline-flex items-center gap-2">
                    {presence(p)}
                    {p.nom}
                  </span>
                </td>
                <td className={TD_MUTED}>{p.roles.map(roleLabel).join(", ") || "—"}</td>
                <td className={TD_MUTED}>{p.deployedOn ? incidentLabel(p.deployedOn) : "—"}</td>
                <td className={TD_MUTED}>{affectation(p)}</td>
                <td className={TD}>{status(p)}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Sous `md` : une carte par compte — mêmes colonnes, rien de perdu. */}
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2 md:hidden">
          {rows.map((p) => (
            <li key={p.matricule} className="carte flex flex-col gap-2.5 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-fg">
                    {presence(p)}
                    <span className="min-w-0 break-words">{p.nom}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-fg-2">{p.grade}</div>
                </div>
                <span className="shrink-0">{status(p)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                <Champ label={m.personnel.col_matricule} mono>
                  {p.matricule}
                </Champ>
                <Champ label={m.personnel.col_roles}>{p.roles.map(roleLabel).join(", ") || "—"}</Champ>
                <Champ label={m.personnel.col_deployment}>{p.deployedOn ? incidentLabel(p.deployedOn) : "—"}</Champ>
                <Champ label={t.h_assign}>{affectation(p)}</Champ>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
