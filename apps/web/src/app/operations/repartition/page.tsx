"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useAssigner } from "@/lib/useAssigner";
import { useArgos, useModules, useDict, type Engagement } from "@/lib/store";
import { closedNeeds, lastReopen, outcomeOf, queueOf, type QueueItem } from "@/lib/data/dispatch";
import { recommend, needFromIncident, capsForNeed, requiredCapsOf, DEFAULT_WEIGHTS, type Need, type Suggestion, type Weights } from "@/lib/reco";
import { useScope } from "@/components/operations/useFollowed";
import { SideMark } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TR, TD, TD_MUTED, TD_MONO, TD_STRONG } from "@/components/ui/Table";
import { EmptyState } from "@/components/ui/EmptyState";
import { dispoBadge, dispoLabel, sevBadge } from "@/lib/helpers";
import { unitCounts } from "@/lib/units";
import { isActiveIncident } from "@/lib/derive";
import { commitmentsOf, pendingImpediment, saidOf, onSiteOf, unitsInPlace, unitsOn, type Commitment } from "@/lib/engagements";
import { incidentHref } from "@/lib/nav";
import { mayTakeFrom } from "@/lib/command";
import { groupByAssigner, isRequested, sideOfRole, sideOfUnit } from "@/lib/sides";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { NewNeedModal } from "./_parts/NewNeedModal";
import { EngageModal } from "./_parts/EngageModal";
import { failureText } from "./_parts/failure";
import { MovesView } from "./_parts/MovesView";
import { useDuration } from "./_parts/MovementParts";
import { EventTime } from "@/components/ui/EventTime";
import { NeedGestures } from "@/components/demandes/NeedGestures";
import { NeedPath } from "@/components/demandes/NeedPath";
import { OrderGestures } from "@/components/ordres/OrderGestures";
import { OrderNews } from "@/components/ordres/OrderNews";
import { OUTCOME_TONE, URGENCY_TONE } from "@/components/demandes/tones";

type View = "desk" | "engaged" | "moves";
/** Le besoin choisi. Une demande garde son incident : soldée, elle quitte la file et la sélection retombe sur lui. */
type Sel = { kind: "incident"; id: string } | { kind: "queue"; id: string; incidentId: string };

/** Les vues que l'adresse sait ouvrir. */
const VIEW_IN: Record<string, View> = { engagements: "engaged", mouvements: "moves" };
/** Besoins sortis de la file montrés au plus : les plus récents. */
const CLOSED_SHOWN = 20;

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
 * Une unité est engagée par la fiche de l'incident qui la nomme ou par une
 * mission « ordre » (`/missions`) : engager l'émet, relever l'annule (émetteur
 * seul) ; un rattachement se change sur la fiche. La file mêle deux sources : les besoins
 * tenus par le serveur (`/dispatch/needs`, ADR 0024), qu'on inscrit, qu'on
 * sert en engageant une unité (le serveur émet l'ordre) ou qu'on annule ; et
 * les demandes de moyens du terrain, soldées par leur boucle (destinataire
 * seul). Rien n'est gardé dans le navigateur seul.
 *
 * Chaque côté affecte ses unités (ADR 0041) : le COIA et le PC FAR les
 * militaires, le PC opérationnel les civiles. Un besoin dit à qui il s'adresse,
 * et le bureau ne classe pour lui que les unités de ce côté-là.
 *
 * Le bureau met face à face ce qui DEMANDE (à gauche : demandes de moyens,
 * incidents actifs) et ce qui est DISPONIBLE (à droite : les unités classées
 * pour le besoin choisi, la meilleure expliquée). Les engagements en cours et
 * les mouvements de transport ont chacun leur vue.
 */
export default function RepartitionPage() {
  // `useSearchParams` demande une frontière de chargement.
  return (
    <Suspense fallback={null}>
      <RepartitionDesk />
    </Suspense>
  );
}

function RepartitionDesk() {
  const units = useArgos((s) => s.units);
  const role = useArgos((s) => s.role);
  const m = useModules();
  const c = m.conduite.dispatch;
  const d = m.demandes;
  const t = useDict();
  const f = useFormat();
  const duree = useDuration();
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const movements = useArgos((s) => s.transportBoard?.movements ?? s.movements);
  const loadTransport = useArgos((s) => s.loadTransport);
  const board = useArgos((s) => s.dispatchBoard);
  const boardStatus = useArgos((s) => s.dispatchStatus);
  const loadDispatch = useArgos((s) => s.loadDispatch);
  const permissions = useArgos((s) => s.permissions);
  const serveNeed = useArgos((s) => s.serveNeed);
  const forwardNeed = useArgos((s) => s.forwardNeed);
  const settleNeed = useArgos((s) => s.settleNeed);
  const cancelNeed = useArgos((s) => s.cancelNeed);
  const senders = useMemo(() => ({ forward: forwardNeed, settle: settleNeed, refuse: cancelNeed }), [forwardNeed, settleNeed, cancelNeed]);
  // La file se lit à l'arrivée sur l'écran, puis à chaque changement de droits ;
  // le flux temps réel la relit ensuite quand un autre poste y touche.
  useEffect(() => {
    void loadDispatch();
    void loadTransport();
  }, [loadDispatch, loadTransport, permissions]);
  /**
   * Les demandes des entités (hôpital saturé, abri à court d'eau) et les
   * besoins inscrits par la conduite arrivent au MÊME endroit : une seule
   * file, tenue par le serveur.
   */
  // `?besoin=REQ-…` : une alerte mène droit à la demande, même d'une autre opération que celle qu'on suit.
  const params = useSearchParams();
  const asked = params.get("besoin");
  const scope = useScope(board?.needs.find((n) => n.id === asked)?.incidentId);
  const needs = useMemo(() => (board?.needs ?? []).filter((n) => !scope || n.incidentId === scope), [board, scope]);
  const queue = useMemo(() => queueOf(needs, incidents), [needs, incidents]);
  const closed = useMemo(() => closedNeeds(needs), [needs]);
  const engageUnit = useArgos((s) => s.engageUnit);
  const showToast = useArgos((s) => s.showToast);

  const [view, setView] = useState<View>(VIEW_IN[params.get("vue") ?? ""] ?? "desk");
  const [newOpen, setNewOpen] = useState(false);
  const activeIncidents = useMemo(() => incidents.filter((i) => isActiveIncident(i) && (!scope || i.id === scope)), [incidents, scope]);

  // Le choix de l'opérateur, puis le besoin RÉELLEMENT traité : tant que rien
  // n'est choisi (ou que le besoin choisi a disparu — demande soldée, incident
  // clos), le bureau retombe sur un besoin vivant au lieu de rester vide.
  // `?incident=INC-…` : la fiche d'une opération mène droit à ses renforts.
  const about = params.get("incident");
  const vue = params.get("vue");
  // `?vue=mouvements&mouvement=TR-…` : une alerte mène droit au convoi.
  const convoy = params.get("mouvement");
  useEffect(() => {
    if (convoy) setView("moves");
  }, [convoy]);
  const [picked, setPicked] = useState<Sel | null>(null);
  useEffect(() => {
    if (!about || asked) return;
    setPicked({ kind: "incident", id: about });
    setView(VIEW_IN[vue ?? ""] ?? "desk");
  }, [about, asked, vue]);
  useEffect(() => {
    if (!asked) return;
    setPicked({ kind: "queue", id: asked, incidentId: "" });
    setView("desk");
  }, [asked]);
  const sel: Sel | null = useMemo(() => {
    const isActive = (id: string) => activeIncidents.some((i) => i.id === id);
    if (picked?.kind === "queue") {
      const q = queue.find((x) => x.id === picked.id);
      if (q) return { kind: "queue", id: q.id, incidentId: q.incidentId };
      // Soldée ou refusée : le bureau retombe sur son incident.
      const from = picked.incidentId || (board?.needs.find((n) => n.id === picked.id)?.incidentId ?? "");
      if (isActive(from)) return { kind: "incident", id: from };
    } else if (picked && isActive(picked.id)) return picked;
    return activeIncidents[0] ? { kind: "incident", id: activeIncidents[0].id } : null;
  }, [picked, activeIncidents, queue, board]);

  // état de la modale de confirmation
  const [confirm, setConfirm] = useState<null | { s: Suggestion; reason: string; queueId?: string }>(null);

  // mode simulation « et si ? » : poids du score explorables (§6.17)
  const [simOpen, setSimOpen] = useState(false);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const isSim = WKEYS.some((k) => Math.abs(weights[k] - DEFAULT_WEIGHTS[k]) > 0.001);
  const wSum = WKEYS.reduce((a, k) => a + weights[k], 0) || 1;

  // Le statut tenu par le serveur, pas les ordres ouverts : une unité déployée
  // sans ordre suivi ici n'est pas disponible pour autant.
  // Qui affecte des unités compte les siennes : celles de son côté, et de sa région pour la Place d'Armes.
  const { holds: mayAssign, sides, assigns } = useAssigner();
  const statut = useMemo(() => unitCounts(mayAssign ? units.filter(assigns) : units), [mayAssign, units, assigns]);
  const commitments = useMemo(() => commitmentsOf(incidents, engagements), [incidents, engagements]);
  const engagedHere = commitments.filter((x) => !scope || x.incidentIds.includes(scope));
  const engagedIds = useMemo(() => new Set(commitments.map((x) => x.unitId)), [commitments]);

  const need: Need | null = useMemo(() => {
    if (!sel) return null;
    if (sel.kind === "incident") {
      const inc = incidents.find((i) => i.id === sel.id);
      return inc ? needFromIncident(inc) : null;
    }
    const q = queue.find((x) => x.id === sel.id);
    return q ? { target: q.target, type: q.type, label: q.label, caps: capsForNeed(q.kind, q.type) } : null;
  }, [sel, incidents, queue]);

  const selectedIncidentId = !sel ? "" : sel.kind === "incident" ? sel.id : sel.incidentId;
  // Le besoin de la file choisi (pas une demande du terrain) : il se sert par le serveur.
  const selNeed = sel?.kind === "queue" ? (board?.needs.find((n) => n.id === sel.id && n.status === "open") ?? null) : null;
  const engageAllowed = mayAssign && (!selNeed || selNeed.canServe);
  const mayEngage = (u: { corps?: string; region?: string }) => engageAllowed && assigns(u);

  // Un besoin ne se sert qu'avec les unités du côté à qui il s'adresse.
  const candidates = useMemo(
    () => unitsInPlace(units.filter((u) => !selNeed || sideOfUnit(u) === selNeed.to), incidents, engagements),
    [selNeed, units, incidents, engagements],
  );
  const suggestions = useMemo(
    () => (need ? recommend(need, candidates, { engagedUnitIds: engagedIds, weights }) : []),
    [need, candidates, engagedIds, weights],
  );
  // La recommandation cherche un RENFORT : une unité qui sert déjà l'opération n'en est pas un, une tâche lui suffit.
  const already = useMemo(() => {
    const inc = incidents.find((i) => i.id === selectedIncidentId);
    return new Set(inc ? unitsOn(inc, engagements) : []);
  }, [selectedIncidentId, incidents, engagements]);
  // Classées selon qui les affecte, celles qui servent déjà ici à la fin : la meilleure option ouvre la liste.
  const groups = useMemo(() => groupByAssigner(suggestions, { role, holds: mayAssign, assigns }, already), [suggestions, role, mayAssign, assigns, already]);
  const best = groups.flatMap((g) => g.list).find((s) => !s.excluded && s.capMatched > 0 && !already.has(s.unit.id));
  /** Pourquoi ce compte n'engage pas cette unité : elle relève de l'autre côté, ou d'une autre région. */
  const notMine = (u: { corps?: string; region?: string }) => {
    if (!mayAssign || assigns(u)) return null;
    const side = sideOfUnit(u);
    return sides.includes(side) ? m.moyens.assign.region : m.moyens.assign[side];
  };
  const engageWord = (u: { corps?: string }) => (isRequested(u) ? m.moyens.request.ask : m.dispatch.engage);

  // Sous xl le bureau s'empile : choisir un besoin amène les unités sous les
  // yeux, sinon rien ne semble se passer tant qu'on n'a pas fait défiler.
  const moyens = useRef<HTMLDivElement>(null);
  const montreMoyens = () => {
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 1279px)").matches) return;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    moyens.current?.scrollIntoView({ behavior: calme ? "auto" : "smooth", block: "start" });
  };
  const pick = (next: Sel) => {
    setPicked(next);
    montreMoyens();
  };
  // Venu d'une alerte : la demande se montre dès que la file l'a, une seule fois.
  const montre = useRef<string | null>(null);
  useEffect(() => {
    if (!asked || selNeed?.id !== asked || montre.current === asked) return;
    montre.current = asked;
    montreMoyens();
  }, [asked, selNeed?.id]);

  // Engager pour un besoin de la file le solde ensuite (demandes de moyens réelles).
  const openConfirm = (s: Suggestion, via: "manual" | "reco", queueId: string | undefined = sel?.kind === "queue" ? sel.id : undefined) => {
    setConfirm({ s, reason: via === "reco" ? tpl(c.reco_reason, { score: s.score, eta: duree(s.etaMin) }) : "", queueId });
  };
  const doEngage = (reason: string) => {
    if (!confirm || !reason || !selectedIncidentId) return;
    const { s: sug, queueId } = confirm;
    const incidentId = selectedIncidentId;
    setConfirm(null);
    // Un besoin de la file : le serveur émet l'ordre et sort le besoin de la file, ensemble.
    const servi = queueId ? board?.needs.find((n) => n.id === queueId) : undefined;
    if (servi) {
      const etaMin = Math.min(MAX_ETA_MIN, Math.max(0, Math.round(sug.etaMin)));
      void serveNeed(servi.id, { unitId: sug.unit.id, reason, etaMin }).then((r) => {
        showToast(r.ok ? tpl(c.need_served, { unit: sug.unit.nom, id: servi.id }) : failureText(r.reason, c));
      });
      return;
    }
    void engageUnit(sug.unit.id, incidentId, reason, sug.etaMin).then((ok) => {
      if (!ok) return;
      showToast(tpl(isRequested(sug.unit) ? m.moyens.request.asked_toast : c.engaged_toast, { unit: sug.unit.nom, incident: incidentId }));
    });
  };

  const engagementFor = (unitId: string) => engagements.find((e) => e.unitId === unitId);
  const commitmentFor = (unitId: string) => commitments.find((x) => x.unitId === unitId);
  /** D'où part cette unité : l'opération où elle est arrivée, sinon sa garnison. */
  const whereabouts = (u: { id: string; ville: string }) => {
    const from = onSiteOf(u.id, engagements);
    return from ? tpl(c.on_incident, { ids: from }) : u.ville;
  };
  /** Où sert déjà cette unité, hors de l'incident choisi : la prendre l'en retire. */
  const elsewhere = (unitId: string) => (commitmentFor(unitId)?.incidentIds ?? []).filter((id) => id !== selectedIncidentId);
  // Une unité tenue par un ordre change d'incident si ce compte tranche sur lui : le serveur le dit.
  const mayTake = (s: Suggestion) => {
    const eng = engagementFor(s.unit.id);
    return !!eng && eng.incidentId !== selectedIncidentId && !!eng.mission?.gestures.includes("take") && !s.excluded && mayEngage(s.unit);
  };
  // Nommée ailleurs par une fiche, sans ordre : le serveur demande qui dispose d'elle là-bas.
  const movable = (unitId: string) => elsewhere(unitId).every((id) => mayTakeFrom(role, incidents.find((i) => i.id === id)));
  const requiredCaps = need ? requiredCapsOf(need) : [];
  const moving = movements.filter((x) => !scope || x.incidentId === scope);
  const movingCount = moving.filter((x) => x.status === "en_route").length;
  const openMoves = moving.filter((x) => x.status === "en_route" || x.status === "planned").length;
  // Une unité que ce compte ne voit pas n'a pas de nom ici : on dit seulement qu'elle est militaire.
  const unitName = (id: string) => units.find((u) => u.id === id)?.nom ?? (id || m.moyens.hidden_unit);
  const incidentTitle = (id: string) => incidents.find((i) => i.id === id)?.titre ?? "";
  // Un empêchement passe avant tout ; une fois en route, le dernier jalon dit où elle en est.
  const stateOf = (eng: Engagement) => {
    if (eng.mission && pendingImpediment(eng.mission)) return <Pill tone="red" label={c.st_blocked} />;
    if (eng.mission?.milestones.some((x) => x.key === "on_site")) return <Pill tone="green" label={c.st_on_site} />;
    return <Pill tone={ENG_STATE[eng.state].tone} label={c[ENG_STATE[eng.state].key]} />;
  };

  const ratio = (a: number, b: number) => tpl(c.ratio, { a: f.n(a), b: f.n(b) });
  // La mesure écrite à côté de chaque jauge : la jauge dit la note du critère,
  // le texte dit la grandeur dont elle vient.
  const criteria: { label: string; v: number; extra: ReactNode }[] = best
    ? [
        { label: m.dispatch.b_travel, v: best.breakdown.travel, extra: duree(best.etaMin) },
        { label: m.dispatch.b_cap, v: best.breakdown.capability, extra: ratio(best.capMatched, best.capRequired) },
        { label: m.dispatch.b_readiness, v: best.breakdown.readiness, extra: f.pct(best.unit.readiness) },
        { label: m.dispatch.b_avail, v: best.breakdown.availability, extra: dispoLabel(best.unit.dispo, t) },
      ]
    : [];
  const bestEngagement = best ? engagementFor(best.unit.id) : undefined;
  const bestCommitment = best ? commitmentFor(best.unit.id) : undefined;
  // L'ordre ouvert dit où en est l'unité ; sans ordre, la fiche d'incident dit où elle sert.
  const commitmentPill = (x: Commitment) => (x.order ? stateOf(x.order) : <Pill tone="blue" label={tpl(c.on_incident, { ids: x.incidentIds.join(", ") })} />);

  const rowBase = "group flex w-full items-start gap-3 border-s-2 px-4 py-2.5 text-start transition-colors max-lg:min-h-[44px]";
  const rowCls = (active: boolean) => `${rowBase} ${active ? "border-accent bg-accent/5" : "border-transparent hover:bg-surface-2"}`;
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
        <StatTile label={m.dispatch.strip_available} value={statut.ready} sub={statut.standby > 0 ? `${t.u_standby} ${f.n(statut.standby)}` : undefined} icon={NAV_ICONS.res} tint="green" />
        <StatTile label={m.dispatch.strip_units} value={scope ? engagedHere.length : statut.deployed} icon={KPI_ICONS.units} tint="blue" />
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
            { value: "engaged", label: c.view_engaged, count: engagedHere.length },
            { value: "moves", label: c.view_moves, count: openMoves },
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
                      const besoin = board?.needs.find((n) => n.id === q.id);
                      const retour = besoin ? lastReopen(besoin) : null;
                      return (
                        <li key={q.id} className="border-b border-line/60 last:border-b-0">
                          <button type="button" aria-pressed={active} onClick={() => pick({ kind: "queue", id: q.id, incidentId: q.incidentId })} className={rowCls(active)}>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <Pill tone={URGENCY_TONE[q.urgency]} label={d.urgency[q.urgency]} />
                                <span className="text-xs text-fg-2">{d.kind[q.kind]}</span>
                                {!q.mine && <Pill tone="gray" size="sm" label={d.level[q.level]} />}
                                {q.mine && q.from !== sideOfRole(role) && <Pill tone="gold" size="sm" label={q.from === "civil" ? m.moyens.request.from_civil : m.moyens.request.from_military} />}
                                {q.late && <Pill tone="amber" size="sm" label={c.late} />}
                              </span>
                              <span dir="auto" className="mt-1 block text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{q.label}</span>
                              <span className={`mt-0.5 block text-[11px] ${sub(active)}`}>
                                <span className="font-mono">{q.id}</span>
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono">{q.incidentId}</span>
                              </span>
                              {q.entity && (
                                <span className={`mt-0.5 block text-[11px] ${sub(active)}`}>
                                  <bdi>{tpl(c.asked_by, { entity: q.entity })}</bdi>
                                </span>
                              )}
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
                      const n = unitsOn(i, engagements).length;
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
                  <details className="group" open={closed.some((n) => n.id === asked) || undefined}>
                    <summary className={`${groupHead} cursor-pointer list-none max-lg:min-h-[44px] [&::-webkit-details-marker]:hidden`}>
                      <span className="flex items-center gap-1.5">
                        <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.4} className="shrink-0 text-fg-3 transition-transform group-open:rotate-90 motion-reduce:transition-none rtl:rotate-180 rtl:group-open:rotate-90" />
                        <h3 id="besoins-sortis" className="surtitre">{c.grp_closed}</h3>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-fg-3">{f.n(closed.length)}</span>
                    </summary>
                    <ul>
                      {closed.slice(0, CLOSED_SHOWN).map((n) => (
                        <li key={n.id} className={`border-b border-line/60 px-4 py-2.5 last:border-b-0 ${n.id === asked ? "bg-accent/5" : ""}`}>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-mono text-[11px] text-fg-3">{n.id}</span>
                            <Pill
                              tone={OUTCOME_TONE[outcomeOf(n)]}
                              size="sm"
                              label={n.status === "served" ? tpl(c.closed_served, { unit: n.served?.unitName || n.served?.unitId || m.moyens.hidden_unit }) : d.status[outcomeOf(n)]}
                            />
                          </span>
                          <span dir="auto" className="mt-1 block text-[13px] leading-snug text-fg-2 [text-align:match-parent]">{n.label}</span>
                          {(n.settleNote || n.cancelNote) && (
                            <span dir="auto" className="mt-0.5 block text-xs text-fg-3 [text-align:match-parent]">{n.settleNote || n.cancelNote}</span>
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
              <div className="carte flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono text-xs text-fg-2">{selNeed.id}</span>
                    <Pill tone={URGENCY_TONE[selNeed.urgency]} label={d.urgency[selNeed.urgency]} />
                    <span className="text-xs text-fg-2">{d.kind[selNeed.kind]}</span>
                    <span className="text-xs text-fg-3">{tpl(c.need_meta, { by: selNeed.byName || selNeed.by, time: f.when(selNeed.createdAt) })}</span>
                  </div>
                  <NeedPath need={selNeed} />
                </div>
                <NeedGestures key={selNeed.id} need={selNeed} send={senders} />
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
                        <SideMark side={sideOfUnit(best.unit)} />
                        <Badge {...dispoBadge(best.unit.dispo, t)} />
                        {bestCommitment && commitmentPill(bestCommitment)}
                      </div>
                      <p dir="auto" className="mt-0.5 text-[13px] text-fg-2 [text-align:match-parent]">{whereabouts(best.unit)}</p>
                      {/* L'explication en clair : pourquoi cette unité, avant les jauges. */}
                      <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-fg-2">
                        {tpl(c.reco_why, { eta: duree(best.etaMin), m: f.n(best.capMatched), r: f.n(best.capRequired), p: f.pct(best.unit.readiness) })}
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
                        <dt className="text-fg-2">{r.label}</dt>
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
                    <p className="min-w-0 flex-1 basis-56 text-xs text-fg-3">{!mayAssign ? m.moyens.assign.both : selNeed && !selNeed.canServe ? tpl(c.elsewhere, { at: d.at[selNeed.level] }) : (notMine(best.unit) ?? (isRequested(best.unit) ? m.moyens.request.ask_note : m.dispatch.reco_hint))}</p>
                    {(bestEngagement ? mayTake(best) : mayEngage(best.unit) && movable(best.unit.id)) && (
                      <button className="btn-primaire w-full text-sm sm:w-auto" onClick={() => openConfirm(best, "reco")}>
                        <Icon path={UI_ICONS.check} size={15} strokeWidth={2.4} />
                        {bestEngagement ? m.ordres.take : isRequested(best.unit) ? tpl(m.moyens.request.ask_named, { nom: best.unit.nom }) : c.apply_reco}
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
                groups.map((g) => (
                  <section key={g.key} aria-label={c.group[g.key]}>
                    {groups.length > 1 && (
                      <h3 className="flex flex-wrap items-baseline gap-x-2 border-b border-line/60 bg-surface-2 px-4 py-2 text-xs font-semibold text-fg-2">
                        {c.group[g.key]}
                        <span className="font-normal tabular-nums text-fg-3">{f.n(g.list.length)}</span>
                        {g.key === "serving" && <span className="font-normal text-fg-3">{c.serving_hint}</span>}
                      </h3>
                    )}
                    <ol>
                      {g.list.map((s, i) => {
                        const eng = engagementFor(s.unit.id);
                        const commitment = commitmentFor(s.unit.id);
                        // Déjà là : ni trajet ni note, elle n'est pas à envoyer.
                        const rated = !s.excluded && g.key !== "serving";
                        // Une seule commande par ligne, rendue seulement si elle existe :
                        // engager une unité libre, relever celle qu'on a engagée soi-même.
                        const action = eng ? (
                          mayTake(s) ? (
                            <button
                              className="btn-secondaire w-full px-3 py-1.5 text-xs max-lg:min-h-[44px] sm:w-auto"
                              aria-label={tpl(m.ordres.take_named, { unit: s.unit.nom })}
                              onClick={() => openConfirm(s, "manual")}
                            >
                              {m.ordres.take}
                            </button>
                          ) : eng.mission ? (
                            <OrderGestures mission={eng.mission} only={["decide", "cancel"]} className="sm:justify-end" />
                          ) : null
                        ) : !s.excluded && mayEngage(s.unit) && movable(s.unit.id) ? (
                          <button
                            className="btn-secondaire w-full px-3 py-1.5 text-xs sm:w-auto"
                            aria-label={tpl(isRequested(s.unit) ? m.moyens.request.ask_named : c.engage_named, { nom: s.unit.nom })}
                            onClick={() => openConfirm(s, "manual")}
                          >
                            {engageWord(s.unit)}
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
                                {commitment && commitmentPill(commitment)}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-3">
                                <span dir="auto">{whereabouts(s.unit)}</span>
                                <SideMark side={sideOfUnit(s.unit)} />
                                <Badge {...dispoBadge(s.unit.dispo, t)} />
                                {/* Les colonnes ETA et correspondance n'existent pas sous
                                    `sm`/`md` : on replie leur valeur ici pour ne rien perdre. */}
                                {rated && (
                                  <>
                                    <span className="tabular-nums sm:hidden">{labelValue(t, m.dispatch.eta, duree(s.etaMin))}</span>
                                    <span className="tabular-nums md:hidden">{labelValue(t, m.dispatch.match, ratio(s.capMatched, s.capRequired))}</span>
                                  </>
                                )}
                                {s.exclusion && <Pill tone="gray" label={`${m.dispatch.excluded} · ${s.exclusion === "undeclared" ? c.caps_undeclared : tpl(c.cap_required, { cap: c.caps[s.exclusion] })}`} />}
                              </div>
                            </div>
                            {rated && (
                              <>
                                <div className="hidden w-24 shrink-0 text-center sm:block">
                                  <div className="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">{duree(s.etaMin)}</div>
                                  <div className="text-[11px] text-fg-3">{m.dispatch.eta}</div>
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
                            <div className={`shrink-0 sm:w-32 sm:text-end ${action ? "w-full" : "max-sm:hidden"}`}>{action}</div>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                ))
              )}
            </Panel>
          </div>
        </div>
      )}

      {view === "engaged" && (
        <>
          {engagedHere.length === 0 && <EmptyState carte label={tpl(c.eng_empty, { view: c.view_desk })} />}

          {/* Tableau : à partir de md, la densité des colonnes redevient lisible. */}
          {engagedHere.length > 0 && (
            <div className="hidden md:block">
              <Table caption={c.view_engaged} headers={[m.common.unit, c.col_incident, c.col_state, m.dispatch.eta, c.col_issued, c.col_reason, m.common.actions]}>
                {engagedHere.map(({ unitId, incidentIds, order }) => (
                  <tr key={unitId} className={TR}>
                    <td dir="auto" className={`${TD_STRONG} [text-align:match-parent]`}>{unitName(unitId)}</td>
                    <td className={TD}>
                      <ul className="flex flex-col gap-1">
                        {incidentIds.map((id) => (
                          <li key={id}>
                            <Link href={incidentHref(id)} className="font-mono text-xs text-fg-2 hover:text-accent hover:underline">{id}</Link>
                            <span dir="auto" className="block max-w-[260px] truncate text-xs text-fg-3 [text-align:match-parent]">{incidentTitle(id)}</span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className={TD}>
                      <span className="flex max-w-[260px] flex-col items-start gap-1.5">
                        {order ? stateOf(order) : <Pill tone="blue" label={c.st_attached} />}
                        {order?.mission && <OrderNews mission={order.mission} />}
                      </span>
                    </td>
                    <td className={`${TD_MUTED} whitespace-nowrap tabular-nums`}>{order?.etaMin === undefined ? "—" : duree(order.etaMin)}</td>
                    <td className={TD_MONO}><EventTime stack at={order?.at} /></td>
                    <td dir="auto" className={`${TD_MUTED} max-w-[320px] [text-align:match-parent]`}>{order ? saidOf(order.reason, unitName(unitId)) : c.reason_attached}</td>
                    <td className={TD}>
                      {order?.mission?.gestures.length ? <OrderGestures mission={order.mission} /> : <span className="text-xs text-fg-3">—</span>}
                    </td>
                  </tr>
                ))}
              </Table>
            </div>
          )}

          {/* Sous md : une carte par unité — mêmes données que le tableau. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {engagedHere.map(({ unitId, incidentIds, order }) => (
              <li key={unitId} className="carte flex flex-col gap-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div dir="auto" className="text-sm font-semibold text-fg [text-align:match-parent]">{unitName(unitId)}</div>
                    <div className="flex flex-wrap gap-x-3">
                      {incidentIds.map((id) => (
                        <Link key={id} href={incidentHref(id)} className="flex min-h-[32px] items-center font-mono text-xs text-fg-2 hover:text-accent hover:underline">{id}</Link>
                      ))}
                    </div>
                  </div>
                  <span className="shrink-0">{order ? stateOf(order) : <Pill tone="blue" label={c.st_attached} />}</span>
                </div>
                {order && (
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[13px]">
                    <Champ label={m.dispatch.eta} value={order.etaMin === undefined ? "—" : duree(order.etaMin)} chiffres />
                    <Champ label={c.col_issued} value={f.when(order.at)} chiffres />
                    <Champ label={c.col_reason} value={saidOf(order.reason, unitName(unitId))} wide donnee />
                  </dl>
                )}
                {order?.mission && <OrderNews mission={order.mission} />}
                {order?.mission && <OrderGestures mission={order.mission} />}
              </li>
            ))}
          </ul>
        </>
      )}

      {view === "moves" && <MovesView scope={scope} defaultIncident={selectedIncidentId} asked={convoy} />}

      {confirm && (
        <EngageModal
          suggestion={confirm.s}
          incidentId={selectedIncidentId}
          leaving={elsewhere(confirm.s.unit.id)}
          need={confirm.queueId && need ? { id: confirm.queueId, label: need.label } : undefined}
          defaultReason={confirm.reason}
          onClose={() => setConfirm(null)}
          onEngage={doEngage}
        />
      )}

      <NewNeedModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        defaultIncident={selectedIncidentId}
        onCreated={(id, incidentId) => pick({ kind: "queue", id, incidentId })}
      />
    </div>
  );
}
