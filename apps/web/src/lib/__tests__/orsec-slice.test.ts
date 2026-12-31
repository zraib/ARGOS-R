import { beforeEach, describe, expect, it, vi } from "vitest";
import { create } from "zustand";

// ============================================================================
// Tableau ORSEC côté poste : la tranche du magasin contre un serveur simulé.
//
// Tenus ici : pas de requête tant que les droits sont inconnus, ni pour un
// rôle qui ne lit pas le tableau ; le tableau rendu par un geste remplace celui
// du magasin ; un refus dit pourquoi (droits, conflit, saisie, réseau) ; une
// lecture partie avant un geste ne ramène pas l'état d'avant ; une demande
// faite pendant une lecture en relance une ; un serveur muet laisse le dernier
// tableau affiché.
// ============================================================================

const serveur = vi.hoisted(() => ({
  getOrsec: vi.fn(),
  setOrsecActivation: vi.fn(),
  setOrsecOrganisation: vi.fn(),
  setOrsecDuty: vi.fn(),
  recordOrsecDecision: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ api: serveur }));

import { createOrsecSlice, type OrsecSlice } from "@/lib/store/slices/orsec";
import type { OrsecBoardView } from "@/lib/orsec";
import type { Permissions } from "@/lib/permissions";

type Etat = OrsecSlice & { permissions: Permissions };

function magasin(permissions: Permissions = null) {
  return create<Etat>()((set, get, api) => ({
    permissions,
    // La tranche ne lit que `permissions` et ses propres champs.
    ...createOrsecSlice(set as never, get as never, api as never),
  }));
}

function tableau(over: Partial<OrsecBoardView> = {}): OrsecBoardView {
  return {
    activation: { active: false },
    organisation: [],
    duty: [],
    journal: [],
    journalTotal: 0,
    canRecord: true,
    canManage: true,
    canOrganise: true,
    ...over,
  };
}

const ok = (data: OrsecBoardView) => ({ data, response: new Response(null, { status: 200 }) });
const refus = (status: number) => ({ data: undefined, response: new Response(null, { status }) });

beforeEach(() => {
  for (const f of Object.values(serveur)) f.mockReset();
});

describe("tableau ORSEC — lecture", () => {
  it("un rôle sans orsec:view n'envoie aucune requête", async () => {
    const s = magasin(["dashboard:view"]);
    await s.getState().loadOrsec();
    expect(serveur.getOrsec).not.toHaveBeenCalled();
    expect(s.getState().orsecStatus).toBe("denied");
    expect(s.getState().orsecBoard).toBeNull();
  });

  it("droits encore inconnus : on attend, sans requête", async () => {
    const s = magasin(null);
    await s.getState().loadOrsec();
    expect(serveur.getOrsec).not.toHaveBeenCalled();
    expect(s.getState().orsecStatus).toBe("idle");
  });

  it("un refus du serveur se retient : pas de tableau, pas d'erreur affichée", async () => {
    serveur.getOrsec.mockResolvedValue(refus(403));
    const s = magasin(["orsec:view"]);
    await s.getState().loadOrsec();
    expect(s.getState().orsecStatus).toBe("denied");
    expect(s.getState().orsecBoard).toBeNull();
  });

  it("le tableau lu entre dans le magasin", async () => {
    serveur.getOrsec.mockResolvedValue(ok(tableau({ activation: { active: true, since: "2026-12-14T08:00:00Z" } })));
    const s = magasin(["orsec:view"]);
    await s.getState().loadOrsec();
    expect(s.getState().orsecStatus).toBe("ready");
    expect(s.getState().orsecBoard?.activation.active).toBe(true);
  });

  it("serveur muet : le dernier tableau reste ; sans tableau, l'erreur se dit", async () => {
    const s = magasin("*");
    serveur.getOrsec.mockRejectedValueOnce(new TypeError("fetch failed"));
    await s.getState().loadOrsec();
    expect(s.getState().orsecStatus).toBe("error");

    serveur.getOrsec.mockResolvedValueOnce(ok(tableau({ journalTotal: 4 })));
    await s.getState().loadOrsec();
    serveur.getOrsec.mockResolvedValueOnce(refus(502));
    await s.getState().loadOrsec();
    expect(s.getState().orsecStatus).toBe("ready");
    expect(s.getState().orsecBoard?.journalTotal).toBe(4);
  });

  it("une demande pendant une lecture en relance une à la fin", async () => {
    let finir: (v: unknown) => void = () => {};
    serveur.getOrsec
      .mockImplementationOnce(() => new Promise((r) => (finir = r)))
      .mockResolvedValueOnce(ok(tableau({ journalTotal: 2 })));
    const s = magasin("*");
    const premiere = s.getState().loadOrsec();
    void s.getState().loadOrsec();
    finir(ok(tableau({ journalTotal: 1 })));
    await premiere;
    await vi.waitFor(() => expect(s.getState().orsecBoard?.journalTotal).toBe(2));
    expect(serveur.getOrsec).toHaveBeenCalledTimes(2);
  });
});

describe("tableau ORSEC — gestes", () => {
  it("déclencher : le tableau rendu remplace celui du magasin", async () => {
    serveur.setOrsecActivation.mockResolvedValue(ok(tableau({ activation: { active: true, since: "2026-12-14T08:00:00Z", by: "sg1" } })));
    const s = magasin("*");
    expect(await s.getState().setOrsecActive(true)).toEqual({ ok: true });
    expect(serveur.setOrsecActivation).toHaveBeenCalledWith(true);
    expect(s.getState().orsecBoard?.activation.active).toBe(true);
  });

  it("chaque refus dit pourquoi", async () => {
    const s = magasin("*");
    serveur.setOrsecActivation.mockResolvedValueOnce(refus(409));
    expect(await s.getState().setOrsecActive(true)).toEqual({ ok: false, reason: "conflict" });
    serveur.recordOrsecDecision.mockResolvedValueOnce(refus(403));
    expect(await s.getState().recordOrsecDecision("Évacuer")).toEqual({ ok: false, reason: "denied" });
    serveur.setOrsecDuty.mockResolvedValueOnce(refus(400));
    expect(await s.getState().saveOrsecPosts("duty", [{ role: "", name: "" }])).toEqual({ ok: false, reason: "invalid" });
    serveur.setOrsecOrganisation.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await s.getState().saveOrsecPosts("organisation", [])).toEqual({ ok: false, reason: "network" });
    expect(s.getState().orsecBoard).toBeNull();
  });

  it("organigramme et permanence partent chacun vers leur route", async () => {
    serveur.setOrsecOrganisation.mockResolvedValue(ok(tableau({ organisation: [{ id: "P1", role: "COS", name: "Col. X" }] })));
    serveur.setOrsecDuty.mockResolvedValue(ok(tableau({ duty: [{ id: "P2", role: "Permanence", name: "Cdt. Y" }] })));
    const s = magasin("*");
    await s.getState().saveOrsecPosts("organisation", [{ role: "COS", name: "Col. X" }]);
    expect(serveur.setOrsecOrganisation).toHaveBeenCalledWith([{ role: "COS", name: "Col. X" }]);
    await s.getState().saveOrsecPosts("duty", [{ id: "P2", role: "Permanence", name: "Cdt. Y" }]);
    expect(serveur.setOrsecDuty).toHaveBeenCalledWith([{ id: "P2", role: "Permanence", name: "Cdt. Y" }]);
    expect(s.getState().orsecBoard?.duty[0].name).toBe("Cdt. Y");
  });

  it("une lecture partie avant un geste ne ramène pas l'état d'avant", async () => {
    let finir: (v: unknown) => void = () => {};
    serveur.getOrsec.mockImplementationOnce(() => new Promise((r) => (finir = r)));
    serveur.recordOrsecDecision.mockResolvedValue(ok(tableau({ journalTotal: 1 })));
    const s = magasin("*");
    const lecture = s.getState().loadOrsec();
    await s.getState().recordOrsecDecision("Ouvrir un second PMA");
    finir(ok(tableau({ journalTotal: 0 })));
    await lecture;
    expect(s.getState().orsecBoard?.journalTotal).toBe(1);
  });
});
