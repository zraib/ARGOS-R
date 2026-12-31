"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_MONO } from "@/components/ui/Table";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import {
  ICS_KINDS,
  NO_FILTER,
  STATUS_ORDER,
  filled,
  filterForms,
  filtering,
  incidentsOf,
  summarise,
  type IcsFilter,
  type IcsForm,
  type IcsKind,
  type IcsStatus,
} from "@/lib/ics";
import { FormModal } from "./_parts/FormModal";
import { NewFormModal } from "./_parts/NewFormModal";
import { STATUS } from "./_parts/tones";

/**
 * Formulaires ICS — tenus par le serveur (`/ics`, ADR 0022). L'équipe opérations
 * ouvre les formulaires d'une opération, les rédige, les soumet et les
 * approuve ; les autres cellules et l'administration les lisent, en direct. Chacun ne voit
 * que les formulaires des opérations de sa portée.
 */
export default function IcsPage() {
  const m = useModules();
  const c = m.conduite.ics;
  const fmt = useFormat();
  const board = useArgos((s) => s.icsBoard);
  const status = useArgos((s) => s.icsStatus);
  const loadIcs = useArgos((s) => s.loadIcs);
  const permissions = useArgos((s) => s.permissions);
  const incidents = useArgos((s) => s.incidents);
  const [filtre, setFiltre] = useState<IcsFilter>(NO_FILTER);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<{ id: string; edit: boolean } | null>(null);

  // Relu à l'ouverture et quand les droits du rôle arrivent ou changent ; les
  // autres postes le font relire par le flux temps réel.
  useEffect(() => {
    void loadIcs();
  }, [loadIcs, permissions]);

  const all = useMemo(() => board?.forms ?? [], [board]);
  const sum = summarise(all);
  const title = (kind: IcsKind) => m.ics[`f${kind}`];
  const rows = useMemo(() => filterForms(all, filtre, (kind) => m.ics[`f${kind}`]), [all, filtre, m.ics]);
  const refs = useMemo(() => incidentsOf(all), [all]);
  // Plusieurs opérations portent des formulaires : chaque ligne dit alors la sienne.
  const multi = refs.length > 1;
  const titreDe = (id: string) => incidents.find((i) => i.id === id)?.titre;
  const set = (patch: Partial<IcsFilter>) => setFiltre((f) => ({ ...f, ...patch }));
  const etats: SegmentedOption<"all" | IcsStatus>[] = [
    { value: "all", label: m.conduite.all, count: sum.total },
    ...STATUS_ORDER.map((s) => ({ value: s as "all" | IcsStatus, label: m.ics[STATUS[s].key], count: sum[s] })),
  ];
  const tile = (n: number) => (board ? fmt.n(n) : "—");

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Chiffres clés */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.kpi_forms} value={tile(sum.total)} icon={NAV_ICONS.plans} tint="gray" />
        <StatTile label={c.kpi_review} value={tile(sum.review)} icon={UI_ICONS.eye} tint={sum.review > 0 ? "amber" : "gray"} />
        <StatTile label={c.kpi_draft} value={tile(sum.draft)} icon={UI_ICONS.edit} tint="gray" />
        <StatTile label={c.kpi_approved} value={tile(sum.approved)} icon={UI_ICONS.check} tint="green" />
      </div>

      {/* 2. Barre d'outils : l'état à gauche ; la nature, l'opération, la
          recherche et l'ouverture d'un formulaire à droite. `text-base` sous
          `md` : en dessous de 16 px, iOS zoome à la mise au point du champ. */}
      {board && (all.length > 0 || board.canCreate) && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {all.length > 0 && <Segmented label={c.filter} options={etats} value={filtre.status} onChange={(s) => set({ status: s })} />}
            {board.canCreate && (
              <button className="btn-primaire ms-auto shrink-0 text-sm max-lg:min-h-[44px]" onClick={() => setCreating(true)}>
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {c.new_form}
              </button>
            )}
          </div>
          {all.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="input-champ min-h-[40px] w-full py-2 text-base max-lg:min-h-[44px] sm:w-auto md:text-sm"
                aria-label={c.filter_kind}
                value={filtre.kind}
                onChange={(e) => set({ kind: e.target.value as IcsFilter["kind"] })}
              >
                <option value="all">{c.all_kinds}</option>
                {ICS_KINDS.map((k) => (
                  <option key={k} value={k}>{`${tpl(c.code, { kind: k })} · ${title(k)}`}</option>
                ))}
              </select>
              {multi && (
                <select
                  className="input-champ min-h-[40px] w-full py-2 text-base max-lg:min-h-[44px] sm:w-auto md:text-sm"
                  aria-label={c.filter_incident}
                  value={filtre.incident}
                  onChange={(e) => set({ incident: e.target.value })}
                >
                  <option value="all">{c.all_incidents}</option>
                  {refs.map((id) => (
                    <option key={id} value={id}>{titreDe(id) ? `${id} · ${titreDe(id)}` : id}</option>
                  ))}
                </select>
              )}
              <div className="ms-auto flex w-full items-center gap-3 sm:w-auto">
                {/* Pas de chasse fixe : « sur » s'écrit en lettres arabes dans cette langue. */}
                <span className="shrink-0 text-xs tabular-nums text-fg-3 max-sm:order-2" aria-live="polite">
                  {tpl(c.count, { n: fmt.n(rows.length), total: fmt.n(all.length) })}
                </span>
                <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                  <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
                  <input
                    type="search"
                    className="input-champ min-h-[40px] py-2 ps-9 text-base max-lg:min-h-[44px] md:text-sm"
                    placeholder={c.search_ph}
                    aria-label={c.search_label}
                    value={filtre.query}
                    onChange={(e) => set({ query: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Contenu */}
      {!board && (status === "idle" || status === "loading") && <EmptyState carte label={c.loading} />}
      {!board && status === "denied" && <EmptyState carte label={c.err_denied} />}
      {!board && status === "error" && (
        <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
          <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
          <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{c.load_error}</p>
          <button className="btn-secondaire text-sm" onClick={() => void loadIcs()}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {m.conduite.retry}
          </button>
        </div>
      )}

      {board && all.length === 0 && <EmptyState carte label={board.canCreate ? tpl(c.empty_create, { action: c.new_form }) : c.empty} />}

      {board && all.length > 0 && rows.length === 0 && (
        <EmptyState carte label={c.none_match}>
          {filtering(filtre) && (
            <div className="mt-3">
              <button type="button" className="btn-discret min-h-[36px] text-[13px] max-lg:min-h-[44px]" onClick={() => setFiltre(NO_FILTER)}>
                {c.reset}
              </button>
            </div>
          )}
        </EmptyState>
      )}

      {/* Tableau : à partir de `md`, la densité redevient lisible. */}
      <div className={rows.length > 0 ? "hidden md:block" : "hidden"}>
        <Table
          caption={c.kpi_forms}
          headers={[c.col_ref, c.col_form, ...(multi ? [m.ics.col_incident] : []), c.col_period, c.col_filled, m.common.status, c.col_updated]}
        >
          {rows.map((f) => (
            <tr key={f.id} className={TR}>
              <td className={`${TD_MONO} whitespace-nowrap`}>{f.id}</td>
              <td className={TD}>
                <button type="button" className="group flex items-baseline gap-2 text-start" onClick={() => setOpen({ id: f.id, edit: false })}>
                  <span className="shrink-0 font-mono text-xs text-fg-3">{tpl(c.code, { kind: f.kind })}</span>
                  <span className="font-semibold text-fg group-hover:underline">{title(f.kind)}</span>
                </button>
              </td>
              {multi && (
                <td className={TD_MONO}>
                  <Link href={incidentHref(f.incidentId)} className="text-accent hover:underline" aria-label={tpl(c.open_incident, { id: f.incidentId })}>
                    {f.incidentId}
                  </Link>
                </td>
              )}
              <td className={TD_MUTED}><bdi>{f.period || "—"}</bdi></td>
              <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}><Remplies form={f} /></td>
              <td className={TD}><Pill tone={STATUS[f.status].tone} label={m.ics[STATUS[f.status].key]} /></td>
              <td className={TD_MUTED}><Dernier form={f} /></td>
            </tr>
          ))}
        </Table>
      </div>

      {/* Sous `md` : une carte par formulaire, qui ouvre sa fiche. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((f) => (
          <li key={f.id}>
            <button type="button" className="carte flex w-full flex-col gap-3 p-3.5 text-start" onClick={() => setOpen({ id: f.id, edit: false })}>
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block font-mono text-xs tabular-nums text-fg-3">{`${f.id} · ${tpl(c.code, { kind: f.kind })}`}</span>
                  <span className="mt-0.5 block break-words text-sm font-semibold leading-snug text-fg">{title(f.kind)}</span>
                </span>
                <span className="shrink-0"><Pill tone={STATUS[f.status].tone} label={m.ics[STATUS[f.status].key]} /></span>
              </span>
              <span className="grid w-full grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3">
                {multi && <Champ label={m.ics.col_incident} value={f.incidentId} mono />}
                <Champ label={c.col_period} value={f.period || "—"} />
                <Champ label={c.col_filled} value={tpl(c.filled, { done: fmt.n(filled(f).done), total: fmt.n(filled(f).total) })} />
                <Champ label={c.col_updated} value={fmt.dayTime(f.updatedAt)} />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <NewFormModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => setOpen({ id, edit: true })} />
      {open && <FormModal key={open.id} id={open.id} startEditing={open.edit} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Rubriques remplies sur le total. */
function Remplies({ form }: { form: IcsForm }) {
  const c = useModules().conduite.ics;
  const fmt = useFormat();
  const { done, total } = filled(form);
  return <span className={done === total ? "text-fg-2" : ""}>{tpl(c.filled, { done: fmt.n(done), total: fmt.n(total) })}</span>;
}

/** Le dernier geste : la date, et qui l'a fait. */
function Dernier({ form }: { form: IcsForm }) {
  const fmt = useFormat();
  const e = form.history.length > 0 ? form.history[form.history.length - 1] : null;
  return (
    <span className="flex flex-col">
      <span className="whitespace-nowrap tabular-nums">{fmt.dayTime(form.updatedAt)}</span>
      {e && <span dir="auto" className="text-xs text-fg-3"><bdi>{e.byName || e.by}</bdi></span>}
    </span>
  );
}

/** Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du tableau). */
function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <span className="block min-w-0">
      <span className="surtitre block">{label}</span>
      <span className={`mt-0.5 block break-words text-[13px] text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></span>
    </span>
  );
}
