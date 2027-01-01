// ============================================================================
// IRIS — le briefing d'une opération : ce que la plateforme en écrit (ADR 0091)
//
// Six parties, une ligne par fait. Rien n'est deviné : chaque ligne vient d'une
// donnée que l'écran lit déjà (la fiche, la main courante, les ordres, les
// plans, la vigilance) ; une donnée absente ne donne pas de ligne. Un officier
// reprend ensuite ce texte et le signe.
//
// Module pur : ni magasin ni API. Les mots viennent du dictionnaire.
// ============================================================================

import type { components } from "@/lib/api-client/openapi";
import type { BriefingDict } from "@/lib/i18n/areas/briefing.fr";
import { tpl } from "@/lib/i18n/format";

type Schemas = components["schemas"];
export type BriefingView = Schemas["BriefingView"];
export type BriefingsBoardView = Schemas["BriefingsBoardView"];
export type BriefingHead = Schemas["BriefingHead"];

export const PARTS = ["situation", "taken", "ahead", "aims", "concept", "next"] as const;
export type Part = (typeof PARTS)[number];
/** Le texte d'une partie : une ligne par point. */
export type PartTexts = Record<Part, string>;
export type PartLines = Record<Part, string[]>;

export const BRIEFING_LIMITS = { part: 6_000, reason: 200 } as const;
/** Les dernières lignes de la main courante : au-delà, on la lit. */
const LOG_SHOWN = 12;
const LISTED = 5;
const CONTEXT = 320;

interface Figure {
  label: string;
  value: number;
}

/** Ce qu'on sait d'une opération. `civil` : les autorités civiles le voient aussi. */
export interface BriefingFacts {
  type: string;
  typeName: string;
  title: string;
  region: string;
  severity: string;
  declared?: string;
  context?: string;
  /** Le bilan ; les décès sont marqués, pour ne pas les compter parmi les vies à sauver. */
  toll: (Figure & { dead?: boolean })[];
  missing: number;
  losses: Figure[];
  subs: { name: string; note?: string; critical: boolean }[];
  /** Le relevé des dommages, et ce qu'il appelle encore. Chacun le lit : il ne nomme aucun moyen. */
  damage?: { total: number; out: number; roads: string[]; homeless: number; todo: { kind: "rehouse" | "block" | "cordon" | "repair"; name: string; people: number }[] };
  care?: { onSite: number; coming: number; admitted: number };
  /** Ce qui manque à la prise en charge, déjà en phrases. */
  gaps: { text: string; civil: boolean }[];
  log: { at: string; event?: string; action?: string; civil: boolean }[];
  point?: { at: string; situation: string; asks?: string; nextAt?: string; civil: boolean };
  reports: { name: string; state: "strained" | "overwhelmed"; needs?: string; civil: boolean }[];
  hazards: { name: string; level: string; day: string; value?: string; worsens: boolean }[];
  /** La province lue quand rien n'y est annoncé. */
  calmIn?: string;
  /** Les aléas secondaires qu'on attend après ce type d'incident, et qui ne sont pas déclarés. */
  possible: string[];
  far: boolean;
  lead?: string;
  zones: string[];
  units: { corps: string; onSite: boolean; civil: boolean }[];
  /** Le lecteur est civil : ses unités sont celles qu'il voit, et le texte le dit de la même façon qu'il y en ait d'autres ou non (ADR 0099). */
  forCivils: boolean;
  sites: { name: string; free: number | null; tight: boolean; civil: boolean }[];
  shelters: { name: string; occupants: number; capacity: number; civil: boolean }[];
  traces: { label: string; planned: boolean }[];
  plans: { name: string; done: number; total: number; left: { who: string; what: string; dueAt?: string; late: boolean; civil: boolean }[] }[];
  step?: { who: string; what: string; civil: boolean };
  requests: { label: string; civil: boolean }[];
}

/** Ce que les autorités civiles peuvent lire de ces mêmes faits. */
export function forCivil(f: BriefingFacts): BriefingFacts {
  const seen = <T extends { civil: boolean }>(list: T[]) => list.filter((x) => x.civil);
  const { point, step, ...rest } = f;
  const units = seen(f.units);
  return {
    ...rest,
    losses: [],
    log: seen(f.log),
    ...(point?.civil ? { point } : {}),
    gaps: seen(f.gaps),
    reports: seen(f.reports),
    units,
    forCivils: true,
    sites: seen(f.sites),
    shelters: seen(f.shelters),
    plans: f.plans.map((p) => ({ ...p, left: seen(p.left) })),
    ...(step?.civil ? { step } : {}),
    requests: seen(f.requests),
  };
}

export interface BriefingWords {
  d: BriefingDict;
  n: (v: number) => string;
  /** « 14:05 », ou « 31 déc. 14:05 » un autre jour. */
  when: (at: string) => string;
}

/** Une phrase finit par un point, et n'en a qu'un. */
const ended = (s: string): string => {
  const t = s.trim();
  return !t || /[.!?…؟]$/u.test(t) ? t : `${t}.`;
};
const bare = (s: string): string => s.trim().replace(/[.\s]+$/u, "");
/** Un texte saisi peut tenir en plusieurs paragraphes : une ligne du briefing, non. */
const oneLine = (s: string): string => s.replace(/\s*\n+\s*/g, " ").trim();
const cut = (s: string, max: number): string => (s.length <= max ? s : `${s.slice(0, s.lastIndexOf(" ", max)).replace(/[\s,;:]+$/u, "")}…`);

/** Les lignes qui se lisent aussi ailleurs qu'au briefing : un formulaire ICS les reprend une par une. */
export function resumeLines(f: BriefingFacts, { d, n }: BriefingWords) {
  const l = d.line;
  const { sep } = l;
  const list = listing(d, n);
  const figures = (xs: Figure[]) => xs.map((x) => `${x.label.toLocaleLowerCase()} ${n(x.value)}`).join(sep);
  const free = f.sites.reduce((a, s) => a + (s.free ?? 0), 0);
  const tight = f.sites.filter((s) => s.tight).map((s) => s.name);
  const critical = f.subs.filter((s) => s.critical).map((s) => s.name);
  const standing = f.traces.filter((x) => !x.planned).map((x) => x.label);
  const corps = new Map<string, number>();
  for (const u of f.units) corps.set(u.corps, (corps.get(u.corps) ?? 0) + 1);
  const some = (ok: boolean | undefined, line: () => string): string | undefined => (ok ? line() : undefined);
  return {
    toll: f.toll.some((x) => x.value > 0) ? tpl(l.toll, { list: figures(f.toll) }) : l.toll_none,
    losses: some(f.losses.some((x) => x.value > 0), () => tpl(l.losses, { list: figures(f.losses.filter((x) => x.value > 0)) })),
    damage: some(f.damage && f.damage.total > 0, () => (f.damage!.total === 1 ? l.damage_one : tpl(l.damage, { n: n(f.damage!.total), out: n(f.damage!.out) }))),
    cut: some(f.damage && f.damage.roads.length > 0, () => tpl(l.cut, { list: list(f.damage!.roads) })),
    homeless: some(f.damage && f.damage.homeless > 0, () => (f.damage!.homeless === 1 ? l.homeless_one : tpl(l.homeless, { n: n(f.damage!.homeless) }))),
    care: some(f.care && f.care.onSite + f.care.coming + f.care.admitted > 0, () => tpl(l.care, { site: n(f.care!.onSite), coming: n(f.care!.coming), admitted: n(f.care!.admitted) })),
    hazards: f.hazards.map((h) => [tpl(l.hazard, { hazard: h.name, level: h.level, day: h.day, value: h.value ? `${sep}${h.value}` : "" }), h.worsens ? l.worsens : ""].filter(Boolean).join(" ")),
    calm: some(f.hazards.length === 0 && !!f.calmIn, () => tpl(l.calm, { province: f.calmIn! })),
    possible: some(f.possible.length > 0, () => tpl(l.possible, { list: list(f.possible) })),
    beds: some(f.sites.some((s) => s.free !== null), () => [tpl(f.forCivils ? l.beds_seen : l.beds, { free: n(free) }), tight.length > 0 ? tpl(l.beds_tight, { list: list(tight) }) : ""].filter(Boolean).join(" ")),
    effort: some(critical.length > 0, () => tpl(l.effort, { list: list(critical) })),
    units:
      f.units.length > 0
        ? tpl(f.forCivils ? l.units_seen : f.units.length === 1 ? l.unit_one : l.units, { n: n(f.units.length), site: n(f.units.filter((u) => u.onSite).length), corps: [...corps].map(([c, k]) => `${c} ${n(k)}`).join(sep) })
        : f.forCivils ? l.units_none_civil : l.units_none,
    careSites: some(f.sites.length > 0, () => tpl(l.care_sites, { list: list(f.sites.map((s) => s.name)) })),
    shelters: some(f.shelters.length > 0, () => tpl(l.shelters, { list: list(f.shelters.map((s) => s.name)) })),
    traces: some(standing.length > 0, () => tpl(l.traces, { list: list(standing) })),
    plans: f.plans.map((p) => tpl(l.plan, { name: p.name, done: n(p.done), total: n(p.total) })),
  };
}

const listing = (d: BriefingDict, n: (v: number) => string) => (names: string[], max = LISTED) =>
  names.length <= max + 1 ? names.join(d.line.sep) : `${names.slice(0, max).join(d.line.sep)} ${tpl(d.line.more, { n: n(names.length - max) })}`;

/** Les six parties, calculées. */
export function buildBriefing(f: BriefingFacts, words: BriefingWords): PartLines {
  const { d, n, when } = words;
  const l = d.line;
  const { sep } = l;
  const list = listing(d, n);
  const r = resumeLines(f, words);
  const victims = f.toll.filter((x) => x.value > 0);

  const situation = [
    tpl(f.title.toLocaleLowerCase().includes(f.typeName.toLocaleLowerCase()) ? l.what_named : l.what, { type: f.typeName, region: f.region, title: bare(f.title) }),
    f.declared && tpl(l.grade, { sev: f.severity.toLocaleLowerCase(), when: f.declared }),
    f.context && ended(cut(oneLine(f.context), CONTEXT)),
    r.toll,
    r.losses,
    r.damage,
    r.cut,
    r.homeless,
    r.care,
    f.subs.length > 0 && tpl(l.subs, { list: list(f.subs.map((s) => (s.note ? `${s.name} (${bare(oneLine(s.note))})` : s.name))) }),
    f.point && ended(tpl(l.point, { when: when(f.point.at), text: oneLine(f.point.situation) })),
    ...f.reports.slice(0, LISTED).map((x) => [tpl(l[x.state], { name: x.name }), x.needs ? ended(tpl(l.needs, { text: oneLine(x.needs) })) : ""].filter(Boolean).join(" ")),
  ];

  const older = f.log.length - LOG_SHOWN;
  const taken = [
    older > 0 && (older === 1 ? l.older_one : tpl(l.older_many, { n: n(older) })),
    ...f.log.slice(-LOG_SHOWN).map((e) => `${when(e.at)} : ${[e.event, e.action].filter((x): x is string => !!x).map((x) => ended(oneLine(x))).join(" ")}`),
    f.log.length === 0 && l.taken_none,
  ];

  const cap = f.shelters.reduce((a, s) => a + s.capacity, 0);
  const ahead = [
    ...r.hazards,
    r.calm,
    r.possible,
    f.missing > 0 && tpl(l.missing_ahead, { n: n(f.missing) }),
    r.beds,
    cap > 0 && tpl(l.places, { free: n(Math.max(0, cap - f.shelters.reduce((a, s) => a + s.occupants, 0))), cap: n(cap) }),
  ].filter(Boolean);

  const people = victims.filter((x) => !x.dead);
  const aims = [
    people.length > 0 ? tpl(l.lives, { list: people.map((x) => `${x.label.toLocaleLowerCase()} ${n(x.value)}`).join(sep) }) : l.lives_any,
    ...(d.aims[f.type] ?? []),
    victims.length > people.length && l.dead,
    l.inform,
  ];

  const concept = [
    f.far ? (f.lead ? tpl(l.far_lead, { name: f.lead }) : l.far) : l.no_far,
    f.zones.length > 0 && tpl(f.zones.length === 1 ? l.tactical_one : l.tactical_many, { n: n(f.zones.length), zones: list(f.zones) }),
    r.effort,
    r.units,
    f.forCivils && f.far && l.units_led,
    r.careSites,
    r.shelters,
    r.traces,
    ...r.plans,
  ];

  const planned = f.traces.filter((x) => x.planned).map((x) => x.label);
  const due = f.plans.flatMap((p) => p.left).sort((a, b) => Number(b.late) - Number(a.late) || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
  const next = [
    f.step && tpl(l.who, { who: f.step.who, what: f.step.what }),
    ...due.slice(0, LISTED + 1).map((a) => tpl(a.late ? l.late : a.dueAt ? l.before : l.who, { who: a.who, what: bare(oneLine(a.what)), when: a.dueAt ? when(a.dueAt) : "" })),
    ...f.gaps.map((g) => ended(g.text)),
    ...(f.damage?.todo ?? []).slice(0, LISTED).map((x) => tpl(x.kind === "rehouse" && x.people === 1 ? l.rehouse_one : l[x.kind], { n: n(x.people), name: x.name })),
    f.missing > 0 && tpl(l.search, { n: n(f.missing) }),
    f.requests.length > 0 && tpl(f.requests.length === 1 ? l.request_one : l.request_many, { n: n(f.requests.length), list: list(f.requests.map((r) => r.label), 3) }),
    planned.length > 0 && tpl(l.place, { list: list(planned) }),
    f.point?.asks && ended(tpl(l.ask, { text: oneLine(f.point.asks) })),
    f.point?.nextAt && tpl(l.point_due, { when: when(f.point.nextAt) }),
  ].filter(Boolean);

  const kept = (rows: (string | false | undefined)[]) => rows.filter((x): x is string => !!x);
  return {
    situation: kept(situation),
    taken: kept(taken),
    ahead: ahead.length > 0 ? kept(ahead) : [l.ahead_none],
    aims: kept(aims),
    concept: kept(concept),
    next: next.length > 0 ? kept(next) : [f.forCivils ? l.next_none_civil : l.next_none],
  };
}

export const textsOf = (lines: PartLines): PartTexts => Object.fromEntries(PARTS.map((k) => [k, lines[k].join("\n")])) as PartTexts;

/** Les points d'une partie : une ligne chacun, sans la puce ou le numéro qu'on aurait tapé devant. */
export const linesOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(?:[-•*]|\d{1,2}[.)])\s+/u, "").trim())
    .filter(Boolean);

/** Tout le briefing en texte simple, pour le coller ailleurs. */
export function plainText(head: string, parts: PartTexts, titles: Record<Part, string>): string {
  const body = PARTS.filter((k) => parts[k].trim()).map((k) => `${titles[k].toLocaleUpperCase()}\n${linesOf(parts[k]).map((x, i) => (k === "next" ? `${i + 1}. ${x}` : `- ${x}`)).join("\n")}`);
  return [head, ...body].join("\n\n");
}

/** Les noms de moyens militaires qu'un texte cite (miroir de `means-names.ts`, qui tranche). */
export const namesIn = (text: string, names: readonly string[]): string[] => names.filter((x) => x.length >= 4 && text.includes(x));

/**
 * Le texte proposé aux civils. La situation, les actions et le concept sont
 * refaits sur ce qu'ils voient ; le reste garde la main de l'officier, sans les
 * lignes qui nomment un moyen caché, ni celles que la plateforme n'écrit qu'aux
 * militaires (`own` : les mêmes parties, calculées pour eux).
 */
export function civilDraft(signed: PartTexts, civil: PartTexts, own: PartTexts, hidden: readonly string[]): PartTexts {
  const kept = (k: Part) => {
    const shown = new Set(linesOf(civil[k]));
    const ours = new Set(linesOf(own[k]).filter((x) => !shown.has(x)));
    return linesOf(signed[k]).filter((x) => !ours.has(x) && namesIn(x, hidden).length === 0).join("\n");
  };
  return { ...civil, ahead: kept("ahead"), aims: kept("aims"), next: kept("next") };
}

/** Une page de la présentation : au plus ce qui se lit du fond d'une salle. */
export interface Slide {
  part: Part;
  lines: string[];
  /** Le rang de la première ligne, pour numéroter la suite. */
  from: number;
}

const SLIDE_LINES = 6;
const SLIDE_CHARS = 620;

export function slidesOf(parts: PartTexts): Slide[] {
  return PARTS.flatMap((part) => {
    const out: Slide[] = [];
    linesOf(parts[part]).forEach((line, i) => {
      const last = out[out.length - 1];
      const size = last ? last.lines.reduce((a, x) => a + x.length, 0) : 0;
      if (last && last.lines.length < SLIDE_LINES && size + line.length <= SLIDE_CHARS) last.lines.push(line);
      else out.push({ part, lines: [line], from: i });
    });
    return out;
  });
}

// ---------------------------------------------------------------------------
// L'assistant rédige, il n'ajoute rien
// ---------------------------------------------------------------------------

/** Ce que l'assistant reçoit : six repères, puis les lignes de chaque partie. */
export const draftPrompt = (parts: PartTexts): string => PARTS.map((k, i) => `#${i + 1}\n${linesOf(parts[k]).join("\n")}`).join("\n\n");

const figuresIn = (s: string): string[] => s.replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, "$1").match(/\d+/g) ?? [];

/**
 * Sa réponse, partie par partie. Une partie où paraît un chiffre absent du
 * texte envoyé, ou qui a perdu les siens, est écartée : on garde la nôtre, et on
 * le dit. `null` : les repères ne sont pas tenus.
 */
export function readDraft(answer: string, sent: PartTexts): { parts: PartTexts; refused: Part[] } | null {
  const chunks = new Map<number, string>();
  let at = 0;
  for (const line of answer.split(/\r?\n/)) {
    const mark = /^\s*\**#\s?([1-6])\b/.exec(line);
    if (mark) chunks.set((at = Number(mark[1])), "");
    else if (at) chunks.set(at, `${chunks.get(at)}${line}\n`);
  }
  if (chunks.size < PARTS.length) return null;
  const refused: Part[] = [];
  const parts = { ...sent };
  PARTS.forEach((k, i) => {
    const text = linesOf(chunks.get(i + 1) ?? "").join("\n").slice(0, BRIEFING_LIMITS.part);
    const known = new Set(figuresIn(sent[k]));
    const said = new Set(figuresIn(text));
    const faithful = [...said].every((x) => known.has(x)) && [...known].every((x) => said.has(x));
    if (!sent[k].trim()) return;
    if (text && faithful) parts[k] = text;
    else refused.push(k);
  });
  return { parts, refused };
}

/** Le briefing qui fait foi d'un côté : son dernier signé qui n'est pas retiré. */
export const currentOf = (briefings: readonly BriefingView[], side: BriefingView["side"]): BriefingView | undefined => briefings.find((b) => !b.withdrawn && b.side === side);
