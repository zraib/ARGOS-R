import { describe, expect, it } from "vitest";
import {
  ICS_KINDS,
  ICS_LIMITS,
  ICS_SECTIONS,
  NEXT_STATUSES,
  NO_FILTER,
  changesOf,
  contentEditable,
  createdId,
  draftOf,
  draftReady,
  filled,
  filterForms,
  filtering,
  historyRows,
  incidentsOf,
  summarise,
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
    approved: null,
    createdAt: at(0),
    by: "y.tazi",
    byName: "Cne. Y. Tazi",
    updatedAt: at(0),
    history: [ev("created", 0, { status: "draft" })],
    ...over,
  };
}

const titre = (kind: string) => ({ "201": "Briefing d'incident", "202": "Objectifs", "214": "Journal d'activité" })[kind] ?? kind;

describe("formulaires ICS — lectures de l'écran", () => {
  it("chaque nature a ses rubriques, et l'état approuvé se rouvre seulement en révision", () => {
    expect(Object.keys(ICS_SECTIONS)).toEqual([...ICS_KINDS]);
    expect(NEXT_STATUSES.approved).toEqual(["review"]);
    expect(contentEditable({ status: "approved" })).toBe(false);
    expect(contentEditable({ status: "review" })).toBe(true);
  });

  it("compte par état et dit les rubriques remplies", () => {
    const list = [
      formulaire("FI-1", { status: "approved" }),
      formulaire("FI-2", { status: "review" }),
      formulaire("FI-3", { kind: "214", sections: { unit: "PC", activities: "  " } }),
    ];
    expect(summarise(list)).toEqual({ total: 3, approved: 1, review: 1, draft: 1 });
    expect(filled(list[2])).toEqual({ done: 1, total: 2 });
  });

  it("filtre par état, nature, incident et texte (accents et casse ignorés)", () => {
    const list = [
      formulaire("FI-1", { sections: { objectives: "Évacuer les blessés", emphasis: "", weather: "", safety: "" } }),
      formulaire("FI-2", { kind: "214", incidentId: "INC-2617", status: "review", sections: { unit: "PC Amizmiz", activities: "" } }),
      formulaire("FI-3", { kind: "201", byName: "Col. K. Benjelloun", sections: { situation: "", objectives: "", actions: "", organization: "", resources: "" } }),
    ];
    const ids = (f: typeof NO_FILTER) => filterForms(list, f, titre).map((x) => x.id);
    expect(ids(NO_FILTER)).toEqual(["FI-1", "FI-2", "FI-3"]);
    expect(ids({ ...NO_FILTER, status: "review" })).toEqual(["FI-2"]);
    expect(ids({ ...NO_FILTER, kind: "201" })).toEqual(["FI-3"]);
    expect(ids({ ...NO_FILTER, incident: "INC-2617" })).toEqual(["FI-2"]);
    expect(ids({ ...NO_FILTER, query: "evacuer" })).toEqual(["FI-1"]);
    expect(ids({ ...NO_FILTER, query: "journal" })).toEqual(["FI-2"]);
    expect(ids({ ...NO_FILTER, query: "ics 201" })).toEqual(["FI-3"]);
    expect(ids({ ...NO_FILTER, query: "benjelloun" })).toEqual(["FI-3"]);
    expect(filtering(NO_FILTER)).toBe(false);
    expect(filtering({ ...NO_FILTER, query: " x " })).toBe(true);
    expect(incidentsOf(list)).toEqual(["INC-2616", "INC-2617"]);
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
