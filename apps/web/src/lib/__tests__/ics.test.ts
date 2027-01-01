import { describe, expect, it } from "vitest";
import {
  ICS_GROUPS,
  ICS_KINDS,
  ICS_LIMITS,
  ICS_SECTIONS,
  changesOf,
  contentEditable,
  createdId,
  draftOf,
  draftReady,
  hasContent,
  historyRows,
  inForce,
  linesIn,
  returnedBy,
  subjectOf,
  submittedBy,
  waitingFor,
  type IcsEvent,
  type IcsForm,
} from "@/lib/ics";

const at = (min: number) => new Date(Date.UTC(2026, 11, 15, 8, min)).toISOString();
const ev = (kind: IcsEvent["kind"], min: number, extra: Partial<IcsEvent> = {}): IcsEvent => ({
  kind,
  at: at(min),
  by: "y.tazi",
  byName: "Cne. Y. Tazi",
  ...extra,
});

function formulaire(id: string, over: Partial<IcsForm> = {}): IcsForm {
  const kind = over.kind ?? "202";
  return {
    id,
    kind,
    incidentId: "INC-2616",
    period: "J0 07:00 → 19:00",
    sections: Object.fromEntries(ICS_SECTIONS[kind].map((k) => [k, ""])),
    status: "draft",
    next: [],
    approved: null,
    createdAt: at(0),
    by: "y.tazi",
    byName: "Cne. Y. Tazi",
    updatedAt: at(0),
    history: [ev("created", 0, { status: "draft" })],
    ...over,
  };
}

describe("formulaires ICS — lectures de l'écran", () => {
  const review = (id: string, over: Partial<IcsForm> = {}) => formulaire(id, { status: "review", history: [ev("created", 0), ev("status", 1, { status: "review" })], ...over });

  it("chaque nature a ses rubriques et sa place dans le dossier ; un approuvé ne se modifie pas", () => {
    expect(Object.keys(ICS_SECTIONS)).toEqual([...ICS_KINDS]);
    expect([...ICS_GROUPS.plan, ...ICS_GROUPS.record].sort()).toEqual([...ICS_KINDS]);
    expect(contentEditable({ status: "approved" })).toBe(false);
    expect(contentEditable({ status: "review" })).toBe(true);
  });

  it("ce qui fait foi : le dernier approuvé de chaque nature, et de chaque zone pour les affectations", () => {
    const nord = { division: "Rive gauche\nChef : Cdt A", resources: "", work: "", instructions: "", communications: "" };
    const list = [
      formulaire("FI-1", { status: "approved", createdAt: at(1) }),
      formulaire("FI-2", { status: "approved", createdAt: at(5) }),
      review("FI-3", { createdAt: at(9) }),
      formulaire("FI-4", { kind: "204", status: "approved", createdAt: at(2), sections: nord }),
      formulaire("FI-5", { kind: "204", status: "approved", createdAt: at(3), sections: nord }),
      formulaire("FI-6", { kind: "204", status: "approved", createdAt: at(1), sections: { ...nord, division: "Rive droite" } }),
    ];
    expect(inForce(list).map((f) => f.id)).toEqual(["FI-2", "FI-5", "FI-6"]);
    expect(inForce(list, ["202"]).map((f) => f.id)).toEqual(["FI-2"]);
    expect(subjectOf(list[3])).toBe("Rive gauche");
    expect(subjectOf(list[0])).toBe("");
  });

  it("ce qui attend le compte : approuver ce que le serveur lui laisse approuver, reprendre ce qu'on lui a renvoyé", () => {
    const back = formulaire("FI-3", { by: "d.rami", history: [ev("created", 0), ev("status", 1, { status: "review" }), ev("status", 2, { by: "t.mansouri", status: "draft", note: "Météo à compléter" })] });
    const taken = formulaire("FI-4", { history: [ev("created", 0), ev("status", 1, { status: "review" }), ev("status", 2, { status: "draft" })] });
    const list = [review("FI-1", { next: ["approved", "draft"] }), review("FI-2", { next: ["draft"] }), back, taken];
    const ids = (me: string) => {
      const w = waitingFor(list, me);
      return [w.approve.map((f) => f.id), w.back.map((f) => f.id)];
    };
    expect(ids("Y.Tazi")).toEqual([["FI-1"], ["FI-3"]]);
    expect(ids("d.rami")[1]).toEqual(["FI-3"]);
    expect(ids("k.benjelloun")[1]).toEqual([]);
    expect(returnedBy(back)?.note).toBe("Météo à compléter");
    expect(submittedBy(list[0])?.by).toBe("y.tazi");
    expect(submittedBy(back)).toBeUndefined();
  });

  it("garde les numéros tapés devant une ligne", () => {
    expect(linesIn(" 1. Sauver \r\n\n2. Évacuer")).toEqual(["1. Sauver", "2. Évacuer"]);
    expect(linesIn(undefined)).toEqual([]);
  });
});

describe("formulaires ICS — rédaction", () => {
  it("n'envoie que ce qui change, nettoyé comme le serveur le garde", () => {
    const f = formulaire("FI-1", { sections: { objectives: "Sauver", emphasis: "", weather: "", safety: "Casque" } });
    const d = draftOf(f);
    expect(changesOf(d, f)).toBeNull();
    expect(changesOf({ ...d, period: "  J0   07:00 → 19:00 ", sections: { ...d.sections, safety: " Casque \n" } }, f)).toBeNull();
    expect(
      changesOf({ period: "J1", sections: { ...d.sections, objectives: "Sauver\r\n\n\n\nÉvacuer", weather: "" } }, f),
    ).toEqual({ period: "J1", sections: { objectives: "Sauver\n\nÉvacuer" } });
  });

  it("refuse ce qui dépasse les bornes du serveur", () => {
    const d = draftOf(formulaire("FI-1"));
    expect(draftReady(d)).toBe(true);
    expect([hasContent("202", {}), hasContent("202", { safety: "Casque" }), hasContent("214", { unit: "Poste" }), hasContent("214", { unit: "Poste", activities: "08:00" })]).toEqual([false, true, false, true]);
    expect(draftReady({ ...d, period: "x".repeat(ICS_LIMITS.period + 1) })).toBe(false);
    expect(draftReady({ ...d, sections: { ...d.sections, safety: "x".repeat(ICS_LIMITS.section + 1) } })).toBe(false);
  });

  it("retrouve le formulaire qu'un geste vient d'ouvrir", () => {
    const avant = [formulaire("FI-2"), formulaire("FI-9")];
    expect(createdId(avant, [formulaire("FI-10"), ...avant])).toBe("FI-10");
    expect(createdId(avant, avant)).toBeNull();
    expect(createdId([], [formulaire("FI-3"), formulaire("FI-12")])).toBe("FI-12");
  });

  it("raconte l'historique, le plus récent d'abord ; un approuvé repassé en révision est « rouvert »", () => {
    const rows = historyRows([
      ev("created", 0, { status: "draft" }),
      ev("edited", 1, { fields: ["safety"] }),
      ev("status", 2, { status: "review" }),
      ev("status", 3, { status: "approved" }),
      ev("status", 4, { status: "review" }),
      ev("status", 5, { status: "draft" }),
    ]);
    expect(rows.map((r) => r.what)).toEqual(["draft", "reopened", "approved", "review", "edited", "created"]);
    expect(rows[0].event.at).toBe(at(5));
  });
});
