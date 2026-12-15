import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Relevé des dommages côté poste : lectures pures de l'écran, et la tranche du
// magasin contre un serveur simulé.
//
// Tenus ici : les chiffres d'en-tête et le filtre ; la règle du grade 5 ; le
// sens d'une réévaluation ; pas de requête tant que les droits sont inconnus,
// ni pour un rôle qui ne lit pas le relevé ; le relevé rendu par un geste
// remplace celui du magasin ; un refus dit pourquoi ; une fiche retirée
// ailleurs fait relire ; une lecture partie avant un geste ne ramène pas
// l'état d'avant.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getDamage: vi.fn(),
  recordDamage: vi.fn(),
  reassessDamage: vi.fn(),
  deleteDamage: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createDamageSlice, type DamageSlice } from "@/lib/store/slices/damage";
import {
  countByGrade,
  filterAssessments,
  habitabilityAllowed,
  summarise,
  trendOf,
  type DamageAssessment,
  type DamageBoardView,
} from "@/lib/damage";
import type { Permissions } from "@/lib/permissions";

function fiche(over: Partial<DamageAssessment> = {}): DamageAssessment {
  return {
    id: "EV-1",
    building: "École primaire",
    zone: "Amizmiz",
    grade: 3,
    habitability: "restricted",
    note: "",
    at: "2026-12-15T08:00:00.000Z",
    assessor: "m.terrain",
    assessorName: "Sgt. H. Sebti",
    history: [],
    ...over,
  };
}

describe("relevé des dommages — lectures de l'écran", () => {
  const liste = [
    fiche(),
    fiche({ id: "EV-2", building: "Pont routier", zone: "Oued Rheraya", grade: 4, habitability: "no", note: "Pile déchaussée" }),
    fiche({ id: "EV-3", building: "Château d'eau", zone: " amizmiz ", grade: 1, habitability: "ok", assessorName: "Lt. K. Bouazza" }),
  ];

  it("compte les fiches, les inhabitables, les accès restreints et les lieux distincts", () => {
    expect(summarise(liste)).toEqual({ total: 3, uninhabitable: 1, restricted: 1, zones: 2 });
    expect(summarise([])).toEqual({ total: 0, uninhabitable: 0, restricted: 0, zones: 0 });
    expect(countByGrade(liste)).toEqual([1, 0, 1, 1, 0]);
  });

  it("filtre par habitabilité et cherche dans le bâtiment, le lieu, l'évaluateur et la note", () => {
    expect(filterAssessments(liste, "no", "").map((d) => d.id)).toEqual(["EV-2"]);
    expect(filterAssessments(liste, "all", "bouazza").map((d) => d.id)).toEqual(["EV-3"]);
    expect(filterAssessments(liste, "all", "DÉCHAUSSÉE").map((d) => d.id)).toEqual(["EV-2"]);
    expect(filterAssessments(liste, "ok", "pont")).toEqual([]);
  });

  it("un grade 5 n'admet que « inhabitable »", () => {
    expect(habitabilityAllowed(5, "no")).toBe(true);
    expect(habitabilityAllowed(5, "restricted")).toBe(false);
    expect(habitabilityAllowed(4, "ok")).toBe(true);
  });

  it("dit si le dernier constat a aggravé, amélioré ou confirmé la fiche", () => {
    const avant = { grade: 3, habitability: "restricted", note: "", at: "2026-12-14T08:00:00.000Z", assessor: "a", assessorName: "A" } as const;
    expect(trendOf(fiche())).toBeNull();
    expect(trendOf(fiche({ grade: 4, history: [avant] }))).toBe("worse");
    expect(trendOf(fiche({ grade: 3, habitability: "no", history: [avant] }))).toBe("worse");
    expect(trendOf(fiche({ grade: 2, history: [avant] }))).toBe("better");
    expect(trendOf(fiche({ history: [avant] }))).toBe("same");
  });
});

type Etat = DamageSlice & { permissions: Permissions };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    // La tranche ne lit que `permissions` et ses propres champs.
    ...createDamageSlice(set as never, get as never, api as never),
  }));
}

function releve(over: Partial<DamageBoardView> = {}): DamageBoardView {
  return { assessments: [], canRecord: true, canReassess: true, canDelete: false, ...over };
}

const ok = (data: DamageBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const refus = (status: number) => ({ data: undefined, response: new Response(null, { status }) });
const nouvelle = { building: "École", zone: "Asni", grade: 2, habitability: "ok" as const };

beforeEach(() => {
  for (const f of Object.values(serveur)) f.mockReset();
});

describe("relevé des dommages — la tranche du magasin", () => {
  it("droits inconnus : on attend ; rôle sans damage:view : aucune requête", async () => {
    const attente = magasin(null);
    await attente.getState().loadDamage();
    expect(attente.getState().damageStatus).toBe("idle");
    const sans = magasin(["dashboard:view"]);
    await sans.getState().loadDamage();
    expect(sans.getState().damageStatus).toBe("denied");
    expect(serveur.getDamage).not.toHaveBeenCalled();
  });

  it("lit le relevé ; un serveur muet garde le dernier relevé affiché", async () => {
    const s = magasin(["damage:view"]);
    serveur.getDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche()] })));
    await s.getState().loadDamage();
    expect(s.getState().damageStatus).toBe("ready");
    serveur.getDamage.mockRejectedValueOnce(new Error("réseau"));
    await s.getState().loadDamage();
    expect(s.getState().damageStatus).toBe("ready");
    expect(s.getState().damageBoard?.assessments).toHaveLength(1);
  });

  it("un geste abouti remplace le relevé ; un refus dit pourquoi", async () => {
    const s = magasin(["damage:view", "damage:create", "damage:update"]);
    serveur.recordDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche({ id: "EV-9" })] })));
    expect(await s.getState().recordDamage(nouvelle)).toEqual({ ok: true });
    expect(s.getState().damageBoard?.assessments[0].id).toBe("EV-9");
    serveur.recordDamage.mockResolvedValueOnce(refus(400));
    expect(await s.getState().recordDamage(nouvelle)).toEqual({ ok: false, reason: "invalid" });
    serveur.reassessDamage.mockResolvedValueOnce(refus(403));
    expect(await s.getState().reassessDamage("EV-9", { grade: 4, habitability: "no" })).toEqual({ ok: false, reason: "denied" });
    serveur.deleteDamage.mockRejectedValueOnce(new Error("réseau"));
    expect(await s.getState().deleteDamage("EV-9")).toEqual({ ok: false, reason: "network" });
    expect(s.getState().damageBoard?.assessments[0].id).toBe("EV-9");
  });

  it("une fiche retirée ailleurs (404) fait relire le relevé", async () => {
    const s = magasin(["damage:view", "damage:update"]);
    serveur.reassessDamage.mockResolvedValueOnce(refus(404));
    serveur.getDamage.mockResolvedValueOnce(ok(releve()));
    expect(await s.getState().reassessDamage("EV-1", { grade: 2, habitability: "ok" })).toEqual({ ok: false, reason: "missing" });
    await vi.waitFor(() => expect(serveur.getDamage).toHaveBeenCalledTimes(1));
  });

  it("une lecture partie avant un geste ne ramène pas l'état d'avant", async () => {
    const s = magasin(["damage:view", "damage:create"]);
    let rendre: (v: unknown) => void = () => {};
    serveur.getDamage.mockReturnValueOnce(new Promise((r) => (rendre = r)));
    const lecture = s.getState().loadDamage();
    serveur.recordDamage.mockResolvedValueOnce(ok(releve({ assessments: [fiche({ id: "EV-2" })] })));
    await s.getState().recordDamage(nouvelle);
    rendre(ok(releve()));
    await lecture;
    expect(s.getState().damageBoard?.assessments.map((d) => d.id)).toEqual(["EV-2"]);
  });
});
