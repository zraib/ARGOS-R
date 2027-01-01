"use client";

// ============================================================================
// IRIS — la répartition : ce qui est demandé, et ce qui peut y répondre (ADR 0094)
//
// À gauche, les demandes : celles qui attendent ce compte, celles dont la
// réponse est en chemin, celles qu'un autre poste tient, et les opérations qu'on
// peut renforcer. À droite, pour celle qu'on a choisie, ce qui peut y répondre :
// une unité libre, le matériel d'un dépôt, un hôpital, un abri. Choisir mène à
// un ordre ou à un convoi, et la demande se suit jusqu'à l'arrivée.
//
// Chaque côté affecte ses moyens (ADR 0041) : le COIA et le PC FAR les
// militaires, le PC opérationnel les civils. Les unités engagées et les convois
// ont chacun leur vue.
// ============================================================================

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { NeedSenders } from "@/components/demandes/NeedGestures";
import { OperationHead } from "@/components/operations/OperationHead";
import { useScope } from "@/components/operations/useFollowed";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Segmented } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { REINFORCE, waysFor, type Way } from "@/lib/answers";
import { groupNeeds, type DispatchNeed } from "@/lib/data/dispatch";
import { isActiveIncident } from "@/lib/derive";
import { commitmentsOf } from "@/lib/engagements";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import type { Suggestion } from "@/lib/reco";
import { isRequested } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import { isOpen, type MovementDraft } from "@/lib/transport";
import type { Incident } from "@/lib/types";
import { unitCounts } from "@/lib/units";
import { useAccountSide } from "@/lib/useAccountSide";
import { useAssigner } from "@/lib/useAssigner";
import { EngagedView } from "./_parts/EngagedView";
import { MovementFormModal } from "./_parts/MovementFormModal";
import { MovesView } from "./_parts/MovesView";
import { NeedHead } from "./_parts/NeedHead";
import { NeedsList, type Picked } from "./_parts/NeedsList";
import { NewNeedModal } from "./_parts/NewNeedModal";
import { DepotWay, HospitalWay, ShelterWay } from "./_parts/PlacesWay";
import { UnitsWay } from "./_parts/UnitsWay";
import { failureText } from "./_parts/failure";

type View = "desk" | "engaged" | "convoys";
/** Les vues que l'adresse sait ouvrir. */
const VIEW_IN: Record<string, View> = { engagements: "engaged", mouvements: "convoys" };
/** Délai d'arrivée annoncé au plus (serveur : une semaine). */
const MAX_ETA_MIN = 7 * 24 * 60;
const WAY_ICON: Record<Way, string> = { unit: NAV_ICONS.res, depot: NAV_ICONS.dis, hospital: NAV_ICONS.hospitals, shelter: NAV_ICONS.shelters };
const NONE: DispatchNeed[] = [];

export default function RepartitionPage() {
  // `useSearchParams` demande une frontière de chargement.
  return (
    <Suspense fallback={null}>
      <RepartitionDesk />
    </Suspense>
  );
}

function RepartitionDesk() {
  const r = useModules().repartition;
  const c = useModules().conduite.dispatch;
  const { visible } = useModules().journal;
  // Un compte civil ne compte que ce qu'il voit : ses tuiles le disent.
  const seen = useAccountSide() === "civil" ? visible : undefined;
  const f = useFormat();
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const movements = useArgos((s) => s.movements);
  const board = useArgos((s) => s.dispatchBoard);
  const status = useArgos((s) => s.dispatchStatus);
  const mayConvoy = useArgos((s) => s.transportBoard?.canCreate ?? false);
  const permissions = useArgos((s) => s.permissions);
  const loadDispatch = useArgos((s) => s.loadDispatch);
  const loadTransport = useArgos((s) => s.loadTransport);
  const { holds, assigns } = useAssigner();
  // La file se lit à l'arrivée sur l'écran, puis à chaque changement de droits ;
  // le flux temps réel la relit ensuite quand un autre poste y touche.
  useEffect(() => {
    void loadDispatch();
    void loadTransport();
  }, [loadDispatch, loadTransport, permissions]);

  // `?besoin=REQ-…`, `?incident=INC-…`, `?vue=…`, `&mouvement=TR-…` : une alerte ou une fiche mène droit à la chose.
  const params = useSearchParams();
  const [asked, about, vue, convoy] = [params.get("besoin"), params.get("incident"), params.get("vue"), params.get("mouvement")];
  const all = board?.needs ?? NONE;
  const scope = useScope(all.find((n) => n.id === asked)?.incidentId);
  const groups = useMemo(() => groupNeeds(all.filter((n) => !scope || n.incidentId === scope)), [all, scope]);
  const active = useMemo(() => incidents.filter((i) => isActiveIncident(i) && (!scope || i.id === scope)), [incidents, scope]);
  const operations = holds || mayConvoy ? active : [];

  const [view, setView] = useState<View>(VIEW_IN[vue ?? ""] ?? "desk");
  const [choice, setChoice] = useState<Picked | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (convoy) setView("convoys");
    else if (asked) {
      setChoice({ kind: "need", id: asked });
      setView("desk");
    } else if (about) {
      setChoice({ kind: "incident", id: about });
      setView(VIEW_IN[vue ?? ""] ?? "desk");
    }
  }, [asked, about, vue, convoy]);

  // Ce qui est choisi, s'il est encore là ; sinon ce qui attend ce compte, puis le reste, puis une opération.
  const first = groups.mine[0] ?? groups.coming[0] ?? groups.elsewhere[0];
  const need = choice?.kind === "need" ? all.find((n) => n.id === choice.id) : choice?.kind === "incident" && incidents.some((i) => i.id === choice.id) ? undefined : first;
  const incident = need ? incidents.find((i) => i.id === need.incidentId) : (incidents.find((i) => i.id === choice?.id) ?? operations[0]);
  const picked: Picked | null = need ? { kind: "need", id: need.id } : incident ? { kind: "incident", id: incident.id } : null;

  // Sous xl le bureau s'empile : choisir amène la réponse sous les yeux, sinon rien ne semble se passer.
  const answer = useRef<HTMLDivElement>(null);
  const reveal = () => {
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 1279px)").matches) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    answer.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  const pick = (p: Picked) => {
    setChoice(p);
    reveal();
  };
  // Venu d'une alerte : la demande se montre dès que la file l'a, une seule fois.
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (!asked || need?.id !== asked || shown.current === asked) return;
    shown.current = asked;
    reveal();
  }, [asked, need?.id]);

  // Le statut tenu par le serveur, pas les ordres ouverts : une unité déployée sans ordre suivi ici n'est pas libre pour autant.
  const counts = useMemo(() => unitCounts(holds ? units.filter(assigns) : units), [holds, units, assigns]);
  const engaged = useMemo(() => commitmentsOf(incidents, engagements).filter((x) => !scope || x.incidentIds.includes(scope)), [incidents, engagements, scope]);
  const convoys = movements.filter((x) => isOpen(x) && (!scope || x.incidentId === scope));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile label={r.figures.mine} value={f.n(groups.mine.length)} icon={NAV_ICONS.dispatch} tint={groups.mine.length > 0 ? "amber" : "gray"} />
        <StatTile label={r.figures.free} value={f.n(counts.ready)} sub={counts.standby > 0 ? tpl(r.figures.standby, { n: f.n(counts.standby) }) : seen} icon={NAV_ICONS.res} tint="green" />
        <StatTile label={r.figures.engaged} value={f.n(engaged.length)} sub={seen} icon={KPI_ICONS.units} tint="blue" />
        <StatTile label={r.figures.convoys} value={f.n(convoys.filter((x) => x.status === "en_route").length)} sub={seen} icon={UI_ICONS.truck} tint="blue" />
      </div>

      <Segmented<View>
        label={r.views}
        value={view}
        onChange={setView}
        options={[
          { value: "desk", label: r.view.desk, count: groups.mine.length },
          { value: "engaged", label: r.view.engaged, count: engaged.length },
          { value: "convoys", label: r.view.convoys, count: convoys.length },
        ]}
      />

      {view === "desk" && (
        <div className="grid gap-4 xl:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] xl:items-start">
          <Panel
            title={r.list.title}
            subtitle={r.list.hint}
            flush
            className="xl:sticky xl:top-0"
            actions={
              board?.canCreate ? (
                <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap px-3 py-1.5 text-xs" onClick={() => setAdding(true)}>
                  <Icon path={UI_ICONS.plus} size={13} strokeWidth={2.4} />
                  {c.new_need}
                </button>
              ) : undefined
            }
          >
            <NeedsList groups={groups} operations={operations} picked={picked} onPick={pick} unread={status === "error"} folded={groups.over.some((n) => n.id === asked)} />
          </Panel>
          <div ref={answer} className="flex min-w-0 scroll-mt-3 flex-col gap-4">
            {picked && incident ? <Answer key={`${picked.kind}-${picked.id}`} need={need ?? null} incident={incident} mayConvoy={mayConvoy} /> : <EmptyState carte label={r.pick} />}
          </div>
        </div>
      )}
      {view === "engaged" && <EngagedView rows={engaged} />}
      {view === "convoys" && <MovesView scope={scope} defaultIncident={incident?.id ?? ""} asked={convoy} />}

      <NewNeedModal open={adding} onClose={() => setAdding(false)} defaultIncident={incident?.id ?? ""} onCreated={(id) => pick({ kind: "need", id })} />
    </div>
  );
}

/** Ce qu'on a choisi, et par quoi y répondre. */
function Answer({ need, incident, mayConvoy }: { need: DispatchNeed | null; incident: Incident; mayConvoy: boolean }) {
  const m = useModules();
  const r = m.repartition;
  const c = m.conduite.dispatch;
  const forward = useArgos((s) => s.forwardNeed);
  const settle = useArgos((s) => s.settleNeed);
  const refuse = useArgos((s) => s.cancelNeed);
  const serveNeed = useArgos((s) => s.serveNeed);
  const engageUnit = useArgos((s) => s.engageUnit);
  const showToast = useArgos((s) => s.showToast);
  const send = useMemo<NeedSenders>(() => ({ forward, settle, refuse }), [forward, settle, refuse]);

  const ways = need ? waysFor(need.kind, need.label) : REINFORCE;
  const [way, setWay] = useState<Way>(ways[0]);
  const [draft, setDraft] = useState<MovementDraft | null>(null);
  const open = !need || need.status === "open";
  const onConvoy = mayConvoy && (!need || need.canAnswer) ? setDraft : undefined;

  const engage = async (s: Suggestion, reason: string) => {
    const unit = s.unit.nom;
    if (need) {
      // Le serveur émet l'ordre et sort la demande de la file, ensemble.
      const res = await serveNeed(need.id, { unitId: s.unit.id, reason, etaMin: Math.min(MAX_ETA_MIN, Math.max(0, Math.round(s.etaMin))) });
      showToast(res.ok ? tpl(r.units.sent, { unit, id: need.id }) : failureText(res, c));
      return;
    }
    if (await engageUnit(s.unit.id, incident.id, reason, s.etaMin)) showToast(tpl(isRequested(s.unit) ? m.moyens.request.asked_toast : c.engaged_toast, { unit, incident: incident.id }));
  };
  const settled = async (note: string) => {
    if (!need) return;
    const res = await settle(need.id, note.slice(0, 200));
    showToast(res.ok ? tpl(m.demandes.settled, { id: need.id }) : failureText(res, c));
  };

  return (
    <>
      {need ? <NeedHead need={need} send={send} /> : <OperationHead incident={incident}>{null}</OperationHead>}
      {open && (
        <Panel
          title={need ? r.ways : r.reinforce_title}
          subtitle={r.ways_hint}
          flush
          actions={
            ways.length > 1 ? (
              <Segmented<Way>
                label={r.ways}
                value={way}
                onChange={setWay}
                options={ways.map((w) => ({
                  value: w,
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Icon path={WAY_ICON[w]} size={14} />
                      {r.way[w]}
                    </span>
                  ),
                }))}
              />
            ) : undefined
          }
        >
          {need && !need.canAnswer && !need.canServe && <p className="border-b border-line bg-surface-2 px-4 py-2.5 text-xs leading-relaxed text-fg-2">{tpl(r.not_yours, { at: m.demandes.at[need.level] })}</p>}
          {way === "unit" && <UnitsWay need={need} incident={incident} onEngage={(s, reason) => void engage(s, reason)} />}
          {way === "hospital" && <HospitalWay need={need} incident={incident} onConvoy={onConvoy} />}
          {way === "depot" && <DepotWay need={need} incident={incident} onConvoy={onConvoy} />}
          {way === "shelter" && need && <ShelterWay need={need} incident={incident} onSettled={(note) => void settled(note)} />}
        </Panel>
      )}
      <MovementFormModal open={draft !== null} movement={null} need={need} start={draft ?? undefined} defaultIncident={incident.id} onClose={() => setDraft(null)} onSaved={() => setDraft(null)} />
    </>
  );
}
