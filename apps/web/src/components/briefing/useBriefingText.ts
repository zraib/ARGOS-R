"use client";

// ============================================================================
// IRIS — les données du moment, écrites en briefing (ADR 0091)
//
// Rassemble ce que les écrans d'Opérations lisent déjà (la fiche, la main
// courante, la chaîne de prise en charge, les points, les comptes rendus, les
// tracés, les plans, la vigilance, les demandes) et le remet à `lib/briefing`.
// Chaque lecture suit les droits du compte : ce qu'il ne lit pas n'y est pas.
// ============================================================================

import { useEffect, useMemo, useState } from "react";
import { aheadOf } from "@/lib/anticipation/ahead";
import { useVigilance } from "@/components/anticipation/parts";
import { useWatch } from "@/components/anticipation/useWatch";
import { useCareChain } from "@/components/care-chain/useCareChain";
import { useDamage } from "@/components/damage/useDamage";
import { tollFigures } from "@/components/incidents/incidentView";
import { useNow } from "@/components/incidents/useNow";
import { useLogbook } from "@/components/journal/useLogbook";
import { useOperationReader } from "@/components/operations/useOperation";
import { usePlans } from "@/components/plans/usePlans";
import { usePlanWords } from "@/components/plans/words";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { api } from "@/lib/api";
import { buildBriefing, forCivil, textsOf, type BriefingFacts, type PartLines, type PartTexts } from "@/lib/briefing";
import type { CareChain } from "@/lib/care-chain";
import { tollOf } from "@/lib/casualties";
import { farActive, tacticalPosts } from "@/lib/command";
import { summarise } from "@/lib/damage";
import { corpsLabel, corpsOf } from "@/lib/corps";
import { formatIncidentTime } from "@/lib/derive";
import { sevBadge, subTypeLabel, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { LogEntryView } from "@/lib/logbook";
import { inOrder, isLate, progressOf } from "@/lib/plans";
import { latestPoints, latestReports } from "@/lib/points";
import type { Role } from "@/lib/roles";
import { sideOfHospital, sideOfMorgue, sideOfRole, sideOfShelter, sideOfUnit } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import { standingOf } from "@/lib/tracings";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { useReading } from "@/lib/useReading";

/** Un dixième de lits libres ou moins : la saturation est proche. */
const TIGHT = 0.1;
/** Une lecture qui ne répond pas ne retient pas le briefing : il se fait sans elle. */
const PATIENCE_MS = 6_000;

const placed = (d: { building: string; zone: string }) => `${d.building}, ${d.zone}`;

export interface BriefingText {
  /** Toutes les lectures ont répondu : le texte ne bougera plus qu'avec les faits. */
  ready: boolean;
  own: PartTexts;
  /** Le même, sur ce que voient les autorités civiles. */
  civil: PartTexts;
  /** Les moyens militaires que les civils de cette opération ne voient pas. */
  hidden: string[];
  /** Ce que les lectures ont rendu : un formulaire ICS en reprend les mêmes faits (ADR 0093). */
  read: { facts: BriefingFacts; lines: PartLines; chain: CareChain | null; log: readonly LogEntryView[] };
}

const NO_LINES: readonly LogEntryView[] = [];

export function useBriefingText(incident: Incident): BriefingText {
  const t = useDict();
  const m = useModules();
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const vigil = useVigilance();
  const planWords = usePlanWords();
  const tracingWords = useTracingWords();
  const now = useNow(60_000);
  const permissions = useArgos((s) => s.permissions);

  const { chain, failed: chainFailed } = useCareChain(incident.id);
  const log = useLogbook(incident.id);
  const { watch, status: watchStatus } = useWatch();
  const { plans, read: plansRead } = usePlans();
  const state = useOperationReader()(incident);
  const points = useArgos((s) => s.pointsBoard);
  const readsReports = useCan("sitreps:view");
  const reports = useReading("sitreps", () => api.getSitreps(), useArgos((s) => s.reportsTurn), readsReports);
  const readsTraces = useCan("tracings:view");
  const traces = useArgos((s) => s.tracingsBoard);
  const loadTracings = useArgos((s) => s.loadTracings);
  const survey = useDamage(incident.id);
  const damageStatus = useArgos((s) => s.damageStatus);
  const needs = useArgos((s) => s.dispatchBoard);
  const needsStatus = useArgos((s) => s.dispatchStatus);
  const loadDispatch = useArgos((s) => s.loadDispatch);
  useEffect(() => {
    void loadTracings();
    void loadDispatch();
  }, [loadTracings, loadDispatch, permissions]);

  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const shelters = useArgos((s) => s.shelters);
  const morgues = useArgos((s) => s.morgues);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const subCatalog = useArgos((s) => s.subCatalog);

  const [waited, setWaited] = useState(false);
  useEffect(() => {
    setWaited(false);
    const timer = setTimeout(() => setWaited(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [incident.id]);

  const shared = useMemo(() => new Set((incident.shares ?? []).map((s) => `${s.kind}:${s.id}`)), [incident.shares]);
  const hidden = useMemo(
    () => [
      ...units.filter((x) => sideOfUnit(x) === "military" && !shared.has(`unit:${x.id}`)),
      ...hospitals.filter((x) => sideOfHospital(x) === "military" && !shared.has(`hospital:${x.id}`)),
      ...fieldHosps.filter((x) => sideOfHospital(x) === "military" && !shared.has(`field_hospital:${x.id}`)),
      ...shelters.filter((x) => sideOfShelter(x) === "military" && !shared.has(`shelter:${x.id}`)),
      ...morgues.filter((x) => sideOfMorgue(x, hospitals) === "military" && !shared.has(`morgue:${x.id}`)),
    ].map((x) => x.nom),
    [units, hospitals, fieldHosps, shelters, morgues, shared],
  );

  const facts = useMemo((): BriefingFacts => {
    const i = incident;
    const seen = (kind: string, x: { id: string; side?: "civil" | "military" }) => x.side !== "military" || shared.has(`${kind}:${x.id}`);
    const toll = tollOf(i.type, i.casualties);
    const ahead = i.st === "closed" || !watch ? null : aheadOf(i, watch);
    const declared = new Set((i.subIncidents ?? []).map((s) => s.type));
    const point = latestPoints(points, i.id).sort((a, b) => b.at.localeCompare(a.at))[0];
    const far = farActive(i);
    const chief = far ? i.command?.far?.seats.find((s) => s.role === "far_chef") : undefined;
    const lost = i.militaryLosses;
    const engaged = plans.filter((p) => p.triggered?.incidentId === i.id);
    return {
      type: i.type,
      typeName: typeLabel(i.type, incidentTypes, lang),
      title: i.titre,
      region: i.region,
      severity: sevBadge(i.sev, t).label,
      declared: formatIncidentTime(i),
      context: i.desc,
      toll: tollFigures(i.type, toll, m.wizard).map((x) => ({ label: x.label, value: x.value, dead: x.key === "dead" })),
      missing: toll.missing,
      losses: lost ? (["dead", "injured", "missing"] as const).map((k) => ({ label: m.wizard[k], value: lost[k] })) : [],
      subs: (i.subIncidents ?? []).map((s) => ({ name: subTypeLabel(s.type, subCatalog.types, lang), note: s.note, critical: s.sev === "high" })),
      damage: survey.list.length === 0 ? undefined : {
        total: survey.list.length,
        out: summarise(survey.list).out,
        roads: survey.list.filter((d) => d.kind === "road" && d.habitability === "no").map(placed),
        homeless: survey.list.reduce((a, d) => a + survey.left(d), 0),
        todo: survey.todo.flatMap((x) => (x.kind === "attach" || x.kind === "recheck" || x.kind === "confirm" ? [] : [{ kind: x.kind, name: placed(x.damage), people: x.people ?? 0 }])),
      },
      care: chain?.totals,
      gaps: (chain?.gaps ?? []).map((g) => ({ text: `${tpl(state.civil && g.kind === "no_morgue" ? m.chaine.civil.no_morgue : m.chaine.gaps[g.kind], { n: f.n(g.count), m: f.n(g.minutes ?? 0) })}${g.nom ? ` (${g.nom})` : ""}`, civil: !g.nom || !hidden.includes(g.nom) })),
      log: (log.data?.entries ?? []).filter((e) => !e.struck).map((e) => ({ at: e.at, event: e.event, action: e.action, civil: e.side === "civil" || e.audience === "all" })).reverse(),
      point: point && { at: point.at, situation: point.situation, asks: point.asks, nextAt: point.nextAt && Date.parse(point.nextAt) > now ? point.nextAt : undefined, civil: point.audience === "civil" },
      reports: latestReports(reports.data?.sitreps ?? [], i.id).flatMap((r) => (r.state === "nominal" ? [] : [{ name: r.nom, state: r.state, needs: r.needs, civil: r.side === "civil" || shared.has(`${r.entityKind}:${r.entityId}`) }])),
      hazards: (ahead?.hazards ?? []).map((h) => ({ name: vigil.hazard(h.hazard), level: vigil.low(vigil.level(h.level)), day: vigil.dayLong(watch!.days[h.from], watch!.days[0]), value: (h.peak && vigil.value(h.peak)) ?? undefined, worsens: h.worsens })),
      // Une province sans donnée n'est pas calme : on n'en dit rien.
      calmIn: ahead && ahead.level !== null ? ahead.province : undefined,
      possible: i.st === "closed" ? [] : (subCatalog.byParent[i.type] ?? []).filter((id) => !declared.has(id)).map((id) => subTypeLabel(id, subCatalog.types, lang)),
      far,
      lead: chief?.name,
      zones: tacticalPosts(i).map((p) => p.zone || m.briefing.line.whole),
      units: (chain?.units ?? []).map((u) => ({ corps: corpsLabel(corpsOf(units.find((x) => x.id === u.id) ?? {}), m.console).short, onSite: u.state === "on_site", civil: seen("unit", u) })),
      forCivils: state.civil,
      sites: (chain?.sites ?? []).map((s) => ({ name: s.nom, free: s.free, tight: s.free !== null && (s.free <= 0 || (s.beds !== null && s.free <= s.beds * TIGHT)), civil: seen(s.kind, s) })),
      shelters: (chain?.shelters ?? []).map((s) => ({ name: s.nom, occupants: s.occupants, capacity: s.capacity, civil: seen("shelter", s) })),
      traces: standingOf(traces, i.id).map((x) => ({ label: `${x.name} (${tracingWords.rule(x.kind, x.rule).toLocaleLowerCase()})`, planned: x.state === "planned" })),
      plans: engaged.map((p) => {
        const { done, total } = progressOf(p, now);
        const left = inOrder(p.actions).filter((a) => !a.done);
        return { name: p.name, done, total, left: left.map((a) => ({ who: planWords.role(a.owner), what: a.text, dueAt: a.dueAt ?? undefined, late: isLate(a, now), civil: sideOfRole(a.owner as Role) === "civil" })) };
      }),
      step: state.next && state.next.key !== "conduct" ? { who: m.pilotage.next.who[state.next.key], what: m.pilotage.next.what[state.next.key], civil: state.next.key === "closure" } : undefined,
      requests: (needs?.needs ?? []).filter((x) => x.incidentId === i.id && x.status === "open").map((x) => ({ label: x.label, civil: x.from === "civil" || x.to === "civil" })),
    };
  }, [incident, t, m, f, lang, vigil, planWords, tracingWords, now, chain, log.data, watch, survey, plans, state.civil, state.next, points, reports.data, traces, needs, units, incidentTypes, subCatalog, shared, hidden]);

  const texts = useMemo(() => {
    const words = { d: m.briefing, n: f.n, when: f.when };
    const lines = buildBriefing(facts, words);
    return { lines, own: textsOf(lines), civil: textsOf(buildBriefing(forCivil(facts), words)) };
  }, [facts, m.briefing, f]);

  const ready =
    waited ||
    (permissions !== null &&
      (chain !== null || chainFailed) &&
      (!log.reads || log.status !== "loading" || log.data !== null) &&
      watchStatus !== "idle" && watchStatus !== "loading" &&
      plansRead &&
      points !== null &&
      (!readsReports || reports.status !== "loading" || reports.data !== null) &&
      (!readsTraces || traces !== null) &&
      damageStatus !== "idle" && damageStatus !== "loading" &&
      needsStatus !== "idle" && needsStatus !== "loading");

  const entries = log.data?.entries ?? NO_LINES;
  const read = useMemo(() => ({ facts, lines: texts.lines, chain, log: entries }), [facts, texts.lines, chain, entries]);
  return { ready, own: texts.own, civil: texts.civil, hidden, read };
}
