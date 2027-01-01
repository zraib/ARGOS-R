// ============================================================================
// IRIS — ce que la plateforme écrit d'avance dans un formulaire ICS (ADR 0093)
//
// Chaque rubrique part des données que l'opération tient déjà : la fiche, le
// dispositif, les ordres, la chaîne de prise en charge, les canaux, la main
// courante, la vigilance. Rien n'est deviné : une donnée absente ne donne pas de
// ligne, et une rubrique dont la plateforme ne sait rien reste vide. L'officier
// reprend ensuite le texte ; c'est lui qui le soumet.
//
// Module pur : ni magasin ni API. Les mots viennent des dictionnaires.
// ============================================================================

import { resumeLines, type BriefingFacts, type BriefingWords, type Part } from "@/lib/briefing";
import type { FormsDict } from "@/lib/i18n/areas/fiches.fr";
import { tpl } from "@/lib/i18n/format";
import { ICS_LIMITS, ICS_SECTIONS, type IcsForm, type IcsKind } from "@/lib/ics";

/** Un officier à son poste : la fonction telle qu'elle se dit dans ce poste. */
export interface IcsSeat {
  role: string;
  name: string;
}

export interface IcsPost {
  id: string;
  zone: string;
  seats: IcsSeat[];
}

export interface IcsUnit {
  id: string;
  name: string;
  corps: string;
  strength: number;
  state: string;
  /** Le PC tactique qui l'emploie ; absent : aucun ne l'emploie encore. */
  post?: string;
  task?: string;
  /** Ce qu'elle a fait, dans l'ordre. */
  times: { at: string; text: string }[];
}

/** Ce qu'on sait de l'opération, au-delà du briefing. */
export interface IcsFacts {
  base: BriefingFacts;
  lines: Record<Part, string[]>;
  far: IcsSeat[];
  posts: IcsPost[];
  civil: IcsSeat[];
  units: IcsUnit[];
  points: { name: string; open: boolean; waiting: number; red: number; yellow: number; green: number }[];
  convoys: { name: string; from: string; to: string; state: "planned" | "en_route" | "arrived"; at?: string }[];
  hospitals: { name: string; city: string; free: number | null; icu: number | null; coming: number }[];
  /** `about` : qui le lit, quand personne n'y tient encore de poste nommé. */
  channels: { name: string; who: string[]; about: string }[];
  /** Les lignes de la main courante ; `role` : la fonction qui les a inscrites. */
  log: { at: string; role: string; text: string }[];
  /** À quel rythme les entités rendent compte, en heures. */
  cadence: number;
}

export interface IcsWords extends BriefingWords {
  w: FormsDict["line"];
  /** Le nom entier d'une fonction. */
  role: (role: string) => string;
}

/** De qui parle le formulaire : une zone pour le 204, un poste ou une unité pour le 214. */
export interface IcsSubject {
  key: string;
  label: string;
}

const ALL = "all";
const unitKey = (id: string) => `unit:${id}`;

/** Les sujets possibles d'une nature ; vide : elle parle de toute l'opération. `mine` : la fonction du compte. */
export function subjectsOf(kind: IcsKind, f: IcsFacts, { w, role }: IcsWords, mine: string): IcsSubject[] {
  if (kind === "204") {
    const posts = f.posts.map((p) => ({ key: p.id, label: p.zone || w.whole }));
    return posts.length > 0 ? posts : [{ key: ALL, label: w.whole }];
  }
  if (kind !== "214") return [];
  const roles = [...new Set([mine, ...f.log.map((e) => e.role)])];
  return [...roles.map((r) => ({ key: r, label: role(r) })), ...f.units.map((u) => ({ key: unitKey(u.id), label: u.name }))];
}

/** Le sujet d'un formulaire déjà écrit : sa première rubrique commence par son nom. */
export const subjectIn = (form: Pick<IcsForm, "kind" | "sections">, subjects: readonly IcsSubject[]): IcsSubject | undefined => {
  const head = form.sections[ICS_SECTIONS[form.kind][0]] ?? "";
  return [...subjects].sort((a, b) => b.label.length - a.label.length).find((s) => head.startsWith(s.label));
};

/** Le texte tient dans la rubrique : ce sont les lignes les plus anciennes, ou les dernières, qui partent. */
function fit(lines: readonly (string | false | undefined)[], keep: "first" | "last" = "first"): string {
  const rows = lines.filter((x): x is string => !!x);
  while (rows.length > 1 && rows.join("\n").length > ICS_LIMITS.section) {
    if (keep === "last") rows.shift();
    else rows.pop();
  }
  return rows.join("\n").slice(0, ICS_LIMITS.section);
}

const numbered = (lines: readonly string[]): string[] => lines.map((x, i) => `${i + 1}. ${x}`);
const ended = (s: string): string => (/[.!?…؟]$/u.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** Les rubriques d'un formulaire, écrites avec les données du moment. */
export function writeForm(kind: IcsKind, f: IcsFacts, words: IcsWords, subject?: string): Record<string, string> {
  const { w, d, n, when, role } = words;
  const l = d.line;
  const b = f.base;
  const r = resumeLines(b, words);
  const join = (xs: readonly (string | false | undefined)[]) => xs.filter(Boolean).join(l.sep);
  const seats = (xs: readonly IcsSeat[]) => xs.map((s) => tpl(w.seat, { role: s.role, name: s.name })).join(l.sep);

  const far = f.far.length > 0 ? tpl(w.far, { list: seats(f.far) }) : l.no_far;
  const posts = f.posts.map((p) => tpl(w.tactical, { zone: p.zone || l.whole, list: seats(p.seats) }));
  const civil = f.civil.length > 0 && tpl(w.civil, { list: seats(f.civil) });
  const unit = (u: IcsUnit) => tpl(w.unit, { name: u.name, corps: u.corps, n: n(u.strength), state: u.state.toLocaleLowerCase() });
  const task = (u: IcsUnit) => (u.task ? ended(tpl(w.unit_task, { name: u.name, task: u.task })) : tpl(w.unit_idle, { name: u.name }));
  const shelters = b.shelters.map((s) => tpl(w.shelter, { name: s.name, free: n(Math.max(0, s.capacity - s.occupants)), cap: n(s.capacity) }));
  const hospitals = f.hospitals.map((h) => ended(tpl(w.hospital, { name: join([h.name, h.city]), list: join([h.free === null ? w.beds_unknown : tpl(w.beds, { n: n(h.free) }), h.icu !== null && tpl(w.icu, { n: n(h.icu) }), h.coming > 0 && tpl(w.coming, { n: n(h.coming) })]) })));
  const points = f.points.map((p) => (p.open ? tpl(w.point, { name: p.name, n: n(p.waiting), red: n(p.red), yellow: n(p.yellow), green: n(p.green) }) : tpl(w.point_closed, { name: p.name })));
  const channels = f.channels.filter((c) => c.who.length > 0 || c.about).map((c) => ended(tpl(w.channel, { name: c.name, who: c.who.join(l.sep) || c.about })));
  const unsafe = !!b.damage && b.damage.out > 0 && tpl(w.unsafe, { n: n(b.damage.out) });
  const cadence = f.cadence > 0 && tpl(w.cadence, { n: n(f.cadence) });
  const pointDue = b.point?.nextAt && tpl(l.point_due, { when: when(b.point.nextAt) });

  const write: Record<IcsKind, () => Record<string, string>> = {
    "201": () => ({
      situation: fit(f.lines.situation),
      objectives: fit(numbered(f.lines.aims)),
      actions: fit([...f.lines.taken.slice(-6), ...f.lines.next.map((x) => tpl(w.todo, { text: x }))]),
      organization: fit([far, ...posts, civil]),
      resources: fit([...f.units.map(unit), b.forCivils && b.far && l.units_led, ...hospitals, ...shelters]),
    }),
    "202": () => ({
      objectives: fit(numbered(f.lines.aims)),
      emphasis: fit([r.effort, ...r.plans, ...f.lines.next.slice(0, 3)]),
      weather: fit([...r.hazards, r.calm]),
      safety: fit([r.cut, unsafe, r.traces, r.possible]),
    }),
    "203": () => ({
      command: fit([...f.far.slice(0, 1).map((s) => tpl(w.at_far, { ...s })), ...f.posts.flatMap((p) => p.seats.slice(0, 1).map((s) => tpl(w.at_post, { zone: p.zone || l.whole, ...s }))), ...f.civil.map((s) => tpl(w.seat, { ...s }))]),
      general: fit(f.far.slice(1).map((s) => tpl(w.at_far, { ...s }))),
      branches: fit([...f.posts.map((p) => tpl(w.branch, { zone: p.zone || w.whole, list: seats(p.seats), units: f.units.filter((u) => u.post === p.id).map((u) => u.name).join(l.sep) || w.no_unit })), ...f.units.filter((u) => !u.post).map((u) => tpl(w.unit_idle, { name: u.name }))]),
    }),
    "204": () => {
      const post = f.posts.find((p) => p.id === subject);
      const mine = f.units.filter((u) => !post || u.post === post.id || (!u.post && f.posts.length === 1));
      return {
        division: fit([post?.zone || w.whole, post && seats(post.seats)]),
        resources: fit(mine.map(unit)),
        work: fit(mine.map(task)),
        instructions: fit([r.traces, r.cut, unsafe, cadence]),
        communications: fit(channels),
      };
    },
    "205": () => ({
      channels: fit(channels),
      instructions: fit([cadence, pointDue]),
    }),
    "206": () => ({
      aid: fit(points),
      transport: fit([...f.convoys.map((c) => tpl(w.convoy, { name: c.name, from: c.from, to: c.to, state: join([w.convoy_state[c.state], c.state === "en_route" && c.at && tpl(w.eta, { when: when(c.at) })]) })), b.care && b.care.coming > 0 && tpl(w.on_road, { n: n(b.care.coming) })]),
      hospitals: fit(hospitals),
      procedures: "",
    }),
    "209": () => ({
      summary: fit(f.lines.situation),
      casualties: fit([r.toll, r.losses, r.care, r.homeless]),
      threats: fit([...r.hazards, r.calm, r.possible, r.damage, r.cut]),
      resources: fit([r.units, b.forCivils && b.far && l.units_led, r.careSites, r.shelters]),
      outlook: fit([...f.lines.next, r.beds]),
    }),
    "214": () => {
      const u = f.units.find((x) => unitKey(x.id) === subject);
      const rows = u ? u.times : f.log.filter((e) => e.role === subject);
      return {
        unit: u ? fit([u.name, ended(join([u.corps, tpl(w.strength, { n: n(u.strength) }), u.state.toLocaleLowerCase()]))]) : subject ? role(subject) : "",
        activities: fit(rows.map((e) => `${when(e.at)} : ${ended(e.text)}`), "last"),
      };
    },
  };
  return write[kind]();
}

const HOUR = 3_600_000;
/** Les deux relèves du jour, à l'heure du poste. */
const SHIFTS = [7, 19] as const;

/** La période en cours et la suivante, comptées depuis la déclaration : « J1 07:00 → 19:00 ». */
export function periodsOf(declared: number, now: number, day: (n: number) => string): [string, string] {
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const index = (t: number) => Math.round((midnight(t) - midnight(declared)) / (24 * HOUR));
  const start = new Date(now);
  const h = start.getHours();
  start.setHours(h < SHIFTS[0] ? SHIFTS[1] - 24 : h < SHIFTS[1] ? SHIFTS[0] : SHIFTS[1], 0, 0, 0);
  const next = (d: Date) => {
    const e = new Date(d);
    e.setHours(d.getHours() + 12);
    return e;
  };
  const clock = (t: number) => `${String(new Date(t).getHours()).padStart(2, "0")}:${String(new Date(t).getMinutes()).padStart(2, "0")}`;
  const name = (a: Date, z: Date) => {
    // La première période commence à la déclaration, pas à la relève d'avant.
    const from = Math.max(a.getTime(), Math.min(declared, now));
    const d = index(from);
    const e = index(z.getTime());
    return `${day(d)} ${clock(from)} → ${e === d ? "" : `${day(e)} `}${clock(z.getTime())}`;
  };
  const end = next(start);
  return [name(start, end), name(end, next(end))];
}
