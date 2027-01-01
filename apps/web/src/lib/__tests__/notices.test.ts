import { describe, expect, it } from "vitest";
import { OPERATIONS_FR } from "@/lib/i18n/areas/operations.fr";
import { DEMANDES_FR } from "@/lib/i18n/areas/demandes.fr";
import { ORDRES_FR } from "@/lib/i18n/areas/ordres.fr";
import { BONS_FR } from "@/lib/i18n/areas/bons.fr";
import { DECES_FR } from "@/lib/i18n/areas/deces.fr";
import { FR_MODULES } from "@/lib/i18n/modules.fr";
import { COMMS_FR } from "@/lib/i18n/areas/comms.fr";
import { CONDUITE_FR } from "@/lib/i18n/areas/conduite.fr";
import { EVACUATION_FR } from "@/lib/i18n/areas/evacuation.fr";
import { POINTS_FR } from "@/lib/i18n/areas/points.fr";
import { COMMUNIQUES_FR } from "@/lib/i18n/areas/communiques.fr";
import { TRACES_FR } from "@/lib/i18n/areas/traces.fr";
import { EXERCICE_FR } from "@/lib/i18n/areas/exercice.fr";
import { FAMILLES_FR } from "@/lib/i18n/areas/familles.fr";
import { DISPOSITIF_FR } from "@/lib/i18n/areas/dispositif.fr";
import { ANTICIPATION_FR } from "@/lib/i18n/areas/anticipation.fr";
import { VEILLE_FR } from "@/lib/i18n/areas/veille.fr";
import { MOYENS_FR } from "@/lib/i18n/areas/moyens.fr";
import { FR_DICT } from "@/lib/i18n/translations.fr";
import { mergeNotice, noticeEntity, noticeText, noticeTime, unseenNotices } from "@/lib/notices";
import type { MyEntity, Notice } from "@/lib/types";

const AREAS = { briefing: FR_MODULES.briefing, fiches: FR_MODULES.fiches, ics: FR_MODULES.ics, anticipation: ANTICIPATION_FR, bons: BONS_FR, veille: VEILLE_FR, deces: DECES_FR, operations: OPERATIONS_FR, moyens: MOYENS_FR, dispositif: DISPOSITIF_FR, demandes: DEMANDES_FR, ordres: ORDRES_FR, points: POINTS_FR, communiques: COMMUNIQUES_FR, evacuation: EVACUATION_FR, conduite: CONDUITE_FR, familles: FAMILLES_FR, comms: COMMS_FR, traces: TRACES_FR, exercice: EXERCICE_FR, roles: FR_MODULES.roles };
const n = (id: string): Notice => ({ id, at: "2026-09-10T08:05:00Z", kind: "incident_declared", incidentId: "INC-1", titre: "Crue", region: "Casablanca-Settat", ll: [-7.6, 33.58], sev: "medium", type: "flood" });

describe("alertes adressées", () => {
  it("ne compte que celles qui n'ont pas été ouvertes", () => {
    expect(unseenNotices([n("a"), n("b"), n("c")], ["b"]).map((x) => x.id)).toEqual(["a", "c"]);
  });
  it("une alerte reçue se place en tête, jamais deux fois", () => {
    const base = [n("a")];
    expect(mergeNotice(base, n("b")).map((x) => x.id)).toEqual(["b", "a"]);
    expect(mergeNotice(base, n("a")).map((x) => x.id)).toEqual(["a"]);
  });
  it("l'heure se lit en local, et un horodatage illisible ne casse rien", () => {
    expect(noticeTime("2026-09-10T08:05:00")).toBe("08:05");
    expect(noticeTime("n'importe quoi")).toBe("—");
  });
  it("une demande de moyens dit qui demande ; sa réponse dit laquelle", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", needId: "REQ-1", incidentId: "INC-1", label: "Deux citernes" };
    const dit = (n: Notice) => noticeText(n, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, kind: "means_requested", urgency: "high", from: "civil", byName: "A. Naciri" })).toEqual({ title: "Deux citernes", what: "Le PC opérationnel demande un moyen", detail: "A. Naciri" });
    expect(dit({ ...base, kind: "means_answered", outcome: "refused", detail: "Déjà engagées" }).what).toBe("Demande refusée : Déjà engagées");
    expect(dit({ ...base, kind: "means_answered", outcome: "forwarded", detail: "coia" }).what).toBe("Demande transmise au COIA");
    expect(dit({ ...base, kind: "means_overdue", urgency: "urgent", level: "far", minutes: 15 }).what).toBe("Sans réponse au PC FAR depuis 15 min");
    expect(dit(n("a"))).toMatchObject({ title: "Crue", detail: "Casablanca-Settat" });
  });
  it("un ordre dit à l'unité ce qu'elle reçoit, et au PC FAR qui lui prend une unité", () => {
    const dit = (n: Notice) => noticeText(n, FR_DICT, "fr", AREAS);
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "order" as const, missionId: "M-0004", incidentId: "INC-1", unitId: "U3", unit: "7e RA", byName: "Gén. A. Berrami" };
    expect(dit({ ...base, step: "impeded", note: "Panne" })).toEqual({ title: "7e RA", what: "Empêchement signalé · Gén. A. Berrami · Panne", detail: "INC-1" });
    expect(dit({ ...base, step: "taken", note: "INC-9" }).what).toBe("Change d'incident · Gén. A. Berrami l'affecte à INC-9");
  });
  it("une fonction qui change de mains dit laquelle, à celui qui la prend et à son chef", () => {
    const dit = (n: Notice) => noticeText(n, FR_DICT, "fr", AREAS).what;
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "command" as const, incidentId: "INC-1", titre: "Séisme", byName: "A. Berrami" };
    const seat = { name: "R. Benjelloun", role: "far_chef" };
    expect(dit({ ...base, step: "designated", seat })).toBe("A. Berrami vous désigne\u00a0: PC FAR · Chef PC");
    expect(dit({ ...base, step: "designated" })).toBe("A. Berrami vous engage sur l'opération");
    expect(dit({ ...base, step: "relieved" })).toBe("A. Berrami vous retire de l'opération");
    expect(dit({ ...base, step: "left", seat })).toBe("R. Benjelloun laisse une fonction à pourvoir\u00a0: PC FAR · Chef PC");
  });
  it("un danger identifié dit la substance dans la langue du poste, et la distance à tenir", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "hazard" as const, incidentId: "INC-1", titre: "Fuite au port", byName: "Cdt H. Amrani" };
    const chlore = { family: "C" as const, substance: { fr: "Chlore", en: "Chlorine", ar: "الكلور" }, isolationM: 1000 };
    expect(noticeText({ ...base, ...chlore }, FR_DICT, "fr", AREAS)).toEqual({ title: "Fuite au port", what: "Danger identifié\u00a0: Chlore · isolement 1000 m · Cdt H. Amrani", detail: "INC-1" });
    expect(noticeText({ ...base, ...chlore }, FR_DICT, "en", AREAS).what).toContain("Chlorine");
    expect(noticeText({ ...base, family: "R" }, FR_DICT, "fr", AREAS).what).toBe("Danger identifié\u00a0: Radiologique · Cdt H. Amrani");
  });
  it("une région qui monte dit son niveau, puis chaque aléa, son jour et sa province", () => {
    const n: Notice = {
      id: "x", at: "2027-01-01T08:00:00Z", kind: "watch", region: "Fès-Meknès", level: 3,
      hazards: [
        { hazard: "rain", level: 3, date: "2027-01-04", province: "Taounate" },
        { hazard: "wind", level: 3, date: "2027-01-03", province: "Ifrane" },
      ],
    };
    expect(noticeText(n, FR_DICT, "fr", AREAS)).toEqual({ title: "Fès-Meknès", what: "Vigilance orange · Pluie lun. 4, Taounate · Vent dim. 3, Ifrane" });
  });
  it("un plan déclenché dit combien d'actions reviennent à celui qui la reçoit", () => {
    const n: Notice = { id: "N-1", at: "2026-12-15T09:00:00.000Z", kind: "plan", step: "triggered", planId: "PL-014", name: "ORSEC Séisme", tasks: 2, incidentId: "INC-2616", byName: "Wali" };
    expect(noticeText(n, FR_DICT, "fr", AREAS)).toEqual({ title: "ORSEC Séisme", what: "Plan déclenché par Wali. Actions à votre charge\u00a0: 2", detail: "INC-2616" });
    expect(noticeText({ ...n, step: "stood_down" }, FR_DICT, "fr", AREAS).what).toMatch(/^Plan levé par Wali/);
  });

  it("un site dit ce qu'il est et ce qu'il devient ; un moyen partagé, qui le partage", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "means" as const, meansId: "MM1", incidentId: "INC-1", name: "Morgue mobile du port", byName: "Gén. T. Mansouri" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "opened", means: "morgue" })).toEqual({ title: "Morgue mobile du port", what: "Morgue · Sert désormais l'opération · Gén. T. Mansouri", detail: "INC-1" });
    expect(dit({ ...base, step: "shared", means: "morgue" }).what).toBe("Morgue · Moyen militaire partagé avec vous par Gén. T. Mansouri");
  });
  it("un compte rendu dit l'état et les besoins ; un point, à qui le PC FAR s'adresse", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", incidentId: "INC-1", byName: "Cdt B. Haddad" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, kind: "sitrep_due", nom: "HMC d'Amizmiz" })).toEqual({ title: "HMC d'Amizmiz", what: "Cdt B. Haddad attend votre compte rendu" });
    expect(dit({ ...base, kind: "sitrep", sitrepId: "SIT-0007", nom: "HMC d'Amizmiz", state: "overwhelmed", note: "Six lits" })).toEqual({ title: "HMC d'Amizmiz", what: "Compte rendu : entité débordée · Cdt B. Haddad · Six lits", detail: "INC-1" });
    expect(dit({ ...base, kind: "point", pointId: "PS-0003", titre: "Séisme", audience: "civil", state: "strained" }).what).toBe("Point de situation du PC FAR · Tendue · Cdt B. Haddad");
    expect(dit({ ...base, kind: "point", pointId: "PS-0004", titre: "Séisme", audience: "coia", state: "strained", desk: "pco" }).what).toBe("Synthèse du PC opérationnel · Tendue · Cdt B. Haddad");
  });
  it("une route qui se ferme devant un convoi dit ce qui la coupe, et l'itinéraire", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "convoy" as const, movementId: "TR-4", label: "Ravitaillement LOG-3", incidentId: "INC-1", road: "Accès par Asni", tracingId: "TRC-8", byName: "Cdt H. Amrani" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "barred", bar: "Pont d'Ijoukak" })).toEqual({ title: "Ravitaillement LOG-3", what: "Route coupée par Pont d'Ijoukak · itinéraire Accès par Asni · Cdt H. Amrani", detail: "INC-1" });
    expect(dit({ ...base, step: "road_closed" }).what).toBe("Son itinéraire est fermé · itinéraire Accès par Asni · Cdt H. Amrani");
  });
  it("un corps annoncé dit d'où il vient et quelle morgue l'attend, sans nom", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "body" as const, recordId: "MR-7", reference: "MR-0007", morgueId: "M3", morgue: "IML Marrakech", from: "HMC d'Amizmiz", byName: "Méd. Cdt N. Zerouali", incidentId: "INC-1" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "announced" })).toEqual({ title: "MR-0007", what: "Corps annoncé pour IML Marrakech, depuis HMC d'Amizmiz · Méd. Cdt N. Zerouali", detail: "INC-1" });
    expect(dit({ ...base, step: "received", byName: "J. Bouzid" }).what).toBe("Corps reçu par IML Marrakech · J. Bouzid");
  });
  it("un lit demandé dit la victime, l'établissement et qui répond ; un refus nomme le suivant", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "bed" as const, victimId: "TV-3", tag: "T-1003", color: "red" as const, site: "HMI Marrakech", byName: "Cdt Z. Lahlou" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "asked" })).toEqual({ title: "T-1003 · Rouge", what: "Lit demandé à HMI Marrakech par Cdt Z. Lahlou" });
    expect(dit({ ...base, step: "refused", note: "Bloc saturé", next: "CHU Mohammed VI" }).what).toBe("HMI Marrakech ne peut pas la recevoir\u00a0: Bloc saturé · ensuite, CHU Mohammed VI");
  });
  it("une piste pour un proche dit où elle mène ; ce qu'on apprend ensuite rappelle la famille", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "relative" as const, requestId: "RP-0001", incidentId: "INC-1", sought: "Hassan Aït Lahcen", place: "Camp d'Amizmiz", state: "sheltered" as const };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "hit" })).toEqual({ title: "Hassan Aït Lahcen", what: "Nouvelle piste\u00a0: Hébergée, Camp d'Amizmiz", detail: "INC-1" });
    expect(dit({ ...base, step: "outcome", state: "injured", place: "CHU Mohammed VI" }).what).toContain("La famille est à rappeler");
  });
  it("un communiqué dit à qui c'est le tour ; renvoyé, il dit pourquoi", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "release" as const, releaseId: "CP-0002", incidentId: "INC-1", titre: "Trois abris ouverts", byName: "I. Ouazzani" };
    const dit = (x: Notice) => noticeText(x, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "approval" })).toEqual({ title: "Trois abris ouverts", what: "Communiqué à approuver, de I. Ouazzani", detail: "INC-1" });
    expect(dit({ ...base, step: "returned", byName: "F. Chafik", note: "Nommer les communes" }).what).toBe("Communiqué renvoyé par F. Chafik · Nommer les communes");
  });
  it("un bon de travail dit l'étape, l'unité, qui et pourquoi (ADR 0066)", () => {
    const base = { id: "x", at: "2026-12-31T08:00:00Z", kind: "work_order", orderId: "WO-2210", subject: "Purge du circuit", unit: "7e RA" };
    const dit = (n: object) => noticeText(n as Notice, FR_DICT, "fr", AREAS);
    expect(dit({ ...base, step: "returned", byName: "F. Alaoui", note: "Fuite au raccord" })).toEqual({ title: "Purge du circuit", what: "Travail à reprendre · 7e RA · F. Alaoui · Fuite au raccord", detail: "WO-2210" });
    expect(dit({ ...base, step: "late", byName: "" }).what).toBe("Travail en retard · 7e RA");
  });
  it("le dispositif, un signalement et le niveau d'alerte disent qui a fait quoi", () => {
    const dit = (n: Notice) => noticeText(n, FR_DICT, "fr", AREAS);
    const base = { id: "x", at: "2026-12-31T08:00:00Z", incidentId: "INC-1", titre: "Feu de forêt", byName: "Wali S. Guerraoui" };
    expect(dit({ ...base, kind: "command", step: "requested", note: "Route coupée" } as Notice)).toEqual({ title: "Feu de forêt", what: "Wali S. Guerraoui demande le dispositif militaire", detail: "Route coupée" });
    expect(dit({ ...base, kind: "signal", step: "rejected", signalId: "SIG-1", region: "Fès-Meknès", note: "Fausse alerte" } as Notice)).toMatchObject({ detail: "Fausse alerte" });
    expect(dit({ id: "y", at: base.at, kind: "alert_level", level: 3, from: 2, byName: "Gén. A. Berrami", note: "Répliques attendues" })).toEqual({ title: "Niveau d'alerte Vigilance renforcée, fixé par Gén. A. Berrami", what: "Répliques attendues" });
  });

  it("l'alerte de l'autre entité du compte dit laquelle ouvrir (ADR 0058)", () => {
    const h4: MyEntity = { role: "resp_hospital", kind: "hospital", id: "H4", name: "HMI" };
    const fh2: MyEntity = { role: "resp_field_hospital", kind: "field_hospital", id: "FH-2", name: "HMC" };
    const held = [h4, fh2];
    const bed = (about?: string[]) => ({ id: "x", at: "", kind: "bed", step: "asked", ...(about ? { about } : {}) }) as unknown as Notice;
    expect(noticeEntity(bed(["FH-2"]), held, h4)).toBe(fh2);
    // Déjà au bon endroit, ou concerné des deux côtés : on ne le déplace pas.
    expect(noticeEntity(bed(["FH-2"]), held, fh2)).toBeNull();
    expect(noticeEntity(bed(["FH-2", "H4"]), held, h4)).toBeNull();
    // Rien de ce compte, rien du tout, ou un rôle actif sans entité.
    expect(noticeEntity(bed(["H9"]), held, h4)).toBeNull();
    expect(noticeEntity(bed(), held, h4)).toBeNull();
    expect(noticeEntity(bed(["FH-2"]), held, null)).toBeNull();
    // Un parc porte l'identifiant de son unité : l'ordre s'ouvre sur l'unité.
    const unit: MyEntity = { role: "resp_unit", kind: "unit", id: "U2", name: "7e RA" };
    const park: MyEntity = { role: "resp_equipment", kind: "equipment", id: "U2", name: "Parc" };
    const order = { id: "o", at: "", kind: "order", about: ["U2"] } as unknown as Notice;
    expect(noticeEntity(order, [unit, park], park)).toBe(unit);
  });
});
