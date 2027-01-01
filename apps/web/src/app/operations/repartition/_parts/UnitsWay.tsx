"use client";

// ============================================================================
// IRIS — répondre par une unité : les unités libres, classées (ADR 0094)
//
// La mieux placée d'abord, avec en clair pourquoi. Une unité employée ailleurs
// n'est pas libre : elle se déplie, et la prendre dit ce qu'elle quitte. Une
// unité qu'un autre poste affecte se lit, sans bouton qui serait refusé.
// ============================================================================

import { useMemo, useState, type ReactNode } from "react";
import { DISPO_SIGNAL, SIGNAL_FILL, SideMark } from "@/components/console";
import { OrderGestures } from "@/components/ordres/OrderGestures";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { unitsFor } from "@/lib/answers";
import { mayTakeFrom } from "@/lib/command";
import type { DispatchNeed } from "@/lib/data/dispatch";
import { commitmentsOf, onSiteOf, unitsInPlace, unitsOn } from "@/lib/engagements";
import { dispoBadge } from "@/lib/helpers";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { DEFAULT_WEIGHTS, capsForNeed, needFromIncident, recommend, type Need, type Suggestion, type Weights } from "@/lib/reco";
import { isRequested, sideOfUnit } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useAssigner } from "@/lib/useAssigner";
import { EngageModal } from "./EngageModal";
import { useDuration } from "./MovementParts";

/** Ce qui compte le plus pour le classement : un choix simple, que l'écran applique aussitôt. */
type Ranking = "balanced" | "near" | "able";
const WEIGHTS: Record<Ranking, Weights> = {
  balanced: DEFAULT_WEIGHTS,
  near: { travel: 0.75, capability: 0.15, readiness: 0.05, availability: 0.05 },
  able: { travel: 0.1, capability: 0.7, readiness: 0.1, availability: 0.1 },
};
const SHOWN = 4;

export function UnitsWay({ need, incident, onEngage }: { need: DispatchNeed | null; incident: Incident; onEngage: (s: Suggestion, reason: string) => void }) {
  const m = useModules();
  const u = m.repartition.units;
  const c = m.conduite.dispatch;
  const t = useDict();
  const f = useFormat();
  const duree = useDuration();
  const role = useArgos((s) => s.role);
  const units = useArgos((s) => s.units);
  const incidents = useArgos((s) => s.incidents);
  const engagements = useArgos((s) => s.engagements);
  const { holds, sides, assigns } = useAssigner();
  const [ranking, setRanking] = useState<Ranking>("balanced");
  const [all, setAll] = useState(false);
  const [chosen, setChosen] = useState<Suggestion | null>(null);

  const commitments = useMemo(() => commitmentsOf(incidents, engagements), [incidents, engagements]);
  const found = useMemo(() => {
    const ask: Need = need ? { target: need.target, type: need.incidentType || incident.type, label: need.label, caps: capsForNeed(need.kind, need.incidentType || incident.type, need.label) } : needFromIncident(incident);
    // Un besoin ne se sert qu'avec les unités du côté à qui il s'adresse.
    const pool = unitsInPlace(units.filter((x) => !need || sideOfUnit(x) === need.to), incidents, engagements);
    return unitsFor(recommend(ask, pool, { weights: WEIGHTS[ranking] }), { serving: new Set(unitsOn(incident, engagements)), employed: new Set(commitments.map((x) => x.unitId)), assigns });
  }, [need, incident, units, incidents, engagements, commitments, ranking, assigns]);

  const mayEngage = holds && (!need || need.canServe);
  const commitment = (id: string) => commitments.find((x) => x.unitId === id);
  const from = (s: Suggestion) => {
    const at = onSiteOf(s.unit.id, engagements);
    return at ? tpl(c.on_incident, { ids: at }) : s.unit.ville;
  };
  /** Une unité employée ailleurs se prend si ce compte tranche sur l'opération qui la tient. */
  const mayTake = (s: Suggestion) => {
    const held = commitment(s.unit.id);
    if (!mayEngage || s.excluded || !held || !assigns(s.unit)) return false;
    return held.order ? !!held.order.mission?.gestures.includes("take") : held.incidentIds.every((id) => mayTakeFrom(role, incidents.find((i) => i.id === id)));
  };
  const facts = (s: Suggestion) => [tpl(m.repartition.trip, { t: duree(s.etaMin) }), tpl(u.match, { m: f.n(s.capMatched), r: f.n(s.capRequired) }), tpl(u.ready, { p: f.pct(s.unit.readiness) })].join(" · ");
  const why = (s: Suggestion) => (s.exclusion === "undeclared" ? c.caps_undeclared : s.exclusion ? tpl(c.cap_required, { cap: c.caps[s.exclusion] }) : null);

  const row = (s: Suggestion, note: string | null, action: ReactNode) => (
    <li key={s.unit.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1 basis-56">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span dir="auto" className="text-sm font-semibold text-fg">{s.unit.nom}</span>
          <SideMark side={sideOfUnit(s.unit)} />
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-fg-2"><bdi>{from(s)}</bdi> · {why(s) ?? facts(s)}</p>
        {note && <p className="text-xs leading-relaxed text-fg-3">{note}</p>}
      </div>
      {action}
    </li>
  );
  const engageButton = (s: Suggestion, take = false) => {
    const asked = isRequested(s.unit);
    const [word, named] = take ? [m.ordres.take, tpl(m.ordres.take_named, { unit: s.unit.nom })] : asked ? [m.moyens.request.ask, tpl(m.moyens.request.ask_named, { nom: s.unit.nom })] : [m.dispatch.engage, tpl(c.engage_named, { nom: s.unit.nom })];
    return (
      <button type="button" className="btn-secondaire cible-tactile justify-center px-3 py-1.5 text-xs max-sm:w-full" aria-label={named} onClick={() => setChosen(s)}>
        {word}
      </button>
    );
  };
  /** Qui l'affecte, dit à qui ne peut pas. */
  const whose = (s: Suggestion) => (holds && sides.includes(sideOfUnit(s.unit)) ? m.moyens.assign.region : m.moyens.assign[sideOfUnit(s.unit)]);

  const { best } = found;
  const rest = found.free.filter((s) => s !== best);
  const shown = all ? rest : rest.slice(0, SHOWN);
  const badge = best ? dispoBadge(best.unit.dispo, t) : null;
  const leaving = chosen ? (commitment(chosen.unit.id)?.incidentIds ?? []).filter((id) => id !== incident.id) : [];

  return (
    <div className="flex flex-col">
      {!mayEngage && <p className="border-b border-line bg-surface-2 px-4 py-2.5 text-xs leading-relaxed text-fg-2">{holds && need ? tpl(m.repartition.not_yours, { at: m.demandes.at[need.level] }) : m.moyens.assign.both}</p>}
      {mayEngage && best && badge && (
        <div className="flex flex-col gap-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="surtitre text-accent">{u.best}</span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="flex flex-wrap items-center gap-2">
                <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${SIGNAL_FILL[DISPO_SIGNAL[best.unit.dispo]]}`} />
                <span dir="auto" className="text-base font-semibold tracking-tight text-fg">{best.unit.nom}</span>
                <SideMark side={sideOfUnit(best.unit)} />
                <Badge type={badge.type} label={badge.label} />
              </p>
              <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-fg-2">
                <bdi>{from(best)}</bdi>. {tpl(best.capMatched === best.capRequired ? u.why_all : u.why, { eta: duree(best.etaMin), m: f.n(best.capMatched), r: f.n(best.capRequired), p: f.pct(best.unit.readiness) })}
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {[...best.matchedCaps, ...best.missingCaps].map((cap) => {
                  const ok = best.matchedCaps.includes(cap);
                  return (
                    <li key={cap} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${ok ? "border-line bg-surface-2 text-fg-2" : "border-dashed border-line-strong text-fg-3"}`}>
                      <Icon path={ok ? UI_ICONS.check : UI_ICONS.close} size={12} strokeWidth={2.6} className={ok ? "text-emerald-700 dark:text-emerald-400" : ""} />
                      <span className="sr-only">{labelValue(t, ok ? c.cap_ok : c.cap_missing, c.caps[cap])}</span>
                      <span aria-hidden="true">{c.caps[cap]}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <button type="button" className="btn-primaire cible-tactile justify-center text-sm max-sm:w-full" onClick={() => setChosen(best)}>
              <Icon path={UI_ICONS.target} size={15} />
              {tpl(isRequested(best.unit) ? m.moyens.request.ask_named : c.engage_named, { nom: best.unit.nom })}
            </button>
          </div>
        </div>
      )}
      {mayEngage && !best && (
        <div className="border-b border-line p-4">
          <EmptyState label={`${need ? u.none : u.none_op} ${need?.forwardTo ? tpl(u.none_forward, { at: m.demandes.at[need.forwardTo] }) : u.none_ask}`} />
        </div>
      )}
      {(rest.length > 1 || found.others.length > 1) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2">
          <span className="text-xs text-fg-3">{u.rank}</span>
          <Segmented<Ranking> label={u.rank} value={ranking} onChange={setRanking} options={(["balanced", "near", "able"] as const).map((value) => ({ value, label: u.ranks[value] }))} />
        </div>
      )}
      {shown.length > 0 && (
        <Group title={u.free} count={rest.length}>
          {shown.map((s) => row(s, null, !s.excluded && mayEngage ? engageButton(s) : null))}
        </Group>
      )}
      {rest.length > shown.length && (
        <div className="border-b border-line px-4 py-2">
          <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setAll(true)}>{tpl(m.repartition.more, { n: f.n(rest.length - shown.length) })}</button>
        </div>
      )}
      {found.others.length > 0 && <Fold title={u.others} count={found.others.length} open={!holds}>{found.others.map((s) => row(s, holds ? whose(s) : null, null))}</Fold>}
      {found.busy.length > 0 && (
        <Fold title={u.busy} hint={mayEngage ? u.busy_hint : undefined} count={found.busy.length}>
          {found.busy.map((s) => {
            const held = commitment(s.unit.id);
            return row(s, held ? tpl(c.on_incident, { ids: held.incidentIds.join(", ") }) : u.hidden, mayTake(s) ? engageButton(s, true) : null);
          })}
        </Fold>
      )}
      {found.serving.length > 0 && (
        <Fold title={u.serving} hint={u.serving_hint} count={found.serving.length}>
          {found.serving.map((s) => {
            const mission = commitment(s.unit.id)?.order?.mission;
            return row(s, null, mission ? <OrderGestures mission={mission} only={["decide", "cancel"]} /> : null);
          })}
        </Fold>
      )}
      {chosen && (
        <EngageModal
          suggestion={chosen}
          incidentId={incident.id}
          leaving={leaving}
          need={need ? { id: need.id, label: need.label } : undefined}
          defaultReason={need ? tpl(u.reason_need, { id: need.id, label: need.label }) : ""}
          onClose={() => setChosen(null)}
          onEngage={(reason) => {
            onEngage(chosen, reason);
            setChosen(null);
          }}
        />
      )}
    </div>
  );
}

const TITLE = "flex flex-wrap items-baseline gap-x-2 px-4 py-2 text-xs";

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const { n } = useFormat();
  return (
    <section className="border-b border-line last:border-b-0">
      <h3 className={`${TITLE} border-b border-line/60 bg-surface-2 font-semibold text-fg-2`}>{title} <span className="font-normal tabular-nums text-fg-3">{n(count)}</span></h3>
      <ul>{children}</ul>
    </section>
  );
}

function Fold({ title, hint, count, open = false, children }: { title: string; hint?: string; count: number; open?: boolean; children: ReactNode }) {
  const { n } = useFormat();
  return (
    <details className="group border-b border-line last:border-b-0" open={open || undefined}>
      <summary className={`${TITLE} cursor-pointer list-none items-center bg-surface-2 max-lg:min-h-[44px] [&::-webkit-details-marker]:hidden`}>
        <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.4} className="shrink-0 text-fg-3 transition-transform group-open:rotate-90 motion-reduce:transition-none rtl:rotate-180 rtl:group-open:rotate-90" />
        <span className="font-semibold text-fg-2">{title}</span>
        <span className="tabular-nums text-fg-3">{n(count)}</span>
        {hint && <span className="text-fg-3">{hint}</span>}
      </summary>
      <ul className="border-t border-line/60">{children}</ul>
    </details>
  );
}
