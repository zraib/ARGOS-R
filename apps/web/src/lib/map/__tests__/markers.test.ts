import { describe, expect, it } from "vitest";
import { AR_MODULES } from "@/lib/i18n/modules.ar";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { AR_DICT } from "@/lib/i18n/translations.ar";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import {
  acftMarkerName,
  fieldMarkerName,
  hospMarkerName,
  incMarkerHTML,
  incidentMarkerName,
  postMarkerName,
  sevDigit,
  unitMarkerName,
  vehMarkerHTML,
  vehMarkerName,
  type MarkerWording,
} from "@/lib/map/markers";
import type { FieldHospital, Hospital, Incident, Unit } from "@/lib/types";

const FR: MarkerWording = { t: FR_DICT, c: FR_MODULES.carte, sante: FR_MODULES.sante, moyens: FR_MODULES.moyens };
const AR: MarkerWording = { t: AR_DICT, c: AR_MODULES.carte, sante: AR_MODULES.sante, moyens: AR_MODULES.moyens };

const incident = (over: Partial<Incident>): Incident =>
  ({ id: "INC-1", titre: "Crue de l'Ourika", sev: "high", st: "prog", ll: [-7.9, 31.3], type: "flood", region: "Marrakech-Safi" , ...over }) as Incident;

/** Ce que porte le repère pour dire la gravité sans la couleur : la balise marquée `data-sev` et son texte. */
const cue = (html: string) => {
  const m = /<(\w+) data-sev[^>]*>([^<]*)/.exec(html);
  return { tag: m?.[1], text: m?.[2] ?? "" };
};

describe("repère d'incident : la gravité se lit sans la couleur", () => {
  it("chiffre la gravité : 3 critique, 2 modérée, 1 faible", () => {
    expect(sevDigit("high")).toBe(3);
    expect(sevDigit("medium")).toBe(2);
    expect(sevDigit("low")).toBe(1);
  });

  it("porte le chiffre dans le triangle, et une coche quand l'incident est clôturé", () => {
    expect(cue(incMarkerHTML(incident({ sev: "high" }), false))).toEqual({ tag: "text", text: "3" });
    expect(cue(incMarkerHTML(incident({ sev: "medium" }), false))).toEqual({ tag: "text", text: "2" });
    expect(cue(incMarkerHTML(incident({ sev: "low" }), false))).toEqual({ tag: "text", text: "1" });
    expect(cue(incMarkerHTML(incident({ sev: "high", st: "closed" }), false)).tag).toBe("path");
  });

  it("porte le chiffre en pastille sur le pictogramme d'un incident NRBC", () => {
    const nrbc = incident({ sev: "medium", nrbc: { family: "C" } as Incident["nrbc"] });
    const c = cue(incMarkerHTML(nrbc, false));
    expect(c).toEqual({ tag: "span", text: "2" });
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

  it("un convoi en retard passe à l'ambre ; une position estimée n'est qu'un contour", () => {
    const html = (delayMin: number, source: string) => vehMarkerHTML({ id: "TR-1", delayMin, position: { source } }, false);
    expect(html(0, "report")).toContain("background:#3B82F6");
    expect(html(12, "tracker")).toContain("background:#F59E0B");
    expect(html(0, "estimate")).toContain("background:transparent");
    expect(html(0, "estimate")).toContain("border:2px solid #3B82F6");
  });
});
