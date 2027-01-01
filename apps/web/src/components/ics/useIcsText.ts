"use client";

// ============================================================================
// IRIS — les données d'une opération, prêtes à écrire dans un formulaire ICS
// (ADR 0093)
//
// Le briefing rassemble déjà l'essentiel ; s'y ajoutent ici le dispositif poste
// par poste, les ordres de chaque unité, les convois et les canaux. Chaque
// lecture suit les droits du compte : ce qu'il ne lit pas n'y est pas.
// ============================================================================

import { useMemo } from "react";
import { useBriefingText } from "@/components/briefing/useBriefingText";
import { api } from "@/lib/api";
import { channelName, groupChannels } from "@/lib/comms/channels";
import { farActive, tacticalPosts, unitChains } from "@/lib/command";
import { corpsLabel, corpsOf } from "@/lib/corps";
import { nomAvecGrade } from "@/lib/data/users";
import { getIncidentDate } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { IcsKind } from "@/lib/ics";
import { periodsOf, subjectsOf, writeForm, type IcsFacts, type IcsSeat, type IcsSubject, type IcsUnit, type IcsWords } from "@/lib/ics-draft";
import type { Role } from "@/lib/roles";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident, Mission } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { useReading } from "@/lib/useReading";

const NONE: never[] = [];
/** Ceux qui tiennent le côté civil d'une opération, dans l'ordre où on les lit. */
const CIVIL: readonly Role[] = ["wali", "pco_secretariat", "pco_operations", "pco_logistique", "pco_technique"];

/** Qui lit un canal tient dans la première phrase de sa description ; la suite dit comment s'en servir. */
const firstSentence = (s: string) => s.split(/(?<=\.)\s/u)[0];

export interface IcsText {
  /** Toutes les lectures ont répondu. */
  ready: boolean;
  subjects: (kind: IcsKind) => IcsSubject[];
  write: (kind: IcsKind, subject?: string) => Record<string, string>;
  /** La période en cours et la suivante. */
  periods: [string, string];
  /** Les moyens militaires que les autorités civiles ne voient pas : un formulaire qui les nomme leur est fermé. */
  hidden: readonly string[];
}

export function useIcsText(incident: Incident): IcsText {
  const t = useDict();
  const m = useModules();
  const f = useFormat();
  const { ready, hidden, read } = useBriefingText(incident);
  const mine = useArgos((s) => s.role);
  const channels = useArgos((s) => s.comChannels);
  const movements = useArgos((s) => s.movements);
  const units = useArgos((s) => s.units);
  const cadence = useArgos((s) => s.sitrepCadenceMin);
  const readsOrders = useCan("missions:view");
  const orders = useReading(incident.id, (id) => api.getMissions(id), useArgos((s) => s.careTurn), readsOrders);

  const facts = useMemo((): IcsFacts => {
    const cells = m.organisation.cells as Partial<Record<string, string>>;
    const seat = (s: { role: string; name: string }): IcsSeat => ({ role: cells[s.role] ?? m.roles[s.role as Role] ?? s.role, name: s.name });
    const posts = tacticalPosts(incident);
    const missions: readonly Mission[] = orders.data?.missions ?? NONE;
    const chains = unitChains(missions);
    const group = groupChannels(channels).operations.find((g) => g.incidentId === incident.id);
    const people = new Map((group?.channels ?? []).flatMap((c) => (c.holders ?? []).map((h) => [h.matricule, h] as const)));
    const w = m.fiches.line;

    /** Le PC tactique qui emploie l'unité : celui de l'officier qui lui a donné sa mission. */
    const employer = (id: string): string | undefined => {
      const task = chains.get(id)?.task;
      if (!task) return undefined;
      return (posts.find((p) => p.seats.some((s) => s.matricule.toLowerCase() === task.from.userId?.toLowerCase())) ?? (posts.length === 1 ? posts[0] : undefined))?.id;
    };
    const step = { en_route: t.ms_en_route, on_site: t.ms_on_site, handover: t.ms_handover };
    const told = (x: Mission) => ("zone" in x.payload && x.payload.zone ? [x.label, x.payload.zone, x.payload.note] : [x.label, x.payload.note]).filter(Boolean).join(m.briefing.line.sep);
    const timeline = (id: string): IcsUnit["times"] =>
      missions
        .filter((x) => (x.payload.kind === "order" || x.payload.kind === "task") && x.payload.unitId === id)
        .flatMap((x) => [
          { at: x.issuedAt, text: x.payload.kind === "order" ? w.order : tpl(w.task, { text: told(x) }) },
          ...(x.acceptedAt && x.payload.kind === "order" ? [{ at: x.acceptedAt, text: w.accepted }] : []),
          ...x.milestones.map((k) => ({ at: k.at, text: step[k.key] })),
          ...(x.impediments ?? []).map((k) => ({ at: k.at, text: tpl(w.impeded, { text: k.reason }) })),
          ...(x.state === "completed" ? [{ at: x.updatedAt, text: w.completed }] : []),
        ])
        .sort((a, b) => a.at.localeCompare(b.at));

    return {
      base: read.facts,
      lines: read.lines,
      far: farActive(incident) ? (incident.command?.far?.seats ?? NONE).map(seat) : [],
      posts: posts.map((p) => ({ id: p.id, zone: p.zone, seats: p.seats.map(seat) })),
      civil: CIVIL.flatMap((role) => [...people.values()].filter((h) => h.role === role).map((h) => ({ role: m.roles[role], name: nomAvecGrade(h) }))),
      units: (read.chain?.units ?? []).map((u) => {
        const task = chains.get(u.id)?.task;
        return { id: u.id, name: u.nom, corps: corpsLabel(corpsOf(units.find((x) => x.id === u.id) ?? {}), m.console).short, strength: u.eff, state: m.chaine.unit.states[u.state], post: employer(u.id), task: task && told(task), times: timeline(u.id) };
      }),
      points: (read.chain?.points ?? []).map((p) => ({ name: p.nom, open: p.open, waiting: p.waiting, red: p.colors.red, yellow: p.colors.yellow, green: p.colors.green })),
      convoys: movements
        .filter((x) => x.incidentId === incident.id && x.kind === "medevac")
        .flatMap((x) => (x.status === "cancelled" ? [] : [{ name: x.label, from: x.origin.label, to: x.destination.label, state: x.status, at: x.arrivedAt ?? x.etaAt ?? undefined }])),
      hospitals: (read.chain?.sites ?? []).map((s) => ({ name: s.nom, city: s.ville, free: s.free, icu: s.icuFree, coming: s.coming })),
      channels: (group?.channels ?? []).filter((c) => !c.closed).map((c) => ({ name: channelName(c, m), who: (c.holders ?? []).map((h) => nomAvecGrade(h)), about: c.key ? firstSentence(m.comms.about[c.key]) : "" })),
      log: [...read.log].filter((e) => !e.struck).map((e) => ({ at: e.at, role: e.byRole, text: [e.event, e.action].filter(Boolean).join(" ") })).sort((a, b) => a.at.localeCompare(b.at)),
      cadence: Math.round(cadence / 60),
    };
  }, [incident, t, m, read, orders.data, channels, movements, units, cadence]);

  return useMemo(() => {
    const words: IcsWords = { d: m.briefing, w: m.fiches.line, n: f.n, when: f.when, role: (r) => m.roles[r as Role] ?? r };
    const now = Date.now();
    return {
      ready: ready && (!readsOrders || orders.data !== null || orders.status !== "loading"),
      subjects: (kind) => subjectsOf(kind, facts, words, mine),
      write: (kind, subject) => writeForm(kind, facts, words, subject),
      periods: periodsOf(getIncidentDate(incident)?.getTime() ?? now, now, (n) => tpl(m.fiches.line.day, { n: f.n(n) })),
      hidden,
    };
  }, [ready, readsOrders, orders.data, orders.status, facts, m, f, mine, incident, hidden]);
}
