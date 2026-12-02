import { describe, expect, it } from "vitest";
import { fallbackJustification, rankHospitals, type JustificationWording } from "@/lib/ai/llmHospinetAffecteur";
import { formatNumber, formatPercent } from "@/lib/i18n/format";
import { SANTE_FR } from "@/lib/i18n/areas/sante.fr";
import { SANTE_EN } from "@/lib/i18n/areas/sante.en";
import { SANTE_AR } from "@/lib/i18n/areas/sante.ar";
import type { Hospital, HospitalServiceKey, Lang } from "@/lib/types";

// Le classement Hospinet est ANTÉRIEUR à ce filet : on épingle ses propriétés
// visibles avant toute découpe de `assistant.ts` ou du store.
const hop = (id: string, ll: [number, number], lits: number, occ: number): Hospital => ({
  id, nom: id, ville: "—", lits, occ, rea: 10, reaOcc: 4, staff: 50, amb: 2, heli: 0, x: 0, y: 0, ll,
  reportedAt: "2026-12-01T08:00:00Z",
});
const CASA: [number, number] = [-7.59, 33.57];
const TANGER: [number, number] = [-5.8, 35.77];

describe("rankHospitals", () => {
  it("exclut durement un hôpital saturé (≥ 96 %)", () => {
    const r = rankHospitals({ ll: CASA, victims: 20, services: ["urgences"] }, [hop("sature", CASA, 100, 97), hop("ok", CASA, 100, 60)]);
    expect(r.rows.map((x) => x.score >= 0 && x)).toBeTruthy();
    expect(JSON.stringify(r.rows)).not.toContain('"sature"');
  });

  it("respecte le rayon", () => {
    const r = rankHospitals({ ll: CASA, victims: 20, services: ["urgences"], radiusKm: 50 }, [hop("loin", TANGER, 200, 40), hop("pres", CASA, 200, 40)]);
    expect(JSON.stringify(r.rows)).not.toContain('"loin"');
  });

  it("ne propose pas un établissement qui n'a pas déclaré son occupation", () => {
    // Sans déclaration, `occ` vaut 0 faute de mieux : ce ne sont pas 200 lits libres.
    const { reportedAt: _r, ...muet } = hop("muet", CASA, 200, 0);
    const r = rankHospitals({ ll: CASA, victims: 20, services: ["urgences"] }, [muet, hop("declare", CASA, 100, 60)]);
    expect(r.rows.map((x) => (x.hospital as Hospital).id)).toEqual(["declare"]);
    expect(rankHospitals({ ll: CASA, victims: 20, services: ["urgences"] }, [muet]).rows).toEqual([]);
  });

  it("rend les lignes triées par score décroissant", () => {
    const r = rankHospitals({ ll: CASA, victims: 20, services: ["urgences"] }, [hop("a", CASA, 100, 90), hop("b", CASA, 100, 60), hop("c", TANGER, 100, 60)]);
    const scores = r.rows.map((x) => x.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("lit les services déclarés : un service non déclaré compte comme absent", () => {
    const need = { ll: CASA, victims: 20, services: ["urgences"] };
    const sans = rankHospitals(need, [hop("a", CASA, 100, 60)]);
    expect(sans.rows[0].svcDetail[0]).toMatchObject({ present: false, free: 0 });
    const avec = rankHospitals(need, [hop("a", CASA, 100, 60)], [], { a: [{ nom: "Urgences", lits: 20, occ: 5 }] });
    expect(avec.rows[0].svcDetail[0]).toMatchObject({ present: true, free: 15 });
    expect(avec.rows[0].breakdown.service).toBeGreaterThan(sans.rows[0].breakdown.service);
  });
});

// La justification calculée s'écrit dans la langue de l'écran : phrases du
// dictionnaire, nombres des formateurs reçus.
describe("fallbackJustification", () => {
  const wording = (lang: Lang): JustificationWording => ({
    t: { fr: SANTE_FR, en: SANTE_EN, ar: SANTE_AR }[lang].af_just,
    n: (v) => formatNumber(v, undefined, lang),
    pct: (p) => formatPercent(p, 0, lang),
  });
  /** Espaces insécables ramenées à l'espace simple, pour comparer des phrases. */
  const plat = (s: string) => s.replace(/[  ]/g, " ");
  const besoin = { ll: CASA, victims: 20, services: ["urgences"] as HospitalServiceKey[] };

  it("classement vide : dit le rayon quand il y en a un", () => {
    const vide = rankHospitals({ ...besoin, radiusKm: 50 }, []);
    expect(plat(fallbackJustification({ ...besoin, radiusKm: 50 }, vide, wording("fr")))).toContain("dans un rayon de 50 km");
    expect(plat(fallbackJustification(besoin, vide, wording("fr")))).toContain("dans le périmètre");
    expect(fallbackJustification({ ...besoin, radiusKm: 50 }, vide, wording("en"))).toContain("within a radius of 50 km");
  });

  it("écrit l'en-tête, une ligne par établissement et la remarque, nombres formatés", () => {
    const res = rankHospitals(besoin, [hop("A", CASA, 2000, 1200), hop("B", CASA, 100, 80)]);
    const fr = plat(fallbackJustification(besoin, res, wording("fr"))).split("\n");
    expect(fr).toHaveLength(4);
    expect(fr[0].startsWith("Classement calculé — en tête : ")).toBe(true);
    expect(fr[0]).toContain("/ 100");
    expect(fr.slice(1, 3).some((l) => l.includes("A (—)") && l.includes("occupation : 60 %"))).toBe(true);
    expect(fr.slice(1, 3).some((l) => l.includes("B (—)") && l.includes("occupation : 80 %"))).toBe(true);
    expect(fr[3]).toBe("Occupation moyenne des établissements classés : 70 %.");

    const en = fallbackJustification(besoin, res, wording("en"));
    expect(en).toContain("occupancy: 60%");
    expect(en).not.toMatch(/Classement|établissement|délai/);
    for (const lang of ["fr", "en", "ar"] as const) {
      expect(fallbackJustification(besoin, res, wording(lang))).not.toMatch(/\{[a-zA-Z]+\}/);
    }
  });

  it("compte les établissements saturés au seuil des écrans : 92 % et plus", () => {
    const res = rankHospitals(besoin, [hop("A", CASA, 100, 92), hop("B", CASA, 100, 91), hop("C", CASA, 100, 60)]);
    const fr = plat(fallbackJustification(besoin, res, wording("fr")));
    expect(fr).toContain("Occupation moyenne des établissements classés : 81 % ; établissements saturés (92 % et plus) : 1.");
  });
});
