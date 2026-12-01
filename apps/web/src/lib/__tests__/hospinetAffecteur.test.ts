import { describe, expect, it } from "vitest";
import { rankHospitals } from "@/lib/ai/llmHospinetAffecteur";
import type { Hospital } from "@/lib/types";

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
