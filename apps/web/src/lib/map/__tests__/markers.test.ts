import { describe, expect, it } from "vitest";
import { AR_MODULES } from "@/lib/i18n/modules.ar";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { AR_DICT } from "@/lib/i18n/translations.ar";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import {
  acftMarkerName,
  fieldMarkerName,
  hospMarkerName,
  incidentPin,
  incidentMarkerName,
  postMarkerName,
  sevDigit,
  unitMarkerName,
  convoyPin,
  healthPin,
  shelterPin,
  unitPin,
  vehMarkerName,
  type MarkerWording,
} from "@/lib/map/markers";
import { pinHTML } from "@/lib/map/pins";
import type { FieldHospital, Hospital, Incident, Unit } from "@/lib/types";

const FR: MarkerWording = { t: FR_DICT, c: FR_MODULES.carte, sante: FR_MODULES.sante, moyens: FR_MODULES.moyens };
const AR: MarkerWording = { t: AR_DICT, c: AR_MODULES.carte, sante: AR_MODULES.sante, moyens: AR_MODULES.moyens };

const incident = (over: Partial<Incident>): Incident =>
  ({ id: "INC-1", titre: "Crue de l'Ourika", sev: "high", st: "prog", ll: [-7.9, 31.3], type: "flood", region: "Marrakech-Safi" , ...over }) as Incident;

const html = (i: Incident) => pinHTML(incidentPin(i, undefined));

describe("repère d'opération : la gravité se lit sans la couleur", () => {
  it("chiffre la gravité : 3 critique, 2 modérée, 1 faible", () => {
    expect(sevDigit("high")).toBe(3);
    expect(sevDigit("medium")).toBe(2);
    expect(sevDigit("low")).toBe(1);
  });

  it("porte le chiffre en pastille, et une coche quand l'opération est close", () => {
    expect(html(incident({ sev: "high" }))).toMatch(/data-sev[^>]*>3</);
    expect(html(incident({ sev: "medium" }))).toMatch(/data-sev[^>]*>2</);
    expect(html(incident({ sev: "low" }))).toMatch(/data-sev[^>]*>1</);
    const closed = html(incident({ sev: "high", st: "closed" }));
    expect(closed).toContain("data-clos");
    expect(closed).not.toContain("data-sev");
  });

  it("garde le chiffre sur le pictogramme réglementaire d'un incident NRBC", () => {
    expect(html(incident({ sev: "medium", nrbc: { family: "C" } as Incident["nrbc"] }))).toMatch(/data-sev[^>]*>2</);
  });

  it("n'injecte pas un titre saisi", () => {
    expect(html(incident({ titre: "<img onerror=x>" }))).not.toContain("<img");
  });
});

describe("la forme dit le côté, la pastille dit l'état", () => {
  it("carré arrondi pour le militaire, rond pour le civil, goutte pour une opération", () => {
    expect(incidentPin(incident({}), undefined).shape).toBe("drop");
    expect(unitPin({ id: "U", nom: "", corps: "far" }).shape).toBe("square");
    expect(unitPin({ id: "U", nom: "", corps: "pc" }).shape).toBe("round");
    expect([healthPin("mil").shape, healthPin("mil_field").shape, healthPin("civ").shape, healthPin("civ_field").shape]).toEqual(["square", "square", "round", "round"]);
  });

  it("un abri écrit son remplissage dès qu'il est sous tension", () => {
    const at = (occupants: number) => shelterPin({ nom: "", capacity: 100, occupants, side: "civil" }).badge?.text;
    expect([at(10), at(100)]).toEqual([undefined, "100%"]);
  });

  it("un convoi en retard le dit ; une position estimée n'est qu'un contour", () => {
    const pin = (delayMin: number, source: string) => convoyPin({ id: "TR-1", delayMin, position: { source } });
    expect(pin(0, "report")).toMatchObject({ hollow: false });
    expect(pin(0, "report").badge).toBeUndefined();
    expect(pin(12, "tracker").badge?.text).toBe("!");
    expect(pin(0, "estimate").hollow).toBe(true);
  });
});

describe("noms des repères, lus par les lecteurs d'écran", () => {
  it("nomme un incident par son titre, sa gravité et son état", () => {
    expect(incidentMarkerName(incident({}), FR)).toBe("Crue de l'Ourika — incident, gravité Critique, En cours");
    expect(incidentMarkerName(incident({ sev: "low", st: "closed" }), FR)).toBe("Crue de l'Ourika — incident, gravité Faible, Clôturé");
    expect(incidentMarkerName(incident({ titre: "" }), FR)).toContain("INC-1");
  });

  it("écrit le nom dans la langue reçue", () => {
    const nom = incidentMarkerName(incident({}), AR);
    expect(nom).toContain("Crue de l'Ourika");
    expect(nom).toContain(AR_DICT.sev_high);
    expect(nom).toContain(AR_DICT.st_prog);
  });

  it("nomme une unité par son nom et sa disponibilité", () => {
    const u = { id: "U-12", nom: "3e bataillon du génie", dispo: "ready", corps: "far" } as Unit;
    expect(unitMarkerName(u, FR)).toBe(`3e bataillon du génie — unité, militaire, ${FR_DICT.u_ready}`);
    expect(unitMarkerName({ ...u, corps: "pc" }, FR)).toContain("civil");
  });

  it("nomme un établissement de santé par son nom et son type, dans la langue de l'écran", () => {
    const chu = { id: "H-1", nom: "CHU Mohammed VI", kind: "civ_univ" } as Hospital;
    expect(hospMarkerName(chu, FR)).toBe("CHU Mohammed VI — Hôpital universitaire civil");
    expect(hospMarkerName(chu, AR)).toBe(`CHU Mohammed VI — ${AR_MODULES.sante.kind_long.civ_univ}`);
    // Un type saisi librement est une donnée : il s'affiche tel quel.
    expect(hospMarkerName({ ...chu, type: "Clinique privée" } as Hospital, AR)).toBe("CHU Mohammed VI — Clinique privée");
    const hmc = { nom: "HMC Amizmiz", kind: "mil_field" } as FieldHospital;
    expect(fieldMarkerName(hmc, FR)).toBe("HMC Amizmiz — Hôpital de campagne militaire");
  });

  it("nomme un poste, un convoi et un aéronef", () => {
    expect(postMarkerName("PCO", undefined, FR)).toBe("PCO — poste d'opération");
    expect(postMarkerName("ABRI", "Lycée Ibn Sina", FR)).toBe("ABRI Lycée Ibn Sina — poste d'opération");
    expect(vehMarkerName({ id: "TR-1", label: "Convoi Alpha" }, FR)).toBe("Convoi Alpha — convoi");
    expect(vehMarkerName({ id: "TR-1", label: "" }, FR)).toBe("TR-1 — convoi");
    expect(acftMarkerName("Canadair 01", "airborne", FR)).toBe("Canadair 01 — aéronef, en vol");
    expect(acftMarkerName("Canadair 01", "no_signal", FR)).toBe(`Canadair 01 — aéronef, ${FR_DICT.acft_no_signal}`);
  });
});
