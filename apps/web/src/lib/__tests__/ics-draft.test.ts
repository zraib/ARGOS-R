import { describe, expect, it } from "vitest";
import { buildBriefing, type BriefingFacts } from "@/lib/briefing";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { ICS_KINDS, ICS_LIMITS, ICS_SECTIONS } from "@/lib/ics";
import { periodsOf, subjectIn, subjectsOf, writeForm, type IcsFacts, type IcsWords } from "@/lib/ics-draft";

const W: IcsWords = {
  d: FR_MODULES.briefing,
  w: FR_MODULES.fiches.line,
  n: String,
  when: (at) => at.slice(11, 16),
  role: (r) => FR_MODULES.roles[r as "far_chef"] ?? r,
};

const BASE: BriefingFacts = {
  type: "earthquake", typeName: "Séisme", title: "Séisme M5.9", region: "Marrakech-Safi", severity: "Critique", declared: "1 janv., 06:42",
  toll: [{ label: "Décès", value: 3, dead: true }, { label: "Blessés", value: 20 }], missing: 0, losses: [],
  subs: [{ name: "Population isolée", critical: true }],
  damage: { total: 4, out: 2, roads: ["Pont d'Asni"], homeless: 12, todo: [] },
  care: { onSite: 5, coming: 2, admitted: 9 }, gaps: [], log: [], reports: [],
  hazards: [{ name: "Pluie", level: "orange", day: "demain", worsens: false }], possible: ["Réplique"],
  far: true, lead: "Col. Mansouri", zones: ["Rive gauche"], units: [{ corps: "FAR", onSite: true, civil: false }], unitsUnseen: false,
  sites: [{ name: "CHU", free: 20, tight: false, civil: true }], shelters: [{ name: "Foyer", occupants: 80, capacity: 100, civil: true }],
  traces: [{ label: "Zone de Tikht (zone interdite)", planned: false }], plans: [], requests: [],
};

const FACTS: IcsFacts = {
  base: BASE,
  lines: buildBriefing(BASE, W),
  far: [{ role: "Chef PC", name: "Col. Mansouri" }, { role: "Cellule logistique", name: "Cdt Idrissi" }],
  posts: [
    { id: "PCT-1", zone: "Rive gauche", seats: [{ role: "Chef PC", name: "Lcl Kettani" }] },
    { id: "PCT-2", zone: "Rive droite", seats: [{ role: "Chef PC", name: "Cdt Fassi" }] },
  ],
  civil: [{ role: "Wali", name: "M. Alaoui" }],
  units: [
    { id: "U2", name: "3e Bataillon du Génie", corps: "FAR", strength: 120, state: "Sur zone", post: "PCT-1", task: "Déblayer, Ijoukak", times: [{ at: "2027-01-01T07:10:00Z", text: "Ordre accepté" }, { at: "2027-01-01T09:00:00Z", text: "Sur zone" }] },
    { id: "U7", name: "7e Régiment", corps: "FAR", strength: 90, state: "Prévenue", times: [] },
  ],
  points: [{ name: "PMA Amizmiz", open: true, waiting: 5, red: 1, yellow: 2, green: 2 }, { name: "PMA Asni", open: false, waiting: 0, red: 0, yellow: 0, green: 0 }],
  convoys: [{ name: "EVASAN 1", from: "Amizmiz", to: "CHU", state: "en_route", at: "2027-01-01T11:30:00Z" }, { name: "EVASAN 2", from: "Asni", to: "CHU", state: "planned", at: "2027-01-01T12:30:00Z" }],
  hospitals: [{ name: "CHU", city: "Marrakech", free: 20, icu: 3, coming: 2 }, { name: "HMC", city: "Tikht", free: null, icu: null, coming: 0 }],
  channels: [{ name: "Commun", who: ["Col. Mansouri", "M. Alaoui"], about: "" }, { name: "PC tactique", who: [], about: "Le chef et ses équipes." }],
  log: [{ at: "2027-01-01T07:14:00Z", role: "far_chef", text: "PC FAR activé" }, { at: "2027-01-01T08:02:00Z", role: "pct_operations", text: "Piste coupée." }],
  cadence: 6,
};

describe("formulaires ICS — ce que la plateforme écrit d'avance", () => {
  it("écrit les rubriques de la nature, toutes et elles seules, sans trou ni gabarit oublié", () => {
    for (const kind of ICS_KINDS) {
      const subject = subjectsOf(kind, FACTS, W, "far_chef")[0]?.key;
      const out = writeForm(kind, FACTS, W, subject);
      expect(Object.keys(out)).toEqual([...ICS_SECTIONS[kind]]);
      expect(Object.values(out).join("\n")).not.toMatch(/undefined|NaN|\{\w+\}|\.\.(?!\.)/);
      for (const text of Object.values(out)) expect(text.length).toBeLessThanOrEqual(ICS_LIMITS.section);
    }
  });

  it("l'organisation nomme chaque poste, sa zone et les unités qu'il emploie", () => {
    const o = writeForm("203", FACTS, W);
    expect(o.command.split("\n")).toEqual(["PC FAR, Chef PC : Col. Mansouri", "PC tactique, Rive gauche, Chef PC : Lcl Kettani", "PC tactique, Rive droite, Chef PC : Cdt Fassi", "Wali : M. Alaoui"]);
    expect(o.general).toBe("PC FAR, Cellule logistique : Cdt Idrissi");
    expect(o.branches).toContain("Rive gauche : Chef PC : Lcl Kettani. Unités : 3e Bataillon du Génie.");
    expect(o.branches).toContain("7e Régiment : pas encore employée par un PC tactique.");
  });

  it("une affectation parle d'une zone : ses unités, leurs missions, ce qui y est en vigueur", () => {
    const subjects = subjectsOf("204", FACTS, W, "pct_chef");
    expect(subjects.map((s) => s.label)).toEqual(["Rive gauche", "Rive droite"]);
    const a = writeForm("204", FACTS, W, "PCT-1");
    expect(a.division.split("\n")[0]).toBe("Rive gauche");
    expect(a.work).toBe("3e Bataillon du Génie : Déblayer, Ijoukak.");
    expect(a.instructions).toContain("Zone de Tikht (zone interdite)");
    expect(writeForm("204", FACTS, W, "PCT-2").work).toBe("");
    expect(subjectIn({ kind: "204", sections: a }, subjects)?.key).toBe("PCT-1");
    expect(subjectIn({ kind: "204", sections: { division: "Ailleurs" } }, subjects)).toBeUndefined();
  });

  it("sans PC tactique, une affectation vaut pour toute l'opération et toutes ses unités", () => {
    const none = { ...FACTS, posts: [], units: FACTS.units.map(({ post: _, ...u }) => u) };
    expect(subjectsOf("204", none, W, "far_chef")).toEqual([{ key: "all", label: "Toute l'opération" }]);
    expect(writeForm("204", none, W, "all").resources.split("\n")).toHaveLength(2);
  });

  it("le journal d'activité suit un poste par la main courante, une unité par ses ordres", () => {
    const keys = subjectsOf("214", FACTS, W, "far_planification").map((s) => s.key);
    expect(keys).toEqual(["far_planification", "far_chef", "pct_operations", "unit:U2", "unit:U7"]);
    expect(writeForm("214", FACTS, W, "pct_operations").activities).toBe("08:02 : Piste coupée.");
    expect(writeForm("214", FACTS, W, "unit:U2")).toMatchObject({ activities: "07:10 : Ordre accepté.\n09:00 : Sur zone." });
  });

  it("le plan médical dit les points ouverts, les convois et les lits ; l'heure d'un convoi prévu n'est pas une arrivée", () => {
    const p = writeForm("206", FACTS, W);
    expect(p.aid.split("\n")).toEqual(["PMA Amizmiz, ouvert. En attente : 5. Triés depuis le début : rouge 1, jaune 2, vert 2.", "PMA Asni, fermé."]);
    expect(p.transport.split("\n")).toEqual(["EVASAN 1 : départ Amizmiz, destination CHU, en route, arrivée prévue 11:30.", "EVASAN 2 : départ Asni, destination CHU, prévu.", "Victimes en route vers un hôpital : 2."]);
    expect(p.hospitals).toBe("CHU, Marrakech : 20 lits libres, 3 en réanimation, blessés attendus : 2.\nHMC, Tikht : lits non déclarés.");
    expect(p.procedures).toBe("");
  });

  it("un texte trop long perd ses lignes les plus anciennes dans un journal, jamais une ligne coupée", () => {
    const log = Array.from({ length: 200 }, (_, i) => ({ at: `2027-01-01T08:${String(i % 60).padStart(2, "0")}:00Z`, role: "far_chef", text: `Ligne ${i} ${"x".repeat(40)}` }));
    const { activities } = writeForm("214", { ...FACTS, log }, W, "far_chef");
    expect(activities.length).toBeLessThanOrEqual(ICS_LIMITS.section);
    expect(activities).toContain("Ligne 199 ");
    expect(activities).not.toContain("Ligne 0 ");
  });
});

describe("formulaires ICS — la période", () => {
  const t = (d: number, h: number, min = 0) => new Date(2027, 0, d, h, min).getTime();
  const J = (n: number) => `J${n}`;

  it("propose la période qui court et la suivante, aux relèves de 7 h et 19 h", () => {
    expect(periodsOf(t(1, 6, 42), t(1, 13), J)).toEqual(["J0 07:00 → 19:00", "J0 19:00 → J1 07:00"]);
    expect(periodsOf(t(1, 6, 42), t(1, 22), J)).toEqual(["J0 19:00 → J1 07:00", "J1 07:00 → 19:00"]);
    expect(periodsOf(t(1, 6, 42), t(3, 2), J)).toEqual(["J1 19:00 → J2 07:00", "J2 07:00 → 19:00"]);
  });

  it("la première période commence à la déclaration", () => {
    expect(periodsOf(t(1, 6, 42), t(1, 6, 50), J)[0]).toBe("J0 06:42 → 07:00");
    expect(periodsOf(t(1, 9, 15), t(1, 10), J)[0]).toBe("J0 09:15 → 19:00");
  });
});
