"use client";

import { Fragment, Suspense, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TD, TD_MONO, TD_MUTED, TR } from "@/components/ui/Table";
import { KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { SEVERITIES, sevBadge, stBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { useCan } from "@/lib/usePermissions";
import { compareIncidentDate, formatIncidentWhen, isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident, IncidentStatus, SubIncident } from "@/lib/types";
import { predictIncidentEvolution, type IncidentEvolution } from "@/lib/ai/risk/incidentEvolution";
import { useUnitsInPlace } from "@/lib/useUnitsInPlace";
import { IncidentEvolutionCard } from "@/components/incidents/IncidentEvolutionCard";
import { VictimsModal } from "@/components/incidents/victims/VictimsModal";
import { DeleteIncidentModal } from "@/components/incidents/DeleteIncidentModal";
import { fold } from "@/components/incidents/incidentView";
import { apiOutcome, failureMessage } from "@/components/incidents/apiResult";
import { MICRO, SEV_ORDER, STATUSES, FilterSpec } from "@/app/operations/incidents/_parts/shared";
import { ColumnFilter } from "@/app/operations/incidents/_parts/ColumnFilter";
import { DetailsModal } from "@/app/operations/incidents/_parts/DetailsModal";
import { SubIncidentTree } from "@/app/operations/incidents/_parts/SubIncidentTree";
import { SubIncidentWindow } from "@/app/operations/incidents/_parts/SubIncidentWindow";
import { DecisionsStrip } from "@/components/command/DecisionsStrip";
import { SignalButton } from "@/components/command/SignalButton";
import { SignalsRegister } from "@/components/command/SignalsRegister";
import { useView } from "@/components/dashboards/useView";
import { awaitingFar } from "@/lib/command";
import { toDecide } from "@/lib/signals";
import { Pill } from "@/components/ui/Pill";
import { HREF, incidentHref } from "@/lib/nav";
import { EventTime } from "@/components/ui/EventTime";
import { useOpens } from "@/lib/useNavContext";

const TABS = ["active", "signalements", "archived"] as const;
type Tab = (typeof TABS)[number];
type SortKey = "time" | "sev" | "type";

export default function IncidentsPage() {
  return (
    <Suspense fallback={null}>
      <IncidentsRegister />
    </Suspense>
  );
}

function IncidentsRegister() {
  const t = useDict();
  const m = useModules();
  const rg = m.operations.register;
  const f = useFormat();
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const units = useUnitsInPlace();
  const hospitals = useArgos((s) => s.hospitals);
  const quakes = useArgos((s) => s.quakes);
  const dashStats = useArgos((s) => s.dashStats);
  const domainLoaded = useArgos((s) => s.domainLoaded);
  const lang = useArgos((s) => s.lang);
  const sessionUser = useArgos((s) => s.sessionUser);
  const openWizard = useArgos((s) => s.openWizard);
  const openWizardEdit = useArgos((s) => s.openWizardEdit);
  const select = useArgos((s) => s.select);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [asked, setTab] = useView<Tab>(TABS, "active");
  const readsSignals = useCan("signals:view");
  const tab: Tab = asked === "signalements" && !readsSignals ? "active" : asked;
  const board = useArgos((s) => s.signalsBoard);
  const aTrancher = toDecide(board, sessionUser?.matricule ?? "").length;
  const [q, setQ] = useState("");
  const [fType, setFType] = useState<string[]>([]);
  const [fSev, setFSev] = useState<string[]>([]);
  const [fRegion, setFRegion] = useState<string[]>([]);
  const [fStatus, setFStatus] = useState<string[]>([]);
  const [openFilter, setOpenFilter] = useState<FilterSpec["key"] | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("time");
  const [viewInc, setViewInc] = useState<Incident | null>(null);
  /** Le bilan des victimes à affiner (décédés, blessés, disparus) — une modale à part, par-dessus la liste. */
  const [victimsFor, setVictimsFor] = useState<Incident | null>(null);
  // Lignes dépliées : arborescence des sous-incidents sous l'incident parent.
  const [expanded, setExpanded] = useState<string[]>([]);
  // Ajout d'un sous-incident : modale SÉPARÉE (pas imbriquée dans la modale de détails).
  /** La fenêtre d'un sous-incident : à ajouter, ou à corriger (`sub`). */
  const [subFor, setSubFor] = useState<{ incident: Incident; sub?: SubIncident; remove?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // Suppression définitive : la modale porte le code de confirmation (N-5).
  const [deletePrompt, setDeletePrompt] = useState<Incident | null>(null);

  // Le premier onglet tient tout ce qui n'est pas archivé, incidents clos
  // compris : son libellé le dit, et la tuile « Incidents actifs » ne compte,
  // elle, que les incidents non clos.
  const activeList = useMemo(() => incidents.filter((i) => !i.archived), [incidents]);
  const archivedList = useMemo(() => incidents.filter((i) => i.archived), [incidents]);
  const base = tab === "archived" ? archivedList : activeList;
  const regions = useMemo(() => [...new Set(base.map((i) => i.region))].sort(), [base]);
  // Types RÉELLEMENT présents dans la liste (pas tout le catalogue).
  const presentTypes = useMemo(() => [...new Set(base.map((i) => i.type))], [base]);
  const toggleIn = (set: (fn: (a: string[]) => string[]) => void) => (v: string) =>
    set((a) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]));

  const rows = useMemo(() => {
    const needle = fold(q.trim());
    const r = base
      .filter((i) => !needle || fold(`${i.titre} ${i.region} ${i.id}`).includes(needle))
      .filter((i) => !fType.length || fType.includes(i.type))
      .filter((i) => !fSev.length || fSev.includes(i.sev))
      .filter((i) => !fRegion.length || fRegion.includes(i.region))
      .filter((i) => !fStatus.length || fStatus.includes(i.st));
    return [...r].sort((a, b) => {
      if (sortBy === "sev") return SEV_ORDER[a.sev] - SEV_ORDER[b.sev];
      if (sortBy === "type") return typeLabel(a.type, incidentTypes, lang).localeCompare(typeLabel(b.type, incidentTypes, lang));
      return compareIncidentDate(a, b);
    });
  }, [base, q, fType, fSev, fRegion, fStatus, sortBy, incidentTypes, lang]);

  // Évolutions IA (version compacte, sans météo — affichée dans le tableau principal).
  // Calculée une fois à chaque rendu, O(1) par incident.
  const compactEvos = useMemo<Record<string, IncidentEvolution>>(() => {
    const out: Record<string, IncidentEvolution> = {};
    for (const inc of incidents) {
      try {
        out[inc.id] = predictIncidentEvolution({
          incident: inc,
          allIncidents: incidents,
          hospitals,
          units,
          dashStats,
          quakes,
          weather: null,
        });
      } catch {
        /* noop */
      }
    }
    return out;
  }, [incidents, hospitals, units, dashStats, quakes]);

  const toMap = (id: string) => { select("inc", id); router.push(HREF.map); };
  // Archivage et désarchivage : le message dit le geste accompli ; un refus du
  // serveur est dit lui aussi, et la liste n'est relue qu'après un succès.
  const setArchived = async (id: string, archived: boolean) => {
    setBusy(true);
    try {
      const outcome = await apiOutcome(api.updateIncident(id, { archived }));
      if (outcome !== "ok") {
        showToast(failureMessage(m.operations.failure, outcome, archived ? t.act_archive : t.act_unarchive));
        return;
      }
      await loadDomain();
      showToast(archived ? rg.archived : rg.unarchived);
    } finally {
      setBusy(false);
    }
  };

  /** À traiter ou en cours : l'avancement se dit d'un clic. Clore et rouvrir ont leur fenêtre, sur la fiche. */
  const setStatus = async (id: string, st: IncidentStatus) => {
    setBusy(true);
    try {
      const outcome = await apiOutcome(api.updateIncident(id, { st }));
      if (outcome !== "ok") showToast(failureMessage(m.operations.failure, outcome, rg.status_action));
      await loadDomain();
    } finally {
      setBusy(false);
    }
  };

  /**
   * Suppression définitive. Rend le message d'erreur à afficher DANS la modale,
   * ou `null` en cas de succès : un refus doit rester sous les yeux, là où le
   * geste a été tenté — un bandeau fugace le ferait manquer.
   */
  const supprimerIncident = async (id: string): Promise<string | null> => {
    const { error, response } = await api.deleteIncident(id);
    // 403 nommé à part : « réservé au Super Administrateur » est actionnable,
    // « échec » ne l'est pas. Tout le reste retombe sur le message générique.
    if (error) return response.status === 403 ? t.del_denied : t.del_failed;
    setDeletePrompt(null);
    await loadDomain();
    showToast(t.del_done);
    return null;
  };

  const toggleFilter = (k: FilterSpec["key"]) => () => setOpenFilter((cur) => (cur === k ? null : k));
  const toggleExpand = (id: string) => setExpanded((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  // Boutons d'icône : 44 px au doigt sous lg, densité d'origine au-dessus.
  const iconBtn = "cible-tactile inline-flex items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40";
  const typeOptions = presentTypes.map((id) => ({ value: id, label: typeLabel(id, incidentTypes, lang) }));
  const sevOptions = SEVERITIES.map((s) => ({ value: s, label: sevBadge(s, t).label }));
  const regionOptions = regions.map((r) => ({ value: r, label: r }));
  const statusOptions = STATUSES.map((s) => ({ value: s, label: stBadge(s, t).label }));
  const sortOptions: [SortKey, string][] = [["time", t.sort_time], ["sev", t.sort_sev], ["type", t.flt_type]];
  // Trois gestes, trois droits, miroirs de la matrice serveur : déclarer
  // (`incidents:create`), modifier la fiche ou le statut (`incidents:update`),
  // archiver ou désarchiver (`incidents:archive`).
  const canDeclare = useCan("incidents:create");
  const canEdit = useCan("incidents:update");
  const canArchive = useCan("incidents:archive");
  // `incidents:delete` n'est accordé à personne dans la matrice : seul le
  // joker du Super Administrateur la détient.
  const canDelete = useCan("incidents:delete");
  // Filtres décrits une seule fois : rendus dans l'en-tête du tableau (≥ md) et
  // dans le bandeau de puces au-dessus des cartes (< md).
  const filterSpecs: FilterSpec[] = [
    { key: "type", label: t.h_typev, options: typeOptions, selected: fType, onToggle: toggleIn(setFType), onClear: () => setFType([]) },
    { key: "region", label: t.col_region, options: regionOptions, selected: fRegion, onToggle: toggleIn(setFRegion), onClear: () => setFRegion([]) },
    { key: "sev", label: t.col_sev, options: sevOptions, selected: fSev, onToggle: toggleIn(setFSev), onClear: () => setFSev([]) },
    { key: "st", label: t.col_status, options: statusOptions, selected: fStatus, onToggle: toggleIn(setFStatus), onClear: () => setFStatus([]) },
  ];
  const filtered = q.trim() !== "" || filterSpecs.some((spec) => spec.selected.length > 0);
  const clearAll = () => {
    setQ("");
    setFType([]);
    setFSev([]);
    setFRegion([]);
    setFStatus([]);
    setOpenFilter(null);
  };
  const columnFilter = (spec: FilterSpec): ReactNode => (
    <ColumnFilter
      label={spec.label}
      options={spec.options}
      selected={spec.selected}
      open={openFilter === spec.key}
      onToggleOpen={toggleFilter(spec.key)}
      onClose={() => setOpenFilter((cur) => (cur === spec.key ? null : cur))}
      onToggle={spec.onToggle}
      onClear={spec.onClear}
      clearLabel={t.flt_clear}
    />
  );

  const actifs = incidents.filter(isActiveIncident);
  const n = f.n;
  // Registre vide : dire quoi faire à qui peut déclarer ; un onglet vide alors
  // que des incidents existent le dit aussi, pour ne pas laisser croire à un registre vide.
  const emptyLabel =
    tab === "archived" ? rg.empty_archived
    : incidents.length > 0 ? rg.empty_current
    : canDeclare ? tpl(rg.empty, { action: m.shell.hub_declare })
    : m.operations.blocks.none;

  // Actions et sélecteur de statut décrits une seule fois : la ligne du tableau
  // (≥ md) et la carte (< md) doivent proposer exactement les mêmes commandes.
  const rowActions = (i: Incident): ReactNode => (
    <>
      <button className={iconBtn} title={t.act_view} aria-label={`${t.act_view} — ${i.id}`} onClick={() => setViewInc(i)}><Icon path={UI_ICONS.eye} size={16} /></button>
      {canEdit && <button className={iconBtn} title={t.act_edit} aria-label={`${t.act_edit} — ${i.id}`} onClick={() => openWizardEdit(i)}><Icon path={UI_ICONS.edit} size={15} /></button>}
      {mapOpen && <button className={iconBtn} title={t.to_map} aria-label={`${t.to_map} — ${i.id}`} onClick={() => toMap(i.id)}><Icon path={UI_ICONS.map} size={16} /></button>}
      {canArchive && (i.archived || i.st === "closed") && (
        i.archived
          ? <button className={iconBtn} title={t.act_unarchive} aria-label={`${t.act_unarchive} — ${i.id}`} disabled={busy} onClick={() => void setArchived(i.id, false)}><Icon path={UI_ICONS.archive} size={15} /></button>
          : <button className={iconBtn} title={t.act_archive} aria-label={`${t.act_archive} — ${i.id}`} disabled={busy} onClick={() => void setArchived(i.id, true)}><Icon path={UI_ICONS.archive} size={15} /></button>
      )}
      {/* Suppression définitive — Super Administrateur seul. Séparée par un
          filet des actions réversibles : elle n'appartient pas à la même
          famille de gestes. L'API reste l'autorité. */}
      {canDelete && (
        <>
          <span aria-hidden="true" className="mx-0.5 h-5 w-px self-center bg-line" />
          <button
            className={`${iconBtn} hover:!bg-danger-500/10 hover:!text-red-700 dark:hover:!text-danger-400`}
            title={t.act_delete}
            aria-label={`${t.act_delete} — ${i.id}`}
            disabled={busy}
            onClick={() => setDeletePrompt(i)}
          >
            <Icon path={UI_ICONS.trash} size={15} />
          </button>
        </>
      )}
    </>
  );
  const statusControl = (i: Incident): ReactNode => {
    const st = stBadge(i.st, t);
    if (!canEdit || i.archived || i.st === "closed") return <Badge type={st.type} label={st.label} />;
    return (
      <select
        value={i.st}
        aria-label={`${t.col_status} — ${i.id}`}
        disabled={busy}
        onChange={(e) => void setStatus(i.id, e.target.value as IncidentStatus)}
        className="input-champ cible-tactile w-auto py-1.5 ps-2.5 text-base font-medium lg:py-1 lg:text-xs"
      >
        {STATUSES.filter((s) => s !== "closed").map((s) => <option key={s} value={s}>{stBadge(s, t).label}</option>)}
      </select>
    );
  };
  /** Ce que l'incident attend du commandement, ou ce qu'il est : une mission, un PC FAR demandé, une clôture proposée. */
  const marks = (i: Incident): ReactNode => (
    <>
      {i.nature === "mission" && <Pill size="sm" tone="blue" label={m.dispositif.panel.mission} />}
      {awaitingFar(i) && <Pill size="sm" tone="amber" label={m.dispositif.panel.state.requested} />}
      {i.closure?.proposed && i.st !== "closed" && <Pill size="sm" tone="amber" label={rg.closure_proposed} />}
    </>
  );
  // Référence : le lien vers le tableau de bord de l'opération.
  // Dans la carte (téléphone), le lien garde sa taille mais sa zone de toucher
  // déborde de 15 px au-dessus et au-dessous : 44 px sans agrandir la carte.
  const refLink = (i: Incident, touch = false): ReactNode => (
    <Link
      href={incidentHref(i.id)}
      title={t.idash_title}
      className={`whitespace-nowrap font-mono text-xs text-fg-2 underline-offset-2 hover:text-accent hover:underline ${touch ? "-my-[15px] inline-block py-[15px]" : "inline-flex min-h-6 items-center"}`}
    >
      {i.id}
    </Link>
  );
  // Nom : avec sous-incidents → déplie l'arborescence ; sinon → fiche détaillée.
  const nameButton = (i: Incident, subCount: number, isOpen: boolean): ReactNode => (
    <button
      className="group flex min-w-0 items-start gap-1.5 text-start text-sm font-medium text-fg max-lg:-my-3 max-lg:py-3 lg:py-0.5"
      aria-expanded={subCount > 0 ? isOpen : undefined}
      onClick={() => (subCount > 0 ? toggleExpand(i.id) : setViewInc(i))}
    >
      {subCount > 0 ? (
        <Icon
          path={UI_ICONS.caretDown}
          size={14}
          strokeWidth={2.5}
          className={`mt-[3px] shrink-0 transition-transform ${isOpen ? "text-accent" : "-rotate-90 text-fg-3 rtl:rotate-90"}`}
        />
      ) : (
        <span className="w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span dir="auto" className="min-w-0 break-words underline-offset-2 [text-align:match-parent] group-hover:underline">{i.titre}</span>
      {subCount > 0 && (
        <span title={tpl(m.operations.mosaic.subs, { n: subCount })} className="mt-px inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-fg-2">
          <Icon path={UI_ICONS.branch} size={10} strokeWidth={2.5} />
          <span aria-hidden>{subCount}</span>
          <span className="sr-only">{tpl(m.operations.mosaic.subs, { n: subCount })}</span>
        </span>
      )}
    </button>
  );
  const typeCell = (i: Incident): ReactNode => (
    <span className="flex items-center gap-2">
      <Icon path={typeIcon(i.type, incidentTypes)} size={15} className="shrink-0 text-fg-3" />
      <span className="min-w-0 break-words">{typeLabel(i.type, incidentTypes, lang)}</span>
    </span>
  );
  const evolution = (i: Incident): ReactNode =>
    compactEvos[i.id] ? (
      <button type="button" className="w-full rounded-md text-start" title={rg.evo_open} onClick={() => setViewInc(i)}>
        <IncidentEvolutionCard ev={compactEvos[i.id]} compact />
      </button>
    ) : null;

  return (
    <div className="flex flex-col gap-4 pb-16">
      <DecisionsStrip />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.kpi_inc} value={n(actifs.length)} icon={KPI_ICONS.incidents} tint="gray" />
        <StatTile label={m.operations.mosaic.kpi_critical} value={n(actifs.filter((i) => i.sev === "high").length)} icon={UI_ICONS.alert} tint="danger" />
        <StatTile label={t.st_closed} value={n(activeList.length - actifs.length)} icon={UI_ICONS.check} tint="green" />
        <StatTile label={t.tab_archived} value={n(archivedList.length)} icon={UI_ICONS.archive} tint="gray" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Tab>
          label={rg.tabs}
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: rg.tab_current, count: activeList.length },
            ...(readsSignals ? [{ value: "signalements" as const, label: m.dispositif.signals.tab, ...(aTrancher > 0 ? { count: aTrancher } : {}) }] : []),
            { value: "archived", label: t.tab_archived, count: archivedList.length },
          ]}
        />
        {/* Sur téléphone, les outils passent sous les onglets, sur toute la largeur :
            à côté d'eux, il ne leur resterait qu'une demi-colonne. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 max-sm:basis-full">
          {tab !== "signalements" && <SearchBox
            className="min-w-[9rem] flex-1 max-sm:basis-full sm:min-w-[12rem] sm:max-w-xs"
            value={q}
            onChange={setQ}
            onPick={(s) => { const inc = rows.find((i) => i.id === s.id); if (inc) setViewInc(inc); }}
            suggestions={q.trim() ? rows.slice(0, 6).map((i) => ({ id: i.id, label: i.titre, sub: `${i.id} · ${i.region}` })) : []}
            placeholder={t.search}
            hint={rg.search_hint}
            emptyLabel={rg.no_match}
          />}
          {tab !== "signalements" && <select
            className="input-champ cible-tactile w-auto max-w-full flex-1 text-base sm:flex-none md:text-sm"
            aria-label={t.sort_by}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            {sortOptions.map(([v, label]) => (
              <option key={v} value={v}>{tpl(rg.sort_option, { by: label })}</option>
            ))}
          </select>}
          <SignalButton className="max-sm:w-full" />
          {canDeclare && (
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm max-sm:w-full" onClick={() => openWizard()}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {m.shell.hub_declare}
            </button>
          )}
        </div>
      </div>

      {tab === "signalements" ? <SignalsRegister /> : (
      <>
      {/* Sous md, les filtres de colonne n'ont plus d'en-tête où vivre : ils
          deviennent des puces, deux par ligne. */}
      <div className="grid grid-cols-2 gap-2 md:hidden">
        {filterSpecs.map((spec) => (
          <div
            key={spec.key}
            className={`flex min-w-0 items-center justify-between rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${
              spec.selected.length > 0 ? "border-accent/60 bg-accent-fill/10 text-fg" : "border-line text-fg-2"
            }`}
          >
            {columnFilter(spec)}
          </div>
        ))}
      </div>

      <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-3">
        <span className="tabular-nums">{tpl(m.operations.mosaic.shown, { n: n(rows.length), total: n(base.length) })}</span>
        {filtered && (
          // La marge négative garde la ligne à sa hauteur : la cible tactile déborde sans la pousser.
          <button type="button" className="cible-tactile -my-3.5 inline-flex items-center font-medium text-accent hover:underline" onClick={clearAll}>
            {m.operations.mosaic.clear_filters}
          </button>
        )}
      </p>

      {rows.length === 0 ? (
        !domainLoaded && incidents.length === 0 ? (
          <EmptyState carte label={m.operations.mosaic.loading} />
        ) : base.length === 0 ? (
          <EmptyState carte label={emptyLabel} />
        ) : (
          <EmptyState carte label={rg.no_match}>
            <span className="mt-3 block">
              <button type="button" className="btn-discret cible-tactile text-xs" onClick={clearAll}>
                {m.operations.mosaic.clear_filters}
              </button>
            </span>
          </EmptyState>
        )
      ) : (
        <>
          {/* Tableau : à partir de md, la densité redevient lisible. */}
          {/* Colonnes resserrées sous 1536 px, et actions collées au bord : à
              1280 px, « Modifier » et « Archiver » sortaient du cadre. */}
          <div className="hidden max-2xl:[&_td]:px-2.5 max-2xl:[&_th]:px-2.5 md:block [&_th:last-child]:sticky [&_th:last-child]:end-0 [&_th:last-child]:bg-surface">
            <Table
              caption={rg.caption}
              headers={[
                t.col_incident,
                ...filterSpecs.map((spec) => <Fragment key={spec.key}>{columnFilter(spec)}</Fragment>),
                <span key="evo" className="whitespace-nowrap">{t.col_evo}</span>,
                t.col_time,
                <span key="actions" className="block text-end">{t.col_actions}</span>,
              ]}
            >
              {rows.map((i) => {
                const sb = sevBadge(i.sev, t);
                const subCount = i.subIncidents?.length ?? 0;
                const isOpen = subCount > 0 && expanded.includes(i.id);
                return (
                  <Fragment key={i.id}>
                    <tr className={`group/ligne ${isOpen ? "border-b border-transparent bg-surface-2" : TR}`}>
                      {/* La référence loge sous le titre : une colonne de moins, et le
                          tableau tient sans défilement horizontal sur un écran de bureau. */}
                      <td className={`${TD} min-w-[13rem]`}>
                        {nameButton(i, subCount, isOpen)}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 ps-5">{refLink(i)}{marks(i)}</div>
                      </td>
                      <td className={TD_MUTED}>{typeCell(i)}</td>
                      <td className={TD_MUTED}>{i.region}</td>
                      <td className={TD}><Badge type={sb.type} label={sb.label} /></td>
                      <td className={TD}>{statusControl(i)}</td>
                      <td className={TD}>{evolution(i) ?? <span className="text-xs text-fg-3">—</span>}</td>
                      <td className={TD_MONO}><EventTime stack at={i.createdAt} time={formatIncidentWhen(i)} /></td>
                      <td className={`${TD} sticky end-0 transition-colors ${isOpen ? "bg-surface-2" : "bg-surface group-hover/ligne:bg-surface-2"}`}>
                        <div className="flex items-center justify-end gap-0.5">{rowActions(i)}</div>
                      </td>
                    </tr>
                    {/* Ligne dépliée : arborescence des sous-incidents (comme les détails sismiques). */}
                    {isOpen && (
                      <tr className="border-b border-line/60 bg-surface-2 last:border-b-0">
                        <td colSpan={8} className="px-4 pb-3 pt-0">
                          <SubIncidentTree incident={i} onAddSub={() => setSubFor({ incident: i })} onEditSub={(sub) => setSubFor({ incident: i, sub })} onRemoveSub={(sub) => setSubFor({ incident: i, sub, remove: true })} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </Table>
          </div>

          {/* Sous md : une carte par incident — mêmes données, mêmes actions. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((i) => {
              const sb = sevBadge(i.sev, t);
              const subCount = i.subIncidents?.length ?? 0;
              const isOpen = subCount > 0 && expanded.includes(i.id);
              return (
                <li key={i.id} className="carte relative flex flex-col gap-2.5 overflow-hidden p-3">
                  {i.sev === "high" && <span aria-hidden className="absolute inset-y-0 start-0 w-[3px] bg-danger-500" />}
                  <div className="flex items-start justify-between gap-2">
                    {nameButton(i, subCount, isOpen)}
                    <Badge type={sb.type} label={sb.label} />
                  </div>

                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                    <div className="min-w-0">
                      <dt className={MICRO}>{t.col_id}</dt>
                      <dd className="flex flex-wrap items-center gap-x-2">{refLink(i, true)}{marks(i)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className={MICRO}>{t.col_time}</dt>
                      <dd className="truncate font-mono text-xs text-fg-2">{formatIncidentWhen(i)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className={MICRO}>{t.h_typev}</dt>
                      <dd className="text-fg-2">{typeCell(i)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className={MICRO}>{t.col_region}</dt>
                      <dd className="break-words text-fg-2">{i.region}</dd>
                    </div>
                  </dl>
                  {/* Prédiction d'évolution (branche IA) : même donnée que la colonne du tableau. */}
                  {evolution(i)}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    {statusControl(i)}
                    <div className="flex items-center gap-0.5">{rowActions(i)}</div>
                  </div>

                  {isOpen && <SubIncidentTree incident={i} onAddSub={() => setSubFor({ incident: i })} onEditSub={(sub) => setSubFor({ incident: i, sub })} onRemoveSub={(sub) => setSubFor({ incident: i, sub, remove: true })} />}
                </li>
              );
            })}
          </ul>
        </>
      )}
      </>
      )}

      {/* Détails masqués tant que la modale d'ajout de sous-incident est ouverte : une seule modale à la fois (pas d'imbrication). */}
      {victimsFor && <VictimsModal incident={victimsFor} onClose={() => setVictimsFor(null)} />}
      {viewInc && !subFor && !victimsFor && <DetailsModal incident={viewInc} onClose={() => setViewInc(null)} onMap={mapOpen ? toMap : undefined} onVictims={(inc) => setVictimsFor(inc)} onEdit={canEdit ? (inc) => { openWizardEdit(inc); setViewInc(null); } : undefined} onSub={(incident, sub, remove) => setSubFor({ incident, sub, remove })} />}
      {subFor && <SubIncidentWindow {...subFor} onClose={() => setSubFor(null)} />}
      {deletePrompt && (
        <DeleteIncidentModal
          incident={deletePrompt}
          onCancel={() => setDeletePrompt(null)}
          onConfirm={supprimerIncident}
        />
      )}
    </div>
  );
}
