"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useArgos, useModules, useDict, type Engagement } from "@/lib/store";
import { NEED_LIMITS, closedNeeds, lastReopen, queueOf, type DispatchNeed, type QueueItem, type Urgency } from "@/lib/data/dispatch";
import { recommend, needFromIncident, capsFor, DEFAULT_WEIGHTS, type Need, type Suggestion, type Weights } from "@/lib/reco";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { dispoBadge, sevBadge } from "@/lib/helpers";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { NewNeedModal } from "./_parts/NewNeedModal";
import { CancelNeedModal } from "./_parts/CancelNeedModal";
import { failureText } from "./_parts/failure";

type View = "desk" | "engaged" | "moves";
/** Le besoin choisi. Une demande garde son incident : soldée, elle quitte la file et la sélection retombe sur lui. */
type Sel = { kind: "incident"; id: string } | { kind: "queue"; id: string; incidentId: string };

const URGENCY: Record<Urgency, Tone> = { urgent: "red", high: "amber", medium: "blue" };
/** Besoins sortis de la file montrés au plus : les plus récents. */
const CLOSED_SHOWN = 20;
const URGENCY_KEY: Record<Urgency, "urg_urgent" | "urg_high" | "urg_medium"> = { urgent: "urg_urgent", high: "urg_high", medium: "urg_medium" };

// Les trois temps d'un engagement, toujours dits ET colorés : l'ordre attend
// son accusé (ambre : quelqu'un doit agir), puis l'unité l'a accepté ou fait
// route (bleu : c'est en main, en cours). Le libellé distingue les deux temps
// bleus ; le vert reste réservé à un état nominal ou terminé.
const ENG_STATE: Record<Engagement["state"], { tone: Tone; key: "st_issued" | "st_accepted" | "st_in_progress" }> = {
  issued: { tone: "amber", key: "st_issued" },
  accepted: { tone: "blue", key: "st_accepted" },
  in_progress: { tone: "blue", key: "st_in_progress" },
};

const WKEYS: (keyof Weights)[] = ["travel", "capability", "readiness", "availability"];
/** Délai d'arrivée annoncé au plus (serveur : une semaine). */
const MAX_ETA_MIN = 7 * 24 * 60;

/**
 * Jauge de score 0–100 : verte au-dessus de 70, ambre au-dessus de 45, neutre
 * en dessous. Quand le score est écrit à côté, la jauge est décorative ; quand
 * elle le porte seule, `label` la nomme pour un lecteur d'écran.
 */
function ScoreBar({ value, label }: { value: number; label?: string }) {
  return <ProgressBar value={value} label={label} fill={value >= 70 ? "bg-emerald-500" : value >= 45 ? "bg-amber-500" : "bg-fg-3"} />;
}

/**
 * Couple libellé/valeur d'une carte mobile (équivalent d'une cellule du
 * tableau). `chiffres` aligne les chiffres sans changer de police : la valeur
 * peut porter une unité écrite dans la langue de l'écran. `donnee` marque un
 * texte saisi, qui garde son propre sens d'écriture.
 */
function Champ({ label, value, chiffres, wide, donnee }: { label: string; value: string; chiffres?: boolean; wide?: boolean; donnee?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[11px] text-fg-3">{label}</dt>
      <dd dir={donnee ? "auto" : undefined} className={`break-words text-fg [text-align:match-parent] ${chiffres ? "tabular-nums" : ""}`}>{value}</dd>
    </div>
  );
}

/**
 * Répartition — recommandation d'unités pour un besoin, engagements et file.
 * Un engagement est une mission « ordre » (`/missions`) : engager l'émet,
 * relever l'annule (émetteur seul). La file mêle deux sources : les besoins
 * tenus par le serveur (`/dispatch/needs`, ADR 0024), qu'on inscrit, qu'on
 * sert en engageant une unité (le serveur émet l'ordre) ou qu'on annule ; et
 * les demandes de moyens du terrain, soldées par leur boucle (destinataire
 * seul). Rien n'est gardé dans le navigateur seul.
 *
 * Le bureau met face à face ce qui DEMANDE (à gauche : demandes de moyens,
 * incidents actifs) et ce qui est DISPONIBLE (à droite : les unités classées
 * pour le besoin choisi, la meilleure expliquée). Les engagements en cours et
 * les mouvements de transport ont chacun leur vue.
 */
export default function RepartitionPage() {
  const units = useArgos((s) => s.units);
  const me = useArgos((s) => s.sessionUser?.matricule);
  const m = useModules();
  const c = m.conduite.dispatch;
  const t = useDict();
  const f = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const movements = useArgos((s) => s.movements);
  const resourceRequests = useArgos((s) => s.resourceRequests);
  const board = useArgos((s) => s.dispatchBoard);
  const boardStatus = useArgos((s) => s.dispatchStatus);
  const loadDispatch = useArgos((s) => s.loadDispatch);
  const permissions = useArgos((s) => s.permissions);
  const serveNeed = useArgos((s) => s.serveNeed);
  // La file se lit à l'arrivée sur l'écran, puis à chaque changement de droits ;
  // le flux temps réel la relit ensuite quand un autre poste y touche.
  useEffect(() => {
    void loadDispatch();
  }, [loadDispatch, permissions]);
  /**
   * La file du répartiteur, DANS LES DEUX SENS (lot P2-a) : les demandes
   * émises depuis le terrain (hôpital saturé, abri à court d'eau) et les
   * besoins inscrits par la conduite arrivent au MÊME endroit.
   */
  const queue = useMemo(() => queueOf(board?.needs ?? [], resourceRequests, incidents), [board, resourceRequests, incidents]);
  const closed = useMemo(() => closedNeeds(board?.needs ?? []), [board]);
  const engageUnit = useArgos((s) => s.engageUnit);
  const relieveUnit = useArgos((s) => s.relieveUnit);
  const resolveQueueItem = useArgos((s) => s.resolveQueueItem);
  const showToast = useArgos((s) => s.showToast);

  const [view, setView] = useState<View>("desk");
  const [newOpen, setNewOpen] = useState(false);
  const [cancelling, setCancelling] = useState<DispatchNeed | null>(null);
  const activeIncidents = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);

  // Le choix de l'opérateur, puis le besoin RÉELLEMENT traité : tant que rien
  // n'est choisi (ou que le besoin choisi a disparu — demande soldée, incident
  // clos), le bureau retombe sur un besoin vivant au lieu de rester vide.
  const [picked, setPicked] = useState<Sel | null>(null);
  const sel: Sel | null = useMemo(() => {
    const isActive = (id: string) => activeIncidents.some((i) => i.id === id);
    if (picked?.kind === "queue") {
      if (queue.some((q) => q.id === picked.id)) return picked;
      if (isActive(picked.incidentId)) return { kind: "incident", id: picked.incidentId };
    } else if (picked && isActive(picked.id)) return picked;
    return activeIncidents[0] ? { kind: "incident", id: activeIncidents[0].id } : null;
  }, [picked, activeIncidents, queue]);

  // état de la modale de confirmation
  const [confirm, setConfirm] = useState<null | { s: Suggestion; via: "manual" | "reco"; queueId?: string }>(null);
  const [reason, setReason] = useState("");

  // mode simulation « et si ? » : poids du score explorables (§6.17)
  const [simOpen, setSimOpen] = useState(false);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const isSim = WKEYS.some((k) => Math.abs(weights[k] - DEFAULT_WEIGHTS[k]) > 0.001);
  const wSum = WKEYS.reduce((a, k) => a + weights[k], 0) || 1;

  const engagedIds = useMemo(() => new Set(engagements.map((e) => e.unitId)), [engagements]);

  const need: Need | null = useMemo(() => {
    if (!sel) return null;
    if (sel.kind === "incident") {
      const inc = incidents.find((i) => i.id === sel.id);
      return inc ? needFromIncident(inc) : null;
    }
    const q = queue.find((x) => x.id === sel.id);
    return q ? { target: q.target, type: q.type, label: q.label } : null;
  }, [sel, incidents, queue]);

  const selectedIncidentId = !sel ? "" : sel.kind === "incident" ? sel.id : sel.incidentId;
  // Le besoin de la file choisi (pas une demande du terrain) : il se sert par le serveur.
  const selNeed = sel?.kind === "queue" ? (board?.needs.find((n) => n.id === sel.id && n.status === "open") ?? null) : null;
  // Servir un besoin émet un ordre : le compte doit pouvoir le faire.
  const engageAllowed = !selNeed || (board?.canEngage ?? false);

  const suggestions = useMemo(
    () => (need ? recommend(need, units, { engagedUnitIds: engagedIds, weights }) : []),
    [need, units, engagedIds, weights],
  );
  const best = suggestions.find((s) => !s.excluded);

  // Sous xl le bureau s'empile : choisir un besoin amène les unités sous les
  // yeux, sinon rien ne semble se passer tant qu'on n'a pas fait défiler.
  const moyens = useRef<HTMLDivElement>(null);
  const pick = (next: Sel) => {
    setPicked(next);
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 1279px)").matches) return;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    moyens.current?.scrollIntoView({ behavior: calme ? "auto" : "smooth", block: "start" });
  };

  // Engager pour un besoin de la file le solde ensuite (demandes de moyens réelles).
  const openConfirm = (s: Suggestion, via: "manual" | "reco", queueId: string | undefined = sel?.kind === "queue" ? sel.id : undefined) => {
    setReason(via === "reco" ? tpl(c.reco_reason, { score: s.score, eta: s.etaMin }) : "");
    setConfirm({ s, via, queueId });
  };
  const doEngage = () => {
    if (!confirm || !reason.trim() || !selectedIncidentId) return;
    const { s: sug, queueId } = confirm;
    const incidentId = selectedIncidentId;
    setConfirm(null);
    setReason("");
    // Un besoin de la file : le serveur émet l'ordre et sort le besoin de la file, ensemble.
    const servi = queueId ? board?.needs.find((n) => n.id === queueId) : undefined;
    if (servi) {
      const etaMin = Math.min(MAX_ETA_MIN, Math.max(0, Math.round(sug.etaMin)));
      void serveNeed(servi.id, { unitId: sug.unit.id, reason: reason.trim(), etaMin }).then((r) => {
        showToast(r.ok ? tpl(c.need_served, { unit: sug.unit.nom, id: servi.id }) : failureText(r.reason, c));
      });
      return;
    }
    void engageUnit(sug.unit.id, incidentId, reason.trim(), sug.etaMin).then((ok) => {
      if (!ok) return;
      showToast(tpl(c.engaged_toast, { unit: sug.unit.id, incident: incidentId }));
      if (queueId) void resolveQueueItem(queueId);
    });
  };

  const engagementFor = (unitId: string) => engagements.find((e) => e.unitId === unitId);
  // Relever = annuler l'ordre : seul son émetteur le peut, les autres voient
  // l'unité engagée sans bouton.
  const canRelieve = (eng: Engagement) => !eng.id.startsWith("pending-") && (!eng.issuer || eng.issuer === me);
  const requiredCaps = need ? capsFor(need.type) : [];
  const movingCount = movements.filter((x) => x.progress < 100).length;
  const unitName = (id: string) => units.find((u) => u.id === id)?.nom ?? id;
  const incidentTitle = (id: string) => incidents.find((i) => i.id === id)?.titre ?? "";
  const engagedOn = (incidentId: string) => engagements.filter((e) => e.incidentId === incidentId).length;
  const stateOf = (eng: Engagement) => <Pill tone={ENG_STATE[eng.state].tone} label={c[ENG_STATE[eng.state].key]} />;

  const duree = (min: number) => `${f.n(min)} ${m.dispatch.min}`;
  const ratio = (a: number, b: number) => tpl(c.ratio, { a: f.n(a), b: f.n(b) });
  // La mesure écrite à côté de chaque jauge : la jauge dit la note du critère,
  // le texte dit la grandeur dont elle vient.
  const criteria: { label: string; v: number; extra: ReactNode }[] = best
    ? [
        { label: m.dispatch.b_travel, v: best.breakdown.travel, extra: duree(best.etaMin) },
        { label: m.dispatch.b_cap, v: best.breakdown.capability, extra: ratio(best.capMatched, best.capRequired) },
        { label: m.dispatch.b_readiness, v: best.breakdown.readiness, extra: f.pct(best.unit.readiness) },
        { label: m.dispatch.b_avail, v: best.breakdown.availability, extra: f.n(best.breakdown.availability) },
      ]
    : [];
  const bestEngagement = best ? engagementFor(best.unit.id) : undefined;

  const rowBase = "group flex w-full items-start gap-3 border-s-2 px-4 py-2.5 text-start transition-colors max-lg:min-h-[44px]";
  const rowCls = (active: boolean) => `${rowBase} ${active ? "border-accent bg-accent/10" : "border-transparent hover:bg-surface-2"}`;
  const groupHead = "sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-1.5";
  // Texte de second rang d'une ligne : un cran plus foncé sur la ligne choisie, dont le fond est teinté.
  const sub = (active: boolean) => (active ? "text-fg-2" : "text-fg-3");
  const chevron = (active: boolean) => (
    <Icon path={UI_ICONS.chevronRight} size={14} strokeWidth={2.2} className={`mt-1 shrink-0 rtl:rotate-180 ${active ? "text-accent" : "text-fg-3"}`} />
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Chiffres clés, dans l'ordre du geste : ce qui demande, ce qui est libre, ce qui est parti. */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile label={m.dispatch.strip_ops} value={activeIncidents.length} icon={KPI_ICONS.incidents} tint={activeIncidents.length > 0 ? "danger" : "gray"} />
        <StatTile label={m.dispatch.strip_queue} value={queue.length} icon={NAV_ICONS.dispatch} tint={queue.length > 0 ? "amber" : "gray"} />
        <StatTile label={m.dispatch.strip_available} value={units.length - engagements.length} icon={NAV_ICONS.res} tint="green" />
        <StatTile label={m.dispatch.strip_units} value={engagements.length} icon={KPI_ICONS.units} tint="blue" />
        <div className="max-sm:col-span-2">
          <StatTile label={m.dispatch.strip_movements} value={movingCount} icon={UI_ICONS.truck} tint="gray" />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<View>
          label={c.views}
          value={view}
          onChange={setView}
          options={[
            { value: "desk", label: c.view_desk },
            { value: "engaged", label: c.view_engaged, count: engagements.length },
            { value: "moves", label: c.view_moves, count: movements.length },
          ]}
        />
      </div>

      {view === "desk" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] xl:items-start">
          {/* Côté besoins : ce qui demande des moyens. La liste défile dans son
              panneau et reste sous les yeux pendant qu'on parcourt les unités. */}
          <Panel
            title={c.needs_title}
            subtitle={c.needs_hint}
            flush
            className="xl:sticky xl:top-0"
            actions={
              board?.canCreate ? (
                <button type="button" className="btn-secondaire whitespace-nowrap px-3 py-1.5 text-xs max-lg:min-h-[44px]" onClick={() => setNewOpen(true)}>
                  <Icon path={UI_ICONS.plus} size={13} strokeWidth={2.4} />
                  {c.new_need}
                </button>
              ) : undefined
            }
          >
            <div className="max-h-[22rem] overflow-y-auto overscroll-contain rounded-b-card xl:max-h-[calc(100dvh-13.5rem)]">
              <section aria-labelledby="besoins-demandes">
                <div className={groupHead}>
                  <h3 id="besoins-demandes" className="surtitre">{c.grp_requests}</h3>
                  {queue.length > 0 && <Pill tone="amber" size="sm" label={labelValue(t, c.waiting, f.n(queue.length))} />}
                </div>
                {queue.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-fg-3">{boardStatus === "error" ? c.queue_error : c.no_requests}</p>
                ) : (
                  <ul>
                    {queue.map((q: QueueItem) => {
                      const active = sel?.kind === "queue" && sel.id === q.id;
                      const besoin = q.source === "need" ? board?.needs.find((n) => n.id === q.id) : undefined;
                      const retour = besoin ? lastReopen(besoin) : null;
                      return (
                        <li key={q.id} className="border-b border-line/60 last:border-b-0">
                          <button type="button" aria-pressed={active} onClick={() => pick({ kind: "queue", id: q.id, incidentId: q.incidentId })} className={rowCls(active)}>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <Pill tone={URGENCY[q.urgency]} label={m.dispatch[URGENCY_KEY[q.urgency]]} />
                                <span className="text-xs text-fg-2">{c.kinds[q.kind]}</span>
                              </span>
                              <span dir="auto" className="mt-1 block text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{q.label}</span>
                              <span className={`mt-0.5 block text-[11px] ${sub(active)}`}>
                                {q.source === "need" ? <span className="font-mono">{q.id}</span> : c.src_request}
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono">{q.incidentId}</span>
                              </span>
                              {retour && (
                                <span className="mt-1 block text-[11px] text-amber-800 dark:text-amber-300">
                                  {tpl(retour.cause === "declined" ? c.reopened_declined : c.reopened_cancelled, { unit: unitName(retour.unitId ?? "") })}
                                </span>
                              )}
                            </span>
                            {chevron(active)}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section aria-labelledby="besoins-incidents" className="border-t border-line">
                <div className={groupHead}>
                  <h3 id="besoins-incidents" className="surtitre">{c.grp_incidents}</h3>
                  <span className="font-mono text-[11px] tabular-nums text-fg-3">{activeIncidents.length}</span>
                </div>
                {activeIncidents.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-fg-3">{c.no_incidents}</p>
                ) : (
                  <ul>
                    {activeIncidents.map((i) => {
                      const active = sel?.kind === "incident" && sel.id === i.id;
                      const sev = sevBadge(i.sev, t);
                      const n = engagedOn(i.id);
                      return (
                        <li key={i.id} className="border-b border-line/60 last:border-b-0">
                          <button type="button" aria-pressed={active} onClick={() => pick({ kind: "incident", id: i.id })} className={rowCls(active)}>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className={`font-mono text-[11px] ${sub(active)}`}>{i.id}</span>
                                <Badge type={sev.type} label={sev.label} />
                              </span>
                              <span dir="auto" className="mt-1 block text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{i.titre}</span>
                              <span className={`mt-1 block text-xs ${sub(active)}`}>
                                {n > 0 ? <Pill tone="blue" size="sm" label={tpl(c.engaged_count, { n: f.n(n) })} /> : c.none_engaged}
                              </span>
                            </span>
                            {chevron(active)}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Ce qui est sorti de la file : servi par une unité, ou annulé. Replié par défaut. */}
              {closed.length > 0 && (
                <section aria-labelledby="besoins-sortis" className="border-t border-line">
                  <details className="group">
                    <summary className={`${groupHead} cursor-pointer list-none max-lg:min-h-[44px] [&::-webkit-details-marker]:hidden`}>
                      <span className="flex items-center gap-1.5">
                        <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.4} className="shrink-0 text-fg-3 transition-transform group-open:rotate-90 motion-reduce:transition-none rtl:rotate-180 rtl:group-open:rotate-90" />
                        <h3 id="besoins-sortis" className="surtitre">{c.grp_closed}</h3>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-fg-3">{f.n(closed.length)}</span>
                    </summary>
                    <ul>
                      {closed.slice(0, CLOSED_SHOWN).map((n) => (
                        <li key={n.id} className="border-b border-line/60 px-4 py-2.5 last:border-b-0">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono text-[11px] text-fg-3">{n.id}</span>
                            <Pill
                              tone={n.status === "served" ? "green" : "gray"}
                              size="sm"
                              label={n.status === "served" ? tpl(c.closed_served, { unit: n.served?.unitName || n.served?.unitId || "" }) : c.closed_cancelled}
                            />
                          </span>
                          <span dir="auto" className="mt-1 block text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{n.label}</span>
                          {n.status === "cancelled" && n.cancelNote && (
                            <span dir="auto" className="mt-0.5 block text-xs text-fg-3 [text-align:match-parent]">{n.cancelNote}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                </section>
              )}
            </div>
          </Panel>

          {/* Côté moyens : ce qui est disponible pour le besoin choisi. */}
          <div ref={moyens} className="flex min-w-0 scroll-mt-3 flex-col gap-4">
            {/* Le besoin choisi : d'où il vient, et l'annuler s'il n'a plus d'objet. */}
            {selNeed && (
              <div className="carte flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-xs text-fg-2">{selNeed.id}</span>
                    <Pill tone={URGENCY[selNeed.urgency]} label={m.dispatch[URGENCY_KEY[selNeed.urgency]]} />
                    <span className="text-xs text-fg-2">{c.kinds[selNeed.kind]}</span>
                  </div>
                  <p className="mt-1 text-xs text-fg-3">{tpl(c.need_meta, { by: selNeed.byName || selNeed.by, time: f.dayTime(selNeed.createdAt) })}</p>
                </div>
                {board?.canEdit && (
                  <button type="button" className="btn-discret w-full text-xs max-lg:min-h-[44px] sm:w-auto" onClick={() => setCancelling(selNeed)}>
                    {c.cancel_need}
                  </button>
                )}
              </div>
            )}
            <Panel
              title={m.dispatch.reco_title}
              subtitle={need ? <span dir="auto">{need.label}</span> : m.dispatch.select_need}
              actions={best ? <Pill tone="gold" label={m.dispatch.best} /> : undefined}
            >
              {!need ? (
                <EmptyState label={m.dispatch.select_need} />
              ) : !best ? (
                <EmptyState label={c.reco_none} />
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 dir="auto" className="text-lg font-semibold tracking-tight text-fg">{best.unit.nom}</h3>
                        <Badge {...dispoBadge(best.unit.dispo, t)} />
                        {bestEngagement && stateOf(bestEngagement)}
                      </div>
                      <p dir="auto" className="mt-0.5 text-[13px] text-fg-2 [text-align:match-parent]">{best.unit.ville}</p>
                      {/* L'explication en clair : pourquoi cette unité, avant les jauges. */}
                      <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-fg-2">
                        {tpl(c.reco_why, { eta: f.n(best.etaMin), m: f.n(best.capMatched), r: f.n(best.capRequired), p: f.pct(best.unit.readiness) })}
                      </p>
                    </div>
                    <div className="ms-auto shrink-0 text-end">
                      <div className="text-[28px] font-semibold leading-none tabular-nums text-fg">{best.score}</div>
                      <div className="mt-1 text-xs text-fg-3">{m.dispatch.score} · {c.score_max}</div>
                    </div>
                  </div>

                  <dl className="grid gap-x-8 gap-y-2.5 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-2">
                    {criteria.map((r) => (
                      <div key={r.label} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_4.5rem] items-center gap-2 text-xs">
                        <dt className="truncate text-fg-2">{r.label}</dt>
                        <dd><ScoreBar value={r.v} label={tpl(c.crit_score, { label: r.label })} /></dd>
                        <dd className="text-end tabular-nums text-fg">{r.extra}</dd>
                      </div>
                    ))}
                  </dl>

                  {requiredCaps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="me-1 text-xs text-fg-3">{m.dispatch.caps_required}</span>
                      {requiredCaps.map((cap) => {
                        const ok = best.matchedCaps.includes(cap);
                        return (
                          <span key={cap} className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-2 py-0.5 text-xs text-fg-2">
                            <Icon
                              path={ok ? UI_ICONS.check : UI_ICONS.close}
                              size={12}
                              strokeWidth={2.6}
                              className={ok ? "text-emerald-700 dark:text-emerald-400" : "text-fg-3"}
                            />
                            <span className="sr-only">{labelValue(t, ok ? c.cap_ok : c.cap_missing, c.caps[cap])}</span>
                            <span aria-hidden="true">{c.caps[cap]}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-line pt-3">
                    <p className="min-w-0 flex-1 basis-56 text-xs text-fg-3">{m.dispatch.reco_hint}</p>
                    {!bestEngagement && engageAllowed && (
                      <button className="btn-primaire w-full text-sm sm:w-auto" onClick={() => openConfirm(best, "reco")}>
                        <Icon path={UI_ICONS.check} size={15} strokeWidth={2.4} />
                        {c.apply_reco}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </Panel>

            <Panel
              title={m.dispatch.units_board}
              subtitle={c.ranked_hint}
              flush
              actions={
                <>
                  {isSim && <Pill tone="blue" label={m.dispatch.sim_active} />}
                  <button
                    type="button"
                    onClick={() => setSimOpen((v) => !v)}
                    aria-expanded={simOpen}
                    aria-controls="reglage-priorites"
                    title={c.weights_toggle}
                    className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors max-lg:min-h-[44px] ${
                      simOpen ? "border-accent bg-accent/10 text-accent" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
                    }`}
                  >
                    <Icon path={UI_ICONS.sliders} size={14} />
                    {m.dispatch.sim}
                  </button>
                </>
              }
            >
              {/* Mode simulation « et si ? » — poids du score explorables */}
              {simOpen && (
                <div id="reglage-priorites" className="flex flex-col gap-3 border-b border-line bg-surface-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[13px] font-semibold text-fg">{m.dispatch.weights_title}</h3>
                      <p className="mt-0.5 text-xs text-fg-3">{m.dispatch.sim_hint}</p>
                    </div>
                    <button className="btn-discret shrink-0 text-xs max-lg:min-h-[44px]" onClick={() => setWeights(DEFAULT_WEIGHTS)} disabled={!isSim}>
                      <Icon path={UI_ICONS.refresh} size={13} />
                      {m.dispatch.sim_reset}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                    {WKEYS.map((k) => {
                      const label = { travel: m.dispatch.b_travel, capability: m.dispatch.b_cap, readiness: m.dispatch.b_readiness, availability: m.dispatch.b_avail }[k];
                      const share = Math.round((weights[k] / wSum) * 100);
                      return (
                        <div key={k} className="flex items-center gap-3">
                          <label htmlFor={`poids-${k}`} className="w-28 shrink-0 text-xs text-fg-2">{label}</label>
                          <input
                            id={`poids-${k}`}
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round(weights[k] * 100)}
                            onChange={(e) => setWeights((w) => ({ ...w, [k]: Number(e.target.value) / 100 }))}
                            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-accent-fill max-lg:h-6"
                          />
                          <span className="w-11 shrink-0 text-end font-mono text-xs font-semibold tabular-nums text-fg">{f.pct(share)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {suggestions.length === 0 ? (
                <div className="p-4">
                  <EmptyState label={need ? c.reco_none : m.dispatch.select_need} />
                </div>
              ) : (
                <ol>
                  {suggestions.map((s, i) => {
                    const eng = engagementFor(s.unit.id);
                    // Une seule commande par ligne, rendue seulement si elle existe :
                    // engager une unité libre, relever celle qu'on a engagée soi-même.
                    const action = eng ? (
                      canRelieve(eng) ? (
                        <button
                          className="btn-danger w-full px-3 py-1.5 text-xs max-lg:min-h-[44px] sm:w-auto"
                          aria-label={tpl(c.relieve_named, { nom: s.unit.nom })}
                          onClick={() => void relieveUnit(s.unit.id)}
                        >
                          {m.dispatch.relieve}
                        </button>
                      ) : null
                    ) : !s.excluded && engageAllowed ? (
                      <button
                        className="btn-secondaire w-full px-3 py-1.5 text-xs sm:w-auto"
                        aria-label={tpl(c.engage_named, { nom: s.unit.nom })}
                        onClick={() => openConfirm(s, "manual")}
                      >
                        {m.dispatch.engage}
                      </button>
                    ) : null;
                    return (
                      // Sous `sm`, la ligne se replie : identité + score sur la
                      // première ligne, action sur la seconde. Densité d'origine ensuite.
                      <li key={s.unit.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-4 py-3 last:border-b-0 sm:flex-nowrap">
                        <span className="w-5 shrink-0 text-center font-mono text-xs tabular-nums text-fg-3">
                          <span aria-hidden="true">{i + 1}</span>
                          <span className="sr-only">{tpl(c.rank, { n: i + 1 })}</span>
                        </span>
                        <div className="min-w-0 flex-1 basis-40">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span dir="auto" className={`truncate text-sm font-semibold ${s.excluded ? "text-fg-2" : "text-fg"}`}>{s.unit.nom}</span>
                            {!s.excluded && best?.unit.id === s.unit.id && <Pill tone="gold" label={m.dispatch.best} />}
                            {eng && stateOf(eng)}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-3">
                            <span dir="auto">{s.unit.ville}</span>
                            <Badge {...dispoBadge(s.unit.dispo, t)} />
                            {/* Les colonnes ETA et correspondance n'existent pas sous
                                `sm`/`md` : on replie leur valeur ici pour ne rien perdre. */}
                            {!s.excluded && (
                              <>
                                <span className="tabular-nums sm:hidden">{labelValue(t, m.dispatch.eta, duree(s.etaMin))}</span>
                                <span className="tabular-nums md:hidden">{labelValue(t, m.dispatch.match, ratio(s.capMatched, s.capRequired))}</span>
                              </>
                            )}
                            {s.excluded && <Pill tone="gray" label={`${m.dispatch.excluded} · ${s.exclusionReason}`} />}
                          </div>
                        </div>
                        {!s.excluded && (
                          <>
                            <div className="hidden w-16 shrink-0 text-center sm:block">
                              <div className="font-mono text-sm font-semibold tabular-nums text-fg">{f.n(s.etaMin)}</div>
                              <div className="text-[11px] text-fg-3">{m.dispatch.eta} · {m.dispatch.min}</div>
                            </div>
                            <div className="hidden w-20 shrink-0 text-center md:block">
                              <div className="text-sm font-semibold tabular-nums text-fg">{ratio(s.capMatched, s.capRequired)}</div>
                              <div className="text-[11px] text-fg-3">{m.dispatch.match}</div>
                            </div>
                            <div className="w-24 shrink-0">
                              <div className="mb-1 flex items-center justify-between">
                                <span className="text-[11px] text-fg-3">{m.dispatch.score}</span>
                                <span className="font-mono text-xs font-semibold tabular-nums text-fg">{s.score}</span>
                              </div>
                              <ScoreBar value={s.score} />
                            </div>
                          </>
                        )}
                        {/* La colonne d'action garde sa largeur au bureau, vide ou non : les jauges restent alignées. */}
                        <div className={`shrink-0 sm:w-24 sm:text-end ${action ? "w-full" : "max-sm:hidden"}`}>{action}</div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>
          </div>
        </div>
      )}

      {view === "engaged" && (
        <>
          {engagements.length === 0 && <EmptyState carte label={tpl(c.eng_empty, { view: c.view_desk })} />}

          {/* Tableau : à partir de md, la densité des colonnes redevient lisible. */}
          {engagements.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.view_engaged} headers={[m.common.unit, c.col_incident, c.col_state, m.dispatch.eta, c.col_issued, c.col_reason, m.common.actions]}>
                {engagements.map((e) => (
                  <tr key={e.id} className={TR}>
                    <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{unitName(e.unitId)}</td>
                    <td className={TD}>
                      <span className="font-mono text-xs text-fg-2">{e.incidentId}</span>
                      <span dir="auto" className="block max-w-[260px] truncate text-xs text-fg-3 [text-align:match-parent]">{incidentTitle(e.incidentId)}</span>
                    </td>
                    <td className={TD}>{stateOf(e)}</td>
                    <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{e.etaMin === undefined ? "—" : duree(e.etaMin)}</td>
                    <td className={TD_MONO}>{e.time}</td>
                    <td dir="auto" className={`${TD_MUTED} max-w-[320px] [text-align:match-parent]`}>{e.reason}</td>
                    <td className={TD}>
                      {canRelieve(e) ? (
                        <button className="btn-danger px-3 py-1.5 text-xs max-lg:min-h-[44px]" aria-label={tpl(c.relieve_named, { nom: unitName(e.unitId) })} onClick={() => void relieveUnit(e.unitId)}>
                          {m.dispatch.relieve}
                        </button>
                      ) : (
                        <span className="text-xs text-fg-3">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          {/* Sous md : une carte par engagement — mêmes données que le tableau. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {engagements.map((e) => (
              <li key={e.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{unitName(e.unitId)}</div>
                    <div className="font-mono text-xs text-fg-2">{e.incidentId}</div>
                  </div>
                  <span className="shrink-0">{stateOf(e)}</span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                  <Champ label={m.dispatch.eta} value={e.etaMin === undefined ? "—" : duree(e.etaMin)} chiffres />
                  <Champ label={c.col_issued} value={e.time} chiffres />
                  <Champ label={c.col_reason} value={e.reason} wide donnee />
                </dl>
                {canRelieve(e) && (
                  <button className="btn-danger min-h-[44px] w-full text-sm" aria-label={tpl(c.relieve_named, { nom: unitName(e.unitId) })} onClick={() => void relieveUnit(e.unitId)}>
                    {m.dispatch.relieve}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {view === "moves" && (
        <>
          {movements.length === 0 && <EmptyState carte label={m.dispatch.mv_empty} />}

          {/* Tableau : à partir de md, la densité de 8 colonnes redevient lisible. */}
          {movements.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.view_moves} headers={[m.common.ref, m.dispatch.mv_mission, m.dispatch.mv_vehicles, m.dispatch.mv_dest, m.dispatch.mv_cargo, m.dispatch.mv_progress, m.dispatch.eta, m.dispatch.mv_delay]}>
                {movements.map((mv) => (
                  <tr key={mv.id} className={TR}>
                    <td className={TD_MONO}>{mv.id}</td>
                    <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{mv.mission}</td>
                    <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{mv.vehicles}</td>
                    <td className={TD_MUTED}><Trajet de={mv.origin} vers={mv.destination} /></td>
                    <td dir="auto" className={`${TD_MUTED} [text-align:match-parent]`}>{mv.cargo}</td>
                    <td className={TD}>
                      <div className="flex items-center gap-2">
                        <div className="w-20"><ProgressBar value={mv.progress} fill="bg-accent-fill" /></div>
                        <span className="font-mono text-xs tabular-nums text-fg-2">{f.pct(mv.progress)}</span>
                      </div>
                    </td>
                    <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{duree(mv.etaMin)}</td>
                    <td className={TD}><Ponctualite retard={mv.delayMin} /></td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          {/* Sous md : une carte par mouvement — mêmes données que le tableau. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {movements.map((mv) => (
              <li key={mv.id} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs text-fg-2">{mv.id}</div>
                    <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{mv.mission}</div>
                  </div>
                  <div className="shrink-0"><Ponctualite retard={mv.delayMin} /></div>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                  <Champ label={m.dispatch.mv_vehicles} value={mv.vehicles} donnee />
                  <Champ label={m.dispatch.eta} value={duree(mv.etaMin)} chiffres />
                  <div className="col-span-2 min-w-0">
                    <dt className="text-[11px] text-fg-3">{m.dispatch.mv_dest}</dt>
                    <dd className="text-fg"><Trajet de={mv.origin} vers={mv.destination} /></dd>
                  </div>
                  <Champ label={m.dispatch.mv_cargo} value={mv.cargo} wide donnee />
                </dl>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-fg-3">
                    <span>{m.dispatch.mv_progress}</span>
                    <span className="font-mono tabular-nums text-fg-2">{f.pct(mv.progress)}</span>
                  </div>
                  <ProgressBar value={mv.progress} fill="bg-accent-fill" />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Confirmation d'engagement */}
      <Modal open={!!confirm} title={m.dispatch.confirm_engage} onClose={() => setConfirm(null)} size="sm">
        {confirm && (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-line bg-surface-2 p-3">
              <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{confirm.s.unit.nom}</div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-fg-2">
                <Icon path={UI_ICONS.arrowLeft} size={12} strokeWidth={2.2} className="shrink-0 rotate-180 text-fg-3 rtl:rotate-0" />
                <span className="font-mono">{selectedIncidentId}</span>
                <span dir="auto" className="min-w-0 truncate text-fg-3">{incidentTitle(selectedIncidentId)}</span>
              </div>
              {confirm.queueId && need && (
                <p dir="auto" className="mt-1 text-xs text-fg-2 [text-align:match-parent]">
                  <span className="font-mono text-fg-3">{confirm.queueId}</span> · {need.label}
                </p>
              )}
              <div className="mt-2 text-xs tabular-nums text-fg-2">
                {labelValue(t, m.dispatch.eta, duree(confirm.s.etaMin))} · {labelValue(t, m.dispatch.score, tpl(m.operations.evolution.score, { n: f.n(confirm.s.score) }))}
              </div>
            </div>
            <div>
              <label htmlFor="motif-engagement" className="mb-1 block text-xs font-medium text-fg-2">{m.dispatch.reason}</label>
              {/* 16 px sur mobile : sous ce seuil iOS zoome au focus et décale la page. */}
              <textarea id="motif-engagement" dir="auto" className="input-champ text-base md:text-sm" rows={3} maxLength={NEED_LIMITS.note} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={m.dispatch.reason_ph} autoFocus />
            </div>
            <p className="text-xs text-fg-3">{m.dispatch.audit_note}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setConfirm(null)}>{t.cancel}</button>
              <button className="btn-primaire text-sm" onClick={doEngage} disabled={!reason.trim() || !selectedIncidentId}>{m.dispatch.confirm}</button>
            </div>
          </div>
        )}
      </Modal>

      <NewNeedModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        defaultIncident={selectedIncidentId}
        onCreated={(id, incidentId) => pick({ kind: "queue", id, incidentId })}
      />
      <CancelNeedModal need={cancelling} onClose={() => setCancelling(null)} />
    </div>
  );
}

/** Origine → destination. La flèche est une icône : elle se retourne en arabe, un caractère « → » non. */
function Trajet({ de, vers }: { de: string; vers: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span dir="auto">{de}</span>
      <Icon path={UI_ICONS.arrowLeft} size={12} strokeWidth={2.2} className="shrink-0 rotate-180 text-fg-3 rtl:rotate-0" />
      <span dir="auto">{vers}</span>
    </span>
  );
}

/** À l'heure ou en retard : la pastille le dit, la couleur ne fait que l'appuyer. */
function Ponctualite({ retard }: { retard: number }) {
  const m = useModules();
  return retard > 0 ? (
    <Pill tone="red" label={`${m.dispatch.mv_delay} ${tpl(m.conduite.dispatch.delay_min, { n: retard })}`} />
  ) : (
    <Pill tone="green" label={m.dispatch.mv_ontime} />
  );
}
