// ============================================================================
// IRIS — cas d'usage du tableau ORSEC, avec des adaptateurs en mémoire
// ============================================================================

import { OrsecService } from "@/modules/orsec/application/orsec.service";
import { OrsecStateError, OrsecValidationError, emptyOrsecState, type OrsecState } from "@/modules/orsec/domain/orsec";
import type { OrsecStore } from "@/modules/orsec/ports/orsec.ports";

class MemoryStore implements OrsecStore {
  saved: OrsecState[] = [];
  constructor(private initial: OrsecState = emptyOrsecState()) {}
  load(): OrsecState {
    return this.initial;
  }
  save(state: OrsecState): void {
    this.saved.push(JSON.parse(JSON.stringify(state)) as OrsecState);
  }
}

const rights = { canRecord: true, canManage: true, canOrganise: true };

function setup(initial?: OrsecState) {
  const store = new MemoryStore(initial);
  let events = 0;
  let clock = Date.parse("2026-12-14T10:00:00Z");
  const service = new OrsecService(
    store,
    { nameOf: (u) => (u === "m.zraib" ? "Commandant Mohammed Zraib" : "") },
    { changed: () => void events++ },
    { now: () => new Date((clock += 60_000)) },
  );
  return { service, store, events: () => events };
}

describe("OrsecService", () => {
  it("consigne une décision au nom du compte et à l'heure du serveur, la plus récente d'abord", () => {
    const { service, store, events } = setup();
    service.record("Ouverture du pont aérien.", "m.zraib", rights);
    const v = service.record("Priorité à l'axe RP2010.", "m.inconnu", rights);
    expect(v.journal.map((e) => [e.text, e.author, e.authorName])).toEqual([
      ["Priorité à l'axe RP2010.", "m.inconnu", "m.inconnu"],
      ["Ouverture du pont aérien.", "m.zraib", "Commandant Mohammed Zraib"],
    ]);
    expect(v.journal[0].at).toBe("2026-12-14T10:02:00.000Z");
    expect(v.journalTotal).toBe(2);
    expect(store.saved).toHaveLength(2);
    expect(events()).toBe(2);
  });

  it("déclenche puis lève le plan ; un second déclenchement est refusé sans rien enregistrer", () => {
    const { service, store } = setup();
    const v = service.setActive(true, "m.zraib", rights);
    expect(v.activation).toMatchObject({ active: true, byName: "Commandant Mohammed Zraib" });
    expect(() => service.setActive(true, "m.zraib", rights)).toThrow(OrsecStateError);
    expect(store.saved).toHaveLength(1);
    expect(service.setActive(false, "m.zraib", rights).journal.map((e) => e.kind)).toEqual(["stand_down", "activation"]);
  });

  it("tient l'organigramme : identifiants stables, jamais réutilisés", () => {
    const { service } = setup();
    const a = service.setOrganisation([{ role: "DOS", name: "Gén. A" }, { role: "COS", name: "Col. B" }], rights);
    const [dos, cos] = a.organisation;
    const b = service.setOrganisation([{ id: cos.id, role: "COS", name: "Col. C" }, { role: "Logistique", name: "Lt-Col. D" }], rights);
    expect(b.organisation[0]).toEqual({ id: cos.id, role: "COS", name: "Col. C" });
    expect(b.organisation[1].id).not.toBe(dos.id);
    expect(new Set([dos.id, cos.id, b.organisation[1].id]).size).toBe(3);
  });

  it("une saisie refusée ne change rien", () => {
    const { service, store } = setup();
    expect(() => service.setDuty([{ role: "", name: "x" }], rights)).toThrow(OrsecValidationError);
    expect(() => service.record("  ", "m.zraib", rights)).toThrow(OrsecValidationError);
    expect(store.saved).toHaveLength(0);
    expect(service.view(rights).duty).toEqual([]);
  });

  it("repart de l'état enregistré, compteur compris", () => {
    const { service } = setup({ ...emptyOrsecState(), duty: [{ id: "O-7", role: "Permanence", name: "Cdt N" }], seq: 7 });
    const v = service.setDuty([{ id: "O-7", role: "Permanence", name: "Cdt N" }, { role: "Régulateur", name: "Méd. A" }], rights);
    expect(v.duty.map((p) => p.id)).toEqual(["O-7", "O-8"]);
  });

  it("dit au poste ce que le compte peut faire", () => {
    const { service } = setup();
    expect(service.view({ canRecord: false, canManage: false, canOrganise: false })).toMatchObject({ canRecord: false, canManage: false, canOrganise: false });
  });
});
