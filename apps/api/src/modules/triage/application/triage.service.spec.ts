// ============================================================================
// IRIS — cas d'usage du triage de masse, avec des adaptateurs en mémoire
// ============================================================================

import { TriageService } from "@/modules/triage/application/triage.service";
import { TriageStateError, emptyTriageState, type TriageState } from "@/modules/triage/domain/triage";
import { demoTriageState, withoutDemo } from "@/modules/triage/infrastructure/demo-triage";
import type { TriageStore } from "@/modules/triage/ports/triage.ports";

class MemoryStore implements TriageStore {
  saved: TriageState[] = [];
  constructor(private initial: TriageState = emptyTriageState()) {}
  load(): TriageState {
    return this.initial;
  }
  save(state: TriageState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as TriageState);
  }
}

const rights = { canRecord: true, canUpdate: true, canDelete: false };

function setup(initial?: TriageState) {
  const store = new MemoryStore(initial);
  let events = 0;
  let clock = Date.parse("2026-12-15T10:00:00Z");
  const service = new TriageService(
    store,
    { nameOf: (u) => (u === "m.bennani" ? "Méd. Cne. H. Bennani" : "") },
    { changed: () => void events++ },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, events: () => events };
}

describe("TriageService", () => {
  it("ouvre des points et enregistre des victimes au nom du compte, à l'heure du serveur", () => {
    const { service, store, events } = setup();
    service.openPoint("PMA Amizmiz", "m.bennani", rights);
    service.openPoint("PMA Asni", "m.inconnu", rights);
    const v = service.record({ tag: "T-1", color: "red", pointId: "TP-2" }, "m.bennani", rights);
    expect(v.points.map((p) => [p.id, p.name, p.byName])).toEqual([
      ["TP-1", "PMA Amizmiz", "Méd. Cne. H. Bennani"],
      ["TP-2", "PMA Asni", "m.inconnu"],
    ]);
    expect(v.victims.map((x) => [x.id, x.tag, x.pointId, x.triagedAt, x.history[0].byName])).toEqual([
      ["TV-1", "T-1", "TP-2", "2026-12-15T10:03:00.000Z", "Méd. Cne. H. Bennani"],
    ]);
    expect(v).toMatchObject(rights);
    expect(store.saved.at(-1)).toMatchObject({ pointSeq: 2, victimSeq: 1 });
    expect(events()).toBe(3);
  });

  it("range les points ouverts d'abord, et les fiches par étape, catégorie, puis la plus ancienne", () => {
    const { service } = setup();
    service.openPoint("A", "m.bennani", rights);
    service.openPoint("B", "m.bennani", rights);
    for (const [tag, color] of [["T-1", "green"], ["T-2", "red"], ["T-3", "black"], ["T-4", "red"], ["T-5", "yellow"]] as const) {
      service.record({ tag, color, pointId: "TP-2" }, "m.bennani", rights);
    }
    service.move("TV-2", { stage: "evacuating", destination: "HM Avicenne" }, "m.bennani", rights);
    const v = service.changePoint("TP-1", { open: false }, rights);
    expect(v.points.map((p) => p.id)).toEqual(["TP-2", "TP-1"]);
    expect(v.victims.map((x) => x.tag)).toEqual(["T-4", "T-5", "T-1", "T-3", "T-2"]);
  });

  it("un changement nul n'enregistre ni ne diffuse rien ; un refus non plus", () => {
    const { service, store, events } = setup();
    service.openPoint("PMA Amizmiz", "m.bennani", rights);
    service.changePoint("TP-1", { name: "PMA Amizmiz", open: true }, rights);
    expect(store.saved).toHaveLength(1);
    expect(() => service.openPoint("pma amizmiz", "m.bennani", rights)).toThrow(TriageStateError);
    expect(store.saved).toHaveLength(1);
    expect(events()).toBe(1);
  });

  it("retirer une fiche ne libère pas son numéro de fiche", () => {
    const { service } = setup();
    service.openPoint("PMA Amizmiz", "m.bennani", rights);
    service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, "m.bennani", rights);
    expect(service.removeVictim("TV-1", rights).victims).toEqual([]);
    expect(service.record({ tag: "T-1", color: "red", pointId: "TP-1" }, "m.bennani", rights).victims[0].id).toBe("TV-2");
  });

  it("la démonstration est marquée, cohérente, reprend la numérotation après elle, et sort d'un bloc", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const demo = demoTriageState(now);
    // Les effectifs de l'ancien écran figé, plus un point fermé.
    const parPoint = (id: string) => demo.victims.filter((v) => v.pointId === id).length;
    expect([parPoint("TP-1"), parPoint("TP-2"), parPoint("TP-3")]).toEqual([54, 33, 20]);
    expect(demo.points.find((p) => p.id === "TP-4")?.open).toBe(false);
    expect([...demo.points, ...demo.victims].every((x) => x.seeded === true)).toBe(true);
    // Chaque fiche commence par son enregistrement, dans l'ordre du temps, avant maintenant.
    for (const v of demo.victims) {
      expect(v.history[0]).toMatchObject({ kind: "tagged", at: v.triagedAt });
      expect(v.updatedAt).toBe(v.history.at(-1)?.at);
      const times = v.history.map((e) => Date.parse(e.at));
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      expect(times.at(-1)! < now.getTime()).toBe(true);
      // Une destination n'existe qu'en évacuation ou à l'hôpital ; un décédé reste au point.
      expect(v.destination !== "").toBe(v.stage === "evacuating" || v.stage === "hospital");
      if (v.color === "black") expect(v.stage).toBe("site");
    }
    // Un point fermé n'a plus personne sur site.
    expect(demo.victims.some((v) => v.pointId === "TP-4" && (v.stage === "site" || v.stage === "evacuating"))).toBe(false);
    expect(new Set(demo.victims.map((v) => v.tag)).size).toBe(demo.victims.length);

    const { service } = setup(demo);
    const v = service.record({ tag: "T-9001", color: "yellow", pointId: "TP-1" }, "m.bennani", rights);
    const ajoutée = v.victims.find((x) => x.tag === "T-9001")!;
    expect(ajoutée.id).toBe(`TV-${demo.victims.length + 1}`);
    expect(v.victims.some((x) => "seeded" in x) || v.points.some((x) => "seeded" in x)).toBe(false);
    // Hors démonstration : la fiche de l'opérateur reste, et son point avec elle.
    const { state, points, victims } = withoutDemo({ ...demo, victims: [...demo.victims, { ...ajoutée }] });
    expect(victims).toBe(demo.victims.length);
    expect(points).toBe(demo.points.length - 1);
    expect(state.victims.map((x) => x.tag)).toEqual(["T-9001"]);
    expect(state.points).toEqual([expect.not.objectContaining({ seeded: true })]);
    expect(state.points[0].id).toBe("TP-1");
  });
});
