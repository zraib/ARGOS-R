"use client";

import { useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { StatTile } from "@/components/ui/StatTile";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { KPI_ICONS } from "@/lib/icons";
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

type Source = { kind: "users"; users: ManagedUser[] } | { kind: "directory"; entries: DirectoryEntry[] } | { kind: "none" };
type Filter = "all" | "deployed" | "not_deployed";

/**
 * Personnel — les comptes réels de la station et leur déploiement courant.
 * La liste complète (`/iam/users`) n'est servie qu'à l'administration ; les
 * autres rôles voient l'annuaire des comptes joignables (`/comms/directory`).
 * Un rôle qui ne peut lire ni l'un ni l'autre voit l'état vide, pas une erreur.
 */
export default function PersonnelPage() {
  const m = useModules();
  const t = useDict();
  const responsables = useArgos((s) => s.responsables);
  const rtOnline = useArgos((s) => s.rtOnline);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const [source, setSource] = useState<Source | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let vivant = true;
    void (async () => {
      // L'API décide : un refus de `/iam/users` fait passer à l'annuaire.
      const users = await api.listUsers().catch(() => null);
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

  const roleLabel = (r: string) => m.roles[r as Role] ?? r;
  const incidentLabel = (id: string) => {
    const inc = incidents.find((i) => i.id === id);
    return inc ? `${id} — ${inc.titre}` : id;
  };
  const entityName = (h: HeldEntity) => {
    const list = h.kind === "unit" ? units : h.kind === "hospital" ? hospitals : h.kind === "shelter" ? shelters : h.kind === "morgue" ? morgues : units;
    return list.find((x) => x.id === h.entityId)?.nom ?? h.entityId;
  };
  const affectation = (p: PersonnelRow) => [...p.holds.map(entityName), ...(p.region ? [p.region] : [])].join(" · ") || "—";
  const status = (p: PersonnelRow) =>
    p.active === false ? <Pill tone="gray" label={m.personnel.inactive} />
    : p.deployedOn ? <Pill tone="amber" label={m.personnel.av_deployed} />
    : <Pill tone="green" label={m.personnel.not_deployed} />;

  // `cible-tactile` : 44 px au doigt sous `lg`, densité d'origine au-dessus.
  const chip = (v: Filter) =>
    `cible-tactile shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
      filter === v ? "bg-or-500 text-rdia-600" : "bg-gray-100 text-gray-500 hover:text-or-500 dark:bg-rdia-600 dark:text-rdia-300"
    }`;

  return (
    <section className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile label={m.personnel.kpi_total} value={source ? total : "—"} icon={KPI_ICONS.personnel} tint="or" />
        <StatTile label={m.personnel.kpi_deployed} value={source ? deployed : "—"} icon={KPI_ICONS.personnel} tint="amber" />
        <StatTile label={m.personnel.kpi_online} value={source ? online : "—"} icon={KPI_ICONS.personnel} tint="green" />
      </div>

      {source?.kind === "directory" && <p className="text-[11px] text-gray-400 dark:text-rdia-400">{m.personnel.source_directory}</p>}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {/* Les filtres ne tiennent pas de front sur un téléphone : bandeau
            défilable plutôt qu'un empilement qui repousse le tableau. */}
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <button className={chip("all")} onClick={() => setFilter("all")}>{m.common.all}</button>
          <button className={chip("deployed")} onClick={() => setFilter("deployed")}>{m.personnel.av_deployed}</button>
          <button className={chip("not_deployed")} onClick={() => setFilter("not_deployed")}>{m.personnel.not_deployed}</button>
        </div>
        <div className="flex min-w-0 items-center gap-2 sm:ms-auto">
          {/* 16 px sur mobile : sous cette taille, iOS zoome à la mise au point. */}
          <input
            className="input-champ min-h-[44px] w-full min-w-0 text-base sm:max-w-xs md:min-h-0 md:text-sm"
            placeholder={m.personnel.search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <span className="shrink-0 font-mono text-xs text-gray-400 dark:text-rdia-400">{rows.length} / {total}</span>
        </div>
      </div>

      {source === null && <EmptyState label={m.resp.loading} />}
      {source !== null && rows.length === 0 && <EmptyState label={m.personnel.empty} />}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      {rows.length > 0 && (
        <div className="hidden md:block">
          <Table headers={[m.personnel.col_matricule, t.h_grade, t.h_name, m.personnel.col_roles, m.personnel.col_deployment, t.h_assign, m.common.status]}>
            {rows.map((p) => (
              <tr key={p.matricule} className={TR}>
                <td className={TD_MONO}>{p.matricule}</td>
                <td className={TD_MUTED}>{p.grade}</td>
                <td className={TD_STRONG}>
                  <span className="inline-flex items-center gap-2">
                    {p.online && <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" title={m.personnel.kpi_online} />}
                    {p.nom}
                  </span>
                </td>
                <td className={TD_MUTED}>{p.roles.map(roleLabel).join(" · ") || "—"}</td>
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
        <div className="flex flex-col gap-2 md:hidden">
          {rows.map((p) => (
            <div key={p.matricule} className="carte flex flex-col gap-2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="break-words text-sm font-semibold text-gray-800 dark:text-rdia-50">{p.nom}</div>
                  <div className="text-[11px] text-gray-400 dark:text-rdia-400">{p.grade}</div>
                </div>
                <span className="shrink-0">{status(p)}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                <Champ label={m.personnel.col_matricule} value={p.matricule} mono />
                <Champ label={m.personnel.col_roles} value={p.roles.map(roleLabel).join(" · ") || "—"} />
                <Champ label={m.personnel.col_deployment} value={p.deployedOn ? incidentLabel(p.deployedOn) : "—"} />
                <Champ label={t.h_assign} value={affectation(p)} />
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-wider text-gray-400 dark:text-rdia-400">{label}</dt>
      <dd className={`break-words text-gray-700 dark:text-rdia-100 ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}
