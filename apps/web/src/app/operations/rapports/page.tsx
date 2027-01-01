"use client";

import { Suspense, useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ScopeEmpty } from "@/components/operations/ScopeEmpty";
import { useFollowed, useScope } from "@/components/operations/useFollowed";
import { PointComposer } from "@/components/points/PointComposer";
import { PointsRegister } from "@/components/points/PointsRegister";
import { LateReports } from "@/components/points/LateReports";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { StatTile } from "@/components/ui/StatTile";
import { Pill, type Tone } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { ComposerSummary, RecordModal, RecordSection } from "@/components/console";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_MUTED, TD_STRONG } from "@/components/ui/Table";
import { FLUX_ICONS, KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { unitsOn } from "@/lib/engagements";
import { tpl } from "@/lib/i18n/format";
import { HREF } from "@/lib/nav";
import { useCan } from "@/lib/usePermissions";
import { isResponsibleRole } from "@/lib/responsibility";
import { sitrepPublished, type Sitrep } from "@/lib/sitreps";

type View = "points" | "published" | "late";
type EntityKind = Sitrep["entityKind"];

type StateKey = "state_nominal" | "state_strained" | "state_overwhelmed";
const STATE: Record<Sitrep["state"], { tone: Tone; key: StateKey }> = {
  nominal: { tone: "green", key: "state_nominal" },
  strained: { tone: "amber", key: "state_strained" },
  overwhelmed: { tone: "red", key: "state_overwhelmed" },
};
// Du plus grave au moins grave : l'ordre dans lequel un commandement lit.
const STATE_ORDER: Sitrep["state"][] = ["overwhelmed", "strained", "nominal"];
type KindKey = "kind_hospital" | "kind_field_hospital" | "kind_unit" | "kind_shelter" | "kind_morgue";
const KIND: Record<EntityKind, KindKey> = {
  hospital: "kind_hospital",
  field_hospital: "kind_field_hospital",
  unit: "kind_unit",
  shelter: "kind_shelter",
  morgue: "kind_morgue",
};
const KINDS: EntityKind[] = ["hospital", "field_hospital", "unit", "shelter", "morgue"];

/** `useSearchParams` demande une frontière de chargement : la page l'enveloppe. */
export default function RapportsPage() {
  return (
    <Suspense>
      <Rapports />
    </Suspense>
  );
}

/**
 * Rapports, dans l'ordre où ils se lisent en conduite : les points d'opération
 * du PC FAR (synthèse au COIA, point aux autorités civiles), les comptes rendus
 * dont ils sont tirés, et ce qui manque, les entités en retard nommées une à une.
 *
 * Un compte rendu se publie depuis « Ma responsabilité » : il engage l'entité
 * qui le rend, pas l'écran de consultation.
 */
function Rapports() {
  const m = useModules();
  const c = m.conduite.reports;
  const t = useDict();
  const id = useId();
  const role = useArgos((s) => s.role);
  const params = useSearchParams();
  const pointsBoard = useArgos((s) => s.pointsBoard);
  const loadPoints = useArgos((s) => s.loadPoints);
  const turn = useArgos((s) => s.reportsTurn);
  const readsPoints = useCan("reports:view");
  const allMissing = useArgos((s) => s.sitrepMissing);
  const engagements = useArgos((s) => s.engagements);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.shelters);
  const [reports, setReports] = useState<Sitrep[] | null>(null);
  // Le serveur n'a pas répondu : à dire, plutôt qu'un « aucun compte rendu » trompeur.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // La cloche ouvre un point ou un compte rendu précis.
  const point = params.get("point");
  const cr = params.get("cr");
  const [chosen, setView] = useState<View | null>(null);
  const view: View = chosen ?? (cr || !readsPoints ? "published" : "points");
  // `?rediger=INC-…` : l'accueil mène droit au point que cette opération attend.
  const toWrite = params.get("rediger");
  const [writing, setWriting] = useState<string | boolean>(toWrite ?? false);
  const openedIn = point ? pointsBoard?.points.find((p) => p.id === point)?.incidentId : undefined;
  const scope = useScope(openedIn ?? toWrite ?? undefined);
  const [etat, setEtat] = useState<"all" | Sitrep["state"]>("all");
  const [kind, setKind] = useState<"all" | EntityKind>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(cr);
  // Une autre alerte ouverte depuis cette page change l'adresse, pas l'écran.
  const [asked, setAsked] = useState(`${point}/${cr}`);
  if (asked !== `${point}/${cr}`) {
    setAsked(`${point}/${cr}`);
    setView(null);
    setOpenId(cr);
  }

  useEffect(() => {
    void loadPoints();
  }, [loadPoints]);

  useEffect(() => {
    let vivant = true;
    void api
      .getSitreps()
      .then((res) => {
        if (!vivant) return;
        setReports(res.data?.sitreps ?? []);
        setFailed(false);
      })
      .catch(() => {
        if (!vivant) return;
        setReports([]);
        setFailed(true);
      });
    return () => {
      vivant = false;
    };
  }, [attempt, turn]);

  const followed = useFollowed();
  // Qui sert l'opération suivie : ses unités, ses hôpitaux de campagne, ses abris, et qui a déjà rendu compte d'elle.
  const missing = useMemo(() => {
    if (!followed) return allMissing;
    const here = new Set([
      ...unitsOn(followed, engagements),
      ...[...fieldHosps, ...shelters].filter((x) => x.incidentId === followed.id).map((x) => x.id),
      ...(reports ?? []).filter((r) => r.incidentIds?.includes(followed.id)).map((r) => r.entityId),
    ]);
    return allMissing.filter((x) => here.has(x.entityId));
  }, [allMissing, followed, engagements, fieldHosps, shelters, reports]);
  const rows = useMemo(() => (reports ?? []).filter((r) => !scope || r.incidentIds?.includes(scope)), [reports, scope]);
  const kindLabel = (k: EntityKind) => m.reports[KIND[k]];
  const entity = (r: Sitrep) => `${kindLabel(r.entityKind)} · ${r.nom}`;

  // L'état d'une entité est celui de son DERNIER compte rendu (la liste arrive
  // du plus récent au plus ancien) : dix comptes rendus « débordé » d'un même
  // hôpital ne font pas dix entités débordées.
  const latest = useMemo(() => {
    const seen = new Map<string, Sitrep>();
    for (const r of rows) {
      const key = `${r.entityKind}:${r.entityId}`;
      if (!seen.has(key)) seen.set(key, r);
    }
    return [...seen.values()];
  }, [rows]);
  const writesFor = pointsBoard?.writesFor ?? [];
  const overwhelmed = latest.filter((r) => r.state === "overwhelmed").length;
  const strained = latest.filter((r) => r.state === "strained").length;

  const q = query.trim().toLowerCase();
  const matched = useMemo(
    () =>
      rows.filter(
        (r) =>
          (etat === "all" || r.state === etat) &&
          (kind === "all" || r.entityKind === kind) &&
          (!q || `${r.id} ${r.nom} ${r.byName} ${r.needs ?? ""} ${r.nextPoint ?? ""}`.toLowerCase().includes(q)),
      ),
    [rows, etat, kind, q],
  );
  const late = useMemo(
    () => missing.filter((x) => (kind === "all" || x.entityKind === kind) && (!q || x.nom.toLowerCase().includes(q))),
    [missing, kind, q],
  );
  const filtered = etat !== "all" || kind !== "all" || q !== "";
  const clear = () => {
    setEtat("all");
    setKind("all");
    setQuery("");
  };
  const opened = reports?.find((r) => r.id === openId) ?? null;

  /**
   * « Libellé : valeur » d'une carte, avec la ponctuation de la langue : le
   * libellé s'efface devant la valeur, texte saisi qui garde son sens d'écriture.
   */
  const ligne = (label: string, value: string) => {
    const [avant, apres = ""] = tpl(t.label_value, { l: label }).split("{v}");
    return (
      <span className="block w-full text-[13px] text-fg-2">
        <span className="text-fg-3">{avant}</span>
        <bdi>{value}</bdi>
        {apres}
      </span>
    );
  };
  const clearButton = filtered && (
    <button className="btn-discret mx-auto mt-2 text-xs max-lg:min-h-[44px]" onClick={clear}>
      {m.conduite.clear_filters}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.view_published} value={reports === null ? "—" : rows.length} icon={NAV_ICONS.reports} tint="gray" />
        <StatTile label={m.reports.kpi_overdue} value={missing.length} icon={FLUX_ICONS.clock} tint={missing.length > 0 ? "danger" : "gray"} />
        <StatTile label={c.kpi_overwhelmed} value={reports === null ? "—" : overwhelmed} icon={KPI_ICONS.incidents} tint={overwhelmed > 0 ? "danger" : "gray"} />
        <StatTile label={c.kpi_strained} value={reports === null ? "—" : strained} icon={FLUX_ICONS.activity} tint={strained > 0 ? "amber" : "gray"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<View>
          label={c.views}
          value={view}
          onChange={setView}
          options={[
            ...(readsPoints ? [{ value: "points" as const, label: m.points.view, count: pointsBoard?.points.filter((p) => !scope || p.incidentId === scope).length }] : []),
            { value: "published", label: c.view_published, count: reports === null ? undefined : rows.length },
            { value: "late", label: c.view_late, count: missing.length },
          ]}
        />
        {/* Mention de diffusion : elle accompagne la liste, où qu'on la lise. */}
        <span className="inline-flex items-center gap-1.5 rounded-md border border-danger-500/40 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-red-700 dark:text-danger-400">
          <Icon path={UI_ICONS.eyeOff} size={12} strokeWidth={2.2} />
          {m.reports.classification}
        </span>
        {/* Les listes gardent leur largeur naturelle : à l'étroit elles passent à la ligne plutôt que de rogner leur libellé. */}
        {view === "points" && writesFor.length > 0 && (
          <button type="button" className="btn-primaire cible-tactile ms-auto whitespace-nowrap text-sm" onClick={() => setWriting(true)}>
            <Icon path={UI_ICONS.edit} size={14} />
            {m.points.write}
          </button>
        )}
        <div className={`ms-auto w-full flex-wrap items-center gap-2 lg:w-auto ${view === "points" ? "hidden" : "flex"}`}>
          {view === "published" && (
            <>
              <label htmlFor={`${id}-etat`} className="sr-only">{c.filter}</label>
              <select id={`${id}-etat`} className="input-champ w-auto flex-1 text-base sm:flex-none md:text-sm" value={etat} onChange={(e) => setEtat(e.target.value as typeof etat)}>
                <option value="all">{c.state_all}</option>
                {STATE_ORDER.map((s) => (
                  <option key={s} value={s}>{m.reports[STATE[s].key]}</option>
                ))}
              </select>
            </>
          )}
          <label htmlFor={`${id}-type`} className="sr-only">{c.kind_label}</label>
          <select id={`${id}-type`} className="input-champ w-auto flex-1 text-base sm:flex-none md:text-sm" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="all">{c.kind_all}</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>{kindLabel(k)}</option>
            ))}
          </select>
          <SearchBox
            className="w-full sm:w-80"
            value={query}
            onChange={setQuery}
            onPick={(s) => (view === "published" ? setOpenId(s.id) : setQuery(s.label))}
            suggestions={
              view === "published"
                ? matched.slice(0, 6).map((r) => ({ id: r.id, label: r.nom, sub: `${r.id} · ${m.reports[STATE[r.state].key]}` }))
                : late.slice(0, 6).map((x) => ({ id: `${x.entityKind}:${x.entityId}`, label: x.nom, sub: kindLabel(x.entityKind) }))
            }
            placeholder={c.search_ph}
            emptyLabel={m.common.none}
          />
          {isResponsibleRole(role) && (
            <Link href={HREF.myresp} className="btn-secondaire shrink-0 text-sm">
              <Icon path={UI_ICONS.edit} size={14} />
              {c.publish}
            </Link>
          )}
        </div>
      </div>

      {view === "points" && <PointsRegister focus={point} scope={scope} />}
      {writing && writesFor.length > 0 && <PointComposer proposed={typeof writing === "string" ? writing : (scope ?? undefined)} onClose={() => setWriting(false)} />}

      {view === "published" && (
        <>
          {reports === null && <EmptyState carte label={m.conduite.loading} />}
          {reports !== null && failed && (
            <div role="alert" className="carte flex flex-wrap items-center gap-3 border-danger-500/40 p-4">
              <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
              <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{m.conduite.load_failed}</p>
              <button
                className="btn-secondaire text-sm"
                onClick={() => {
                  setReports(null);
                  setAttempt((n) => n + 1);
                }}
              >
                <Icon path={UI_ICONS.refresh} size={14} />
                {m.conduite.retry}
              </button>
            </div>
          )}
          {reports !== null && !failed && rows.length === 0 && (reports.length > 0 ? <ScopeEmpty /> : <EmptyState carte label={m.reports.empty} />)}
          {rows.length > 0 && matched.length === 0 && <EmptyState carte label={m.conduite.no_match}>{clearButton}</EmptyState>}

          {/* Tableau : à partir de `md`, la densité redevient lisible. */}
          {matched.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.caption_published} headers={[m.reports.col_number, m.reports.col_entity, m.reports.col_state, m.reports.col_needs, m.reports.col_next, m.common.author, m.reports.col_published]}>
                {matched.map((r) => {
                  const st = STATE[r.state];
                  return (
                    // Toute la ligne ouvre la fiche à la souris ; au clavier, c'est le
                    // bouton de la référence, dont le clic remonte jusqu'à la ligne.
                    <tr key={r.id} className={`${TR} cursor-pointer`} onClick={() => setOpenId(r.id)}>
                      <td className={`${TD} whitespace-nowrap`}>
                        <button type="button" className="rounded font-mono text-xs font-semibold text-accent hover:underline" aria-label={tpl(c.open_named, { ref: r.id })}>
                          {r.id}
                        </button>
                      </td>
                      <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{entity(r)}</td>
                      <td className={TD}><Pill tone={st.tone} label={m.reports[st.key]} /></td>
                      <td dir="auto" className={`${TD_MUTED} max-w-[260px] [text-align:match-parent]`}><span className="line-clamp-2">{r.needs || "—"}</span></td>
                      <td dir="auto" className={`${TD_MUTED} max-w-[200px] [text-align:match-parent]`}><span className="line-clamp-2">{r.nextPoint || "—"}</span></td>
                      <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{r.byName}</td>
                      <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{sitrepPublished(r)}</td>
                    </tr>
                  );
                })}
              </Table>
            </div>
          )}

          {/* Sous `md` : une carte par compte rendu — mêmes colonnes, aucune donnée perdue. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {matched.map((r) => {
              const st = STATE[r.state];
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpenId(r.id)} className="carte flex w-full flex-col gap-2 p-3 text-start transition-colors hover:border-line-strong">
                    <span className="flex w-full items-start justify-between gap-2">
                      <span dir="auto" className="min-w-0 break-words text-sm font-semibold text-fg">{entity(r)}</span>
                      <span className="shrink-0"><Pill tone={st.tone} label={m.reports[st.key]} /></span>
                    </span>
                    <span className="flex w-full flex-wrap items-center justify-between gap-x-3 text-xs text-fg-2">
                      <span className="font-mono">{r.id}</span>
                      <span className="tabular-nums">{sitrepPublished(r)}</span>
                    </span>
                    {r.needs && ligne(m.reports.col_needs, r.needs)}
                    {r.nextPoint && ligne(m.reports.col_next, r.nextPoint)}
                    <span dir="auto" className="block w-full text-xs text-fg-3 [text-align:match-parent]">{r.byName}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {view === "late" && <LateReports rows={late} total={missing.length} kindLabel={kindLabel}>{clearButton}</LateReports>}

      {opened && (
        <RecordModal
          title={`${opened.id} — ${opened.nom}`}
          eyebrow={m.fenetres.eb.sitrep}
          onClose={() => setOpenId(null)}
          summary={
            <ComposerSummary
              code={opened.id}
              title={opened.nom}
              marks={
                <>
                  <Pill tone={STATE[opened.state].tone} label={m.reports[STATE[opened.state].key]} size="sm" />
                  <Pill tone="gray" label={kindLabel(opened.entityKind)} size="sm" />
                </>
              }
              facts={[
                { label: m.reports.col_published, value: sitrepPublished(opened) },
                { label: m.common.author, value: <span dir="auto">{opened.byName}</span> },
              ]}
            />
          }
        >
          {(
            [
              [m.reports.col_needs, opened.needs],
              [m.reports.col_next, opened.nextPoint],
            ] as const
          ).map(([title, text]) => (
            <RecordSection key={title} title={title}>
              <p dir="auto" className={`whitespace-pre-line break-words text-sm leading-relaxed [text-align:match-parent] ${text ? "text-fg" : "text-fg-3"}`}>{text || "—"}</p>
            </RecordSection>
          ))}
          {opened.snapshot && Object.keys(opened.snapshot).length > 0 && (
            <RecordSection title={c.figures}>
              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.entries(opened.snapshot).map(([key, value]) => (
                  // Le chiffre se lit au-dessus de son libellé, mais le libellé le précède dans le document.
                  <div key={key} className="flex flex-col-reverse justify-end gap-0.5 rounded-xl border border-line bg-surface-2 px-3 py-2">
                    <dt className="text-xs leading-tight text-fg-2">{(c.snap as Record<string, string>)[key] ?? key}</dt>
                    <dd className="text-xl font-semibold leading-tight tabular-nums text-fg">{value}</dd>
                  </div>
                ))}
              </dl>
            </RecordSection>
          )}
        </RecordModal>
      )}
    </div>
  );
}
