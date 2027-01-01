// L'épreuve des moyens posée hors de toute fiche (ADR 0107) : l'adresse, la
// question, et l'ordre dans lequel l'écran lit le rapport du serveur.

import { describe, expect, it } from "vitest";
import {
  NO_TOLL,
  flawOf,
  holderHref,
  holdersOf,
  queryOf,
  questionOf,
  reinforcementsOf,
  sameQuestion,
  searchOf,
  tollValue,
  townNote,
  trialHref,
  verdictOf,
  type TrialReport,
} from "@/lib/trial";
import { opensHref, DEFAULT_FLAGS, type NavContext } from "@/lib/nav";
import { DEFAULT_ROLE_FEATURES } from "@/lib/data/users";
import type { TrialLine } from "@/lib/scenarios";

const REGIONS = ["Casablanca-Settat", "Marrakech-Safi", "Souss-Massa"];
const toll = { injured: 400, urgent: 40, dead: 30, sheltered: 2_000, units: 6 };

const line = (key: TrialLine["key"], need: number, region: number, country: number): TrialLine => ({
  key,
  need,
  region,
  country,
  gapRegion: Math.max(0, need - region),
  gapCountry: Math.max(0, need - country),
  counted: 10,
  silent: 0,
});

const report = (lines: TrialLine[], holders: TrialReport["holders"] = [], elsewhere: TrialReport["elsewhere"] = []): TrialReport => ({
  region: "Marrakech-Safi",
  toll,
  trial: { lines, unread: [] },
  holders,
  elsewhere,
  partial: false,
});

describe("la question et son adresse", () => {
  it("un nombre saisi reste dans les bornes du serveur", () => {
    expect(tollValue("injured", "1 250")).toBe(1_250);
    expect(tollValue("injured", "abc")).toBe(0);
    expect(tollValue("injured", "-5")).toBe(5); // le signe n'est pas un chiffre : il est ignoré
    expect(tollValue("injured", 12.6)).toBe(13);
    expect(tollValue("injured", "999999999")).toBe(200_000);
    expect(tollValue("units", "900")).toBe(500);
    expect(tollValue("dead", null)).toBe(0);
  });

  it("l'adresse porte la région et les seuls nombres posés, et se relit telle quelle", () => {
    const search = searchOf({ region: "Marrakech-Safi", toll: { ...NO_TOLL, injured: 400, sheltered: 2_000 } });
    expect(search).toBe("?region=Marrakech-Safi&injured=400&sheltered=2000");
    const back = questionOf(new URLSearchParams(search), REGIONS);
    expect(back).toEqual({ region: "Marrakech-Safi", toll: { ...NO_TOLL, injured: 400, sheltered: 2_000 } });
    expect(searchOf({ region: null, toll: NO_TOLL })).toBe("");
    expect(trialHref("Souss-Massa", toll)).toBe("/simulation/epreuve?region=Souss-Massa&injured=400&urgent=40&dead=30&sheltered=2000&units=6");
    expect(trialHref(null)).toBe("/simulation/epreuve");
  });

  it("une région que la station ne connaît pas est ignorée, le bilan reste", () => {
    expect(questionOf(new URLSearchParams("region=Atlantide&dead=3"), REGIONS)).toEqual({ region: null, toll: { ...NO_TOLL, dead: 3 } });
  });

  it("ce que le serveur refuserait n'est pas demandé", () => {
    expect(flawOf({ ...NO_TOLL, injured: 10, urgent: 11 })).toBe("urgent");
    expect(flawOf({ ...NO_TOLL, injured: 10, urgent: 10 })).toBeNull();
    expect(queryOf("Souss-Massa", { ...NO_TOLL, dead: 3 })).toEqual({ region: "Souss-Massa", dead: 3 });
  });

  it("deux questions se comparent nombre à nombre", () => {
    expect(sameQuestion({ region: "Souss-Massa", toll }, { region: "Souss-Massa", toll: { ...toll } })).toBe(true);
    expect(sameQuestion({ region: "Souss-Massa", toll }, { region: "Souss-Massa", toll: { ...toll, units: 7 } })).toBe(false);
    expect(sameQuestion({ region: "Souss-Massa", toll }, { region: null, toll })).toBe(false);
  });
});

describe("ce que le rapport conclut", () => {
  it("sans bilan, rien ; couvert par la région, il tient ; sinon le renfort, ou le pays entier qui ne suffit pas", () => {
    expect(verdictOf(report([line("beds", 0, 700, 6_000)]))).toBe("empty");
    expect(verdictOf(report([line("beds", 400, 700, 6_000), line("shelter", 0, 0, 0)]))).toBe("holds");
    expect(verdictOf(report([line("beds", 400, 700, 6_000), line("shelter", 2_000, 600, 2_600)]))).toBe("region");
    expect(verdictOf(report([line("beds", 400, 700, 6_000), line("morgue", 30, 20, 20)]))).toBe("country");
  });
});

describe("où sont les moyens, et qui peut renforcer", () => {
  const r = report(
    [line("beds", 400, 745, 6_965), line("intensive", 40, 12, 90), line("morgue", 0, 200, 400), line("shelter", 2_000, 600, 2_600), line("units", 6, 2, 3)],
    [
      { key: "beds", kind: "hospital", id: "HC072", name: "CHU Mohammed VI", free: 149 },
      { key: "beds", kind: "hospital", id: "HC073", name: "Hôpital Ibn Tofail", free: 126 },
      { key: "intensive", kind: "hospital", id: "HC073", name: "Hôpital Ibn Tofail", free: 12 },
      { key: "shelter", kind: "shelter", id: "S3", name: "Complexe sportif", free: 600 },
      { key: "units", kind: "unit", id: "U16", name: "Groupe sanitaire mobile", free: 1 },
      { key: "units", kind: "unit", id: "U17", name: "Escadron du Train", free: 1 },
    ],
    [
      { key: "intensive", region: "Casablanca-Settat", free: 60 },
      { key: "shelter", region: "Souss-Massa", free: 900 },
      { key: "shelter", region: "Casablanca-Settat", free: 300 },
      { key: "units", region: "Souss-Massa", free: 1 },
    ],
  );

  it("les besoins demandés, dans l'ordre de l'épreuve, avec ce que les moyens non nommés ont encore", () => {
    const needs = holdersOf(r);
    expect(needs.map((n) => n.line.key)).toEqual(["beds", "intensive", "shelter", "units"]);
    expect(needs[0].holders.map((h) => h.id)).toEqual(["HC072", "HC073"]);
    expect(needs[0].rest).toBe(745 - 149 - 126);
    expect(needs[1].rest).toBe(0);
    expect(needs[3].holders).toHaveLength(2);
  });

  it("les seuls besoins que la région ne couvre pas, avec ce qui resterait à trouver", () => {
    const gaps = reinforcementsOf(r);
    expect(gaps.map((g) => g.line.key)).toEqual(["intensive", "shelter", "units"]);
    expect(gaps[0]).toMatchObject({ left: 0 }); // 28 manquent, 60 ailleurs
    expect(gaps[1].regions.map((x) => x.region)).toEqual(["Souss-Massa", "Casablanca-Settat"]);
    expect(gaps[1].left).toBe(1_400 - 900 - 300);
    expect(gaps[2]).toMatchObject({ left: 3 }); // 4 manquent, une seule unité prête ailleurs
    expect(reinforcementsOf(report([line("beds", 400, 745, 6_965)]))).toEqual([]);
  });
});

describe("la fiche d'un moyen nommé", () => {
  it("s'ouvre dans son registre de Capacité", () => {
    expect(holderHref({ kind: "hospital", id: "HC072" })).toBe("/capacite/hospinet?hopital=HC072");
    expect(holderHref({ kind: "shelter", id: "S3" })).toBe("/capacite/abris?abri=S3");
    expect(holderHref({ kind: "morgue", id: "M 1" })).toBe("/capacite/morgue?site=M%201");
    expect(holderHref({ kind: "unit", id: "U16" })).toBe("/capacite/opsnet?unite=U16");
  });

  it("porte sa ville sous son nom, sauf quand le nom la dit déjà", () => {
    expect(townNote({ name: "Hôpital Mohammed V", town: "Safi" })).toBe("Safi");
    expect(townNote({ name: "Escadron du Train — Marrakech", town: "Marrakech" })).toBeUndefined();
    expect(townNote({ name: "Centre communal de Kelaa", town: "Kelâa" })).toBeUndefined();
    expect(townNote({ name: "Camp de toile" })).toBeUndefined();
  });

  it("mène à un écran que le menu connaît", () => {
    const ctx: NavContext = { role: "coia", flags: DEFAULT_FLAGS, roleFeatures: DEFAULT_ROLE_FEATURES, permissions: "*" };
    for (const kind of ["hospital", "shelter", "morgue", "unit"] as const) expect(opensHref(holderHref({ kind, id: "X" }), ctx), kind).toBe(true);
    // Un compte qui ne lit pas Hospinet ne reçoit pas de lien vers une fiche d'hôpital.
    const sans: NavContext = { ...ctx, role: "pco_communication", permissions: ["scenarios:view"] as unknown as NavContext["permissions"] };
    expect(opensHref(holderHref({ kind: "hospital", id: "X" }), sans)).toBe(false);
  });
});
