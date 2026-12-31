// ============================================================================
// IRIS — hôpitaux de campagne : cas d'usage (réseau, fiche d'un établissement, gestes)
// ============================================================================
import { FieldHospitalsService, type FieldReader } from "@/modules/field-hospitals/application/field-hospitals.service";
import { FieldNotFoundError, FieldValidationError, emptyFieldState, type FieldState } from "@/modules/field-hospitals/domain/field-hospital";
import { demoFieldState, withoutDemo } from "@/modules/field-hospitals/infrastructure/demo-field-hospitals";
import type { FieldParent, FieldStore } from "@/modules/field-hospitals/ports/field-hospitals.ports";

const PARENTS: FieldParent[] = [
  { id: "H4", name: "Hôpital Militaire Avicenne", fieldKind: "mil_field", ll: [-8.01, 31.63] },
  { id: "HC072", name: "CHU Mohammed VI", fieldKind: "civ_field", ll: [-8.02, 31.64] },
];

function setup(initial: FieldState = emptyFieldState()) {
  const saved: FieldState[] = [];
  const events: string[][] = [];
  const store: FieldStore = { load: () => initial, save: (s) => saved.push(s) };
  const service = new FieldHospitalsService(
    store,
    { nameOf: (u) => (u === "cv.alaoui" ? "Cdt. H. Alaoui" : "") },
    { find: (id) => PARENTS.find((p) => p.id === id) },
    { changed: (ids) => events.push(ids), served: () => {} },
    { now: () => new Date("2026-12-15T08:00:00.000Z") },
  );
  return { service, saved, events };
}

const reader = (over: Partial<FieldReader> = {}): FieldReader => ({ username: "cv.alaoui", canDeploy: true, canEdit: true, canRemove: false, keeps: () => true, ...over });

describe("FieldHospitalsService", () => {
  it("sert la fiche d'un établissement : son réseau et sa position par défaut, ce que le compte peut faire", () => {
    const { service } = setup();
    expect(service.board("HC072", reader())).toEqual({
      hospitalId: "HC072",
      hospitalName: "CHU Mohammed VI",
      defaultKind: "civ_field",
      defaultLl: [-8.02, 31.64],
      fieldHospitals: [],
      canDeploy: true,
      canEdit: true,
      canRemove: false,
    });
    expect(() => service.board("H99", reader())).toThrow(FieldNotFoundError);
  });

  it("déploie au nom du compte, à l'heure du serveur ; enregistre et prévient", () => {
    const { service, saved, events } = setup();
    const view = service.deploy("HC072", { nom: "HCC Asni", cap: 50, ll: [-7.98, 31.25] }, reader());
    expect(view.fieldHospitals[0]).toMatchObject({ id: "FH-1", hid: "HC072", kind: "civ_field", reportedByName: "Cdt. H. Alaoui", deployedAt: "2026-12-15T08:00:00.000Z" });
    expect(saved).toHaveLength(1);
    expect(events).toEqual([["HC072"]]);
    // Un compte absent du registre signe de son matricule.
    const other = service.deploy("H4", { nom: "HMC Amizmiz", cap: 60, ll: [-8.25, 31.22] }, reader({ username: "dev-token" }));
    expect(other.fieldHospitals[0].history[0].byName).toBe("dev-token");
  });

  it("le réseau ne montre que les hôpitaux ouverts, sans historique, par nom", () => {
    const { service } = setup();
    service.deploy("H4", { nom: "HMC Talat", cap: 40, ll: [-8.26, 30.98] }, reader());
    service.deploy("H4", { nom: "HMC Amizmiz", cap: 60, ll: [-8.25, 31.22], statut: "partial" }, reader());
    service.update("H4", "FH-1", { statut: "closed" }, reader());
    expect(service.network()).toEqual([
      { id: "FH-2", hid: "H4", nom: "HMC Amizmiz", kind: "mil_field", cap: 60, occ: 0, reserved: 0, short: 0, statut: "partial", ll: [-8.25, 31.22], specialties: [], deployedAt: "2026-12-15T08:00:00.000Z", reportedAt: "2026-12-15T08:00:00.000Z" },
    ]);
    // La fiche de l'établissement garde le replié, après les ouverts.
    expect(service.board("H4", reader()).fieldHospitals.map((h) => `${h.nom}:${h.statut}`)).toEqual(["HMC Amizmiz:partial", "HMC Talat:closed"]);
  });

  it("une fiche se gère par l'établissement auquel elle est rattachée ; une demande vide est refusée", () => {
    const { service, saved } = setup();
    service.deploy("H4", { nom: "HMC Amizmiz", cap: 60, ll: [-8.25, 31.22] }, reader());
    expect(() => service.update("HC072", "FH-1", { occ: 3 }, reader())).toThrow(FieldNotFoundError);
    expect(() => service.remove("HC072", "FH-1", reader())).toThrow(FieldNotFoundError);
    expect(() => service.update("H4", "FH-1", {}, reader())).toThrow(FieldValidationError);
    const n = saved.length;
    // Rien qui change : rien d'enregistré.
    service.update("H4", "FH-1", { cap: 60 }, reader());
    expect(saved).toHaveLength(n);
    expect(service.remove("H4", "FH-1", reader()).fieldHospitals).toEqual([]);
  });

  it("démonstration : cinq hôpitaux déployés après le séisme, jamais dans le futur, retirés sans la démonstration", () => {
    const now = new Date("2026-12-15T08:00:00.000Z");
    const demo = demoFieldState(now);
    expect(demo.hospitals.map((h) => h.nom)).toEqual(["HMC Amizmiz", "HMC Talat N'Yaaqoub", "HMC Taroudant", "HCC Asni", "HCC Ouirgane"]);
    expect(demo.hospitals.every((h) => h.seeded === true && Date.parse(h.reportedAt) <= now.getTime() && h.deployedAt <= h.reportedAt)).toBe(true);
    const { service } = setup(demo);
    expect(service.board("H4", reader()).fieldHospitals.some((h) => "seeded" in h)).toBe(false);
    const mine = { ...demo, hospitals: [...demo.hospitals, { ...demo.hospitals[0], id: "FH-6", nom: "Opérateur", seeded: undefined }] };
    expect(withoutDemo(mine)).toMatchObject({ removed: 5, state: { hospitals: [{ id: "FH-6" }] } });
  });
});
