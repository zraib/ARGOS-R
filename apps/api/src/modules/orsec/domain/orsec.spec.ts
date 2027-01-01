// ============================================================================
// IRIS — tableau ORSEC : règles du domaine et état de démonstration
// ============================================================================

import {
  ORSEC_LIMITS,
  OrsecStateError,
  OrsecValidationError,
  appendEntry,
  decisionText,
  emptyOrsecState,
  normalisePosts,
  planEntry,
  restoreOrsecState,
  setActivation,
  type OrsecEntry,
} from "@/modules/orsec/domain/orsec";
import { demoOrsecState, refreshDemo, withoutDemo } from "@/modules/orsec/infrastructure/demo-orsec";

const actor = { username: "m.test", name: "Cdt Test" };
let n = 0;
const nextId = () => `O-${++n}`;

describe("ORSEC — organigramme et permanence", () => {
  it("nettoie les champs, garde l'identifiant d'une ligne connue, en donne un aux nouvelles", () => {
    const known = [{ id: "O-1", role: "DOS", name: "Gén. A" }];
    const out = normalisePosts(
      [
        { id: "O-1", role: "  Directeur   des opérations ", name: "Gén. B " },
        { role: "Chef logistique", name: "Lt-Col. C" },
      ],
      known,
      () => "O-9",
    );
    expect(out).toEqual([
      { id: "O-1", role: "Directeur des opérations", name: "Gén. B" },
      { id: "O-9", role: "Chef logistique", name: "Lt-Col. C" },
    ]);
  });

  it("un identifiant inconnu ou répété n'est pas repris tel quel", () => {
    const ids = ["O-20", "O-21"];
    const out = normalisePosts(
      [
        { id: "inventé", role: "A", name: "B" },
        { id: "O-1", role: "C", name: "D" },
        { id: "O-1", role: "E", name: "F" },
      ],
      [{ id: "O-1", role: "x", name: "y" }],
      () => ids.shift() as string,
    );
    expect(out.map((p) => p.id)).toEqual(["O-20", "O-1", "O-21"]);
  });

  it("place une fonction dans la chaîne de commandement ; un échelon inconnu est refusé, ou écarté à la relecture", () => {
    let n = 0;
    const next = () => `O-${++n}`;
    expect(normalisePosts([{ role: "Chef du PC FAR", name: "Col. B", echelon: "far" }, { role: "Régulateur", name: "Dr C" }], [], next)).toEqual([
      { id: "O-1", role: "Chef du PC FAR", name: "Col. B", echelon: "far" },
      { id: "O-2", role: "Régulateur", name: "Dr C" },
    ]);
    expect(() => normalisePosts([{ role: "Chef", name: "X", echelon: "opcom" }], [], next)).toThrow(OrsecValidationError);
    expect(restoreOrsecState({ organisation: [{ id: "O-1", role: "Chef", name: "X", echelon: "opcom" }, { id: "O-2", role: "Wali", name: "Y", echelon: "wali" }] }).organisation).toEqual([
      { id: "O-1", role: "Chef", name: "X" },
      { id: "O-2", role: "Wali", name: "Y", echelon: "wali" },
    ]);
  });

  it("l'organigramme de démonstration d'une station déjà ouverte reçoit ses échelons, celui d'un opérateur reste le sien", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const demo = demoOrsecState(now);
    const old = { ...demo, organisation: [...demo.organisation.map(({ echelon: _e, ...p }) => p), { id: "O-1", role: "Conseiller", name: "M. Z" }] };
    expect(refreshDemo(old, now).organisation).toEqual([...demo.organisation, { id: "O-1", role: "Conseiller", name: "M. Z" }]);
    expect(refreshDemo(demo, now)).toBe(demo);
  });

  it("refuse une ligne sans fonction ou sans nom, un champ trop long, une liste trop longue", () => {
    expect(() => normalisePosts([{ role: " ", name: "B" }], [], nextId)).toThrow(OrsecValidationError);
    expect(() => normalisePosts([{ role: "A", name: "B".repeat(ORSEC_LIMITS.nameChars + 1) }], [], nextId)).toThrow(OrsecValidationError);
    const trop = Array.from({ length: ORSEC_LIMITS.posts + 1 }, () => ({ role: "A", name: "B" }));
    expect(() => normalisePosts(trop, [], nextId)).toThrow(OrsecValidationError);
  });
});

describe("ORSEC — main courante", () => {
  it("une décision est nettoyée et bornée", () => {
    expect(decisionText("  Ouverture   du pont aérien.  ")).toBe("Ouverture du pont aérien.");
    expect(() => decisionText("ok")).toThrow(OrsecValidationError);
    expect(() => decisionText("x".repeat(ORSEC_LIMITS.decisionChars + 1))).toThrow(OrsecValidationError);
  });

  it("la main courante garde les dernières entrées au-delà de sa limite", () => {
    const e = (i: number): OrsecEntry => ({ id: `O-${i}`, kind: "decision", at: "2026-12-14T10:00:00Z", author: "a", authorName: "A", text: `d${i}` });
    let journal: OrsecEntry[] = [];
    for (let i = 1; i <= ORSEC_LIMITS.journal + 2; i++) journal = appendEntry(journal, e(i));
    expect(journal).toHaveLength(ORSEC_LIMITS.journal);
    expect(journal[0].id).toBe("O-3");
    expect(journal.at(-1)?.id).toBe(`O-${ORSEC_LIMITS.journal + 2}`);
  });
});

describe("ORSEC — déclenchement et levée", () => {
  it("déclencher change l'état et s'inscrit dans la main courante, au nom du compte", () => {
    const s = setActivation(emptyOrsecState(), true, actor, "2026-12-14T10:00:00Z", "O-1");
    expect(s.activation).toEqual({ active: true, since: "2026-12-14T10:00:00Z", by: "m.test", byName: "Cdt Test" });
    expect(s.journal).toEqual([{ id: "O-1", kind: "activation", at: "2026-12-14T10:00:00Z", author: "m.test", authorName: "Cdt Test", text: "" }]);
    const levé = setActivation(s, false, actor, "2026-12-14T12:00:00Z", "O-2");
    expect(levé.activation.active).toBe(false);
    expect(levé.journal.map((e) => e.kind)).toEqual(["activation", "stand_down"]);
  });

  it("déclencher un plan déjà déclenché (ou lever un plan levé) est refusé", () => {
    expect(() => setActivation(emptyOrsecState(), false, actor, "t", "O-1")).toThrow(OrsecStateError);
    const s = setActivation(emptyOrsecState(), true, actor, "t", "O-1");
    expect(() => setActivation(s, true, actor, "t", "O-2")).toThrow(OrsecStateError);
  });
});

describe("ORSEC — plans du registre", () => {
  it("le déclenchement et la levée d'un plan s'inscrivent sans toucher à l'état du plan ORSEC", () => {
    const on = planEntry(emptyOrsecState(), "plan_activation", "  PL-009 ·  Plan Inondation ", actor, "2026-12-15T10:00:00Z", "O-1");
    const off = planEntry(on, "plan_stand_down", "PL-009 · Plan Inondation", actor, "2026-12-15T11:00:00Z", "O-2");
    expect(off.activation.active).toBe(false);
    expect(off.journal).toEqual([
      { id: "O-1", kind: "plan_activation", at: "2026-12-15T10:00:00Z", author: "m.test", authorName: "Cdt Test", text: "PL-009 · Plan Inondation" },
      { id: "O-2", kind: "plan_stand_down", at: "2026-12-15T11:00:00Z", author: "m.test", authorName: "Cdt Test", text: "PL-009 · Plan Inondation" },
    ]);
    expect(() => planEntry(off, "plan_action", "   ", actor, "2026-12-15T12:00:00Z", "O-3")).toThrow(OrsecValidationError);
    // Les deux natures survivent à la relecture.
    expect(restoreOrsecState(JSON.parse(JSON.stringify(off))).journal.map((e) => e.kind)).toEqual(["plan_activation", "plan_stand_down"]);
  });
});

describe("ORSEC — relecture d'un état enregistré", () => {
  it("écarte ce qui est illisible, sans rien inventer", () => {
    const s = restoreOrsecState({
      activation: { active: "oui" },
      organisation: [{ id: "O-2", role: "DOS", name: "Gén. A" }, { role: "sans id", name: "x" }, null],
      duty: "rien",
      journal: [{ id: "O-5", kind: "decision", at: "2026-12-14T10:00:00Z", author: "a", authorName: "A", text: "t" }, { id: "O-6", kind: "inconnu", at: "t" }],
      seq: 1,
    });
    expect(s.activation).toEqual({ active: false });
    expect(s.organisation).toEqual([{ id: "O-2", role: "DOS", name: "Gén. A" }]);
    expect(s.duty).toEqual([]);
    expect(s.journal.map((e) => e.id)).toEqual(["O-5"]);
    // Le compteur repart au-dessus du plus grand identifiant déjà attribué.
    expect(s.seq).toBe(5);
    expect(restoreOrsecState("n'importe quoi")).toEqual(emptyOrsecState());
  });
});

describe("ORSEC — démonstration", () => {
  it("passer à SEED_DEMO_DATA=off retire la démonstration et garde ce qu'un opérateur a écrit", () => {
    const demo = demoOrsecState(new Date("2026-12-14T10:00:00Z"));
    const operateur: OrsecEntry = { id: "O-1", kind: "decision", at: "2026-12-14T10:05:00Z", author: "m.test", authorName: "Cdt Test", text: "Décision réelle." };
    const { state, removed } = withoutDemo({ ...demo, journal: [...demo.journal, operateur], organisation: [...demo.organisation, { id: "O-2", role: "DOS", name: "Gén. Réel" }] });
    expect(state.journal).toEqual([operateur]);
    expect(state.organisation).toEqual([{ id: "O-2", role: "DOS", name: "Gén. Réel" }]);
    expect(state.duty).toEqual([]);
    expect(state.activation).toEqual({ active: false });
    // La main courante se lit dans l'ordre, et rien n'y est daté du futur.
    expect(demo.journal.map((e) => e.at)).toEqual([...demo.journal.map((e) => e.at)].sort());
    expect(demo.journal.at(-1)!.at <= "2026-12-14T10:00:00Z").toBe(true);
    expect(removed).toBe(demo.organisation.length + demo.duty.length + demo.journal.length + 1);
  });

  it("une activation faite par un opérateur reste après le retrait de la démonstration", () => {
    const s = setActivation(emptyOrsecState(), true, actor, "2026-12-14T10:00:00Z", "O-1");
    expect(withoutDemo(s)).toEqual({ state: s, removed: 0 });
  });
});
