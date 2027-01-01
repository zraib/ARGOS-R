import { describe, expect, it } from "vitest";
import { buildBriefing, civilDraft, currentOf, draftPrompt, forCivil, linesOf, PARTS, plainText, readDraft, slidesOf, textsOf, type BriefingFacts, type BriefingView, type PartTexts } from "@/lib/briefing";
import { BRIEFING_FR } from "@/lib/i18n/areas/briefing.fr";

const words = { d: BRIEFING_FR, n: String, when: (at: string) => at.slice(11, 16) };

const FACTS: BriefingFacts = {
  type: "earthquake",
  typeName: "Séisme",
  title: "Séisme M5.9, Al Haouz",
  region: "Marrakech-Safi",
  severity: "Critique",
  declared: "1 janv. 2027, 06:42",
  context: "Bâti en terre effondré.\nRoute coupée.",
  toll: [{ label: "Décès", value: 34, dead: true }, { label: "Blessés", value: 187 }, { label: "Disparus", value: 12 }],
  missing: 12,
  losses: [{ label: "Décès", value: 1 }, { label: "Blessés", value: 0 }],
  subs: [{ name: "Route coupée", note: "PK 12.", critical: false }, { name: "Population isolée", critical: true }],
  damage: { total: 5, out: 3, roads: ["Pont routier, Oued Rheraya"], homeless: 46, todo: [{ kind: "rehouse", name: "Douar Tnirt", people: 46 }, { kind: "block", name: "Pont routier, Oued Rheraya", people: 0 }] },
  care: { onSite: 33, coming: 10, admitted: 42 },
  gaps: [{ text: "Sans lit libre : 1 (HMC Tikht)", civil: false }, { text: "Rouges sans lit demandé : 2", civil: true }],
  log: [
    { at: "2027-01-01T07:14:00Z", event: "Secousse ressentie", action: "PC FAR activé.", civil: true },
    { at: "2027-01-01T08:02:00Z", event: "Piste coupée", action: "Génie envoyé", civil: false },
  ],
  point: { at: "2027-01-01T12:27:00Z", situation: "Les secours sont à l'œuvre", asks: "Deux abris de plus", nextAt: "2027-01-01T14:27:00Z", civil: true },
  reports: [{ name: "Hôpital Avicenne", state: "overwhelmed", needs: "Lits", civil: false }],
  hazards: [{ name: "Pluie", level: "orange", day: "aujourd'hui", value: "74 mm", worsens: true }],
  calmIn: "Al Haouz",
  possible: ["Réplique sismique"],
  far: true,
  lead: "Col. Mansouri",
  zones: ["rive gauche"],
  units: [{ corps: "FAR", onSite: true, civil: false }, { corps: "FAR", onSite: false, civil: false }, { corps: "PC", onSite: true, civil: true }],
  forCivils: false,
  sites: [{ name: "HMC Tikht", free: 0, tight: true, civil: false }, { name: "CHU", free: 20, tight: false, civil: true }],
  shelters: [{ name: "Foyer Asni", occupants: 80, capacity: 100, civil: true }],
  traces: [{ label: "Zone de Tikht (zone interdite)", planned: false }, { label: "Barrage d'Asni (fermé)", planned: true }],
  plans: [
    {
      name: "ORSEC Séisme",
      done: 1,
      total: 4,
      left: [
        { who: "PC FAR", what: "Reconnaître par air", dueAt: "2027-01-01T15:00:00Z", late: false, civil: false },
        { who: "PC opérationnel", what: "Ouvrir les abris.", dueAt: "2027-01-01T11:00:00Z", late: true, civil: true },
      ],
    },
  ],
  step: { who: "PC FAR", what: "Installer un PC tactique", civil: false },
  requests: [{ label: "Rotation EVASAN", civil: false }],
};

const own = buildBriefing(FACTS, words);
const civil = buildBriefing(forCivil(FACTS), words);

describe("le briefing établi sur les données", () => {
  it("dit la situation, une ligne par fait, sans répéter la nature que le titre donne déjà", () => {
    expect(own.situation).toEqual([
      "Séisme M5.9, Al Haouz, Marrakech-Safi.",
      "Gravité critique, déclaré le 1 janv. 2027, 06:42.",
      "Bâti en terre effondré. Route coupée.",
      "Bilan : décès 34, blessés 187, disparus 12.",
      "Pertes militaires : décès 1.",
      "Relevé des dommages : 5 constats, dont 3 hors d'usage.",
      "Routes coupées : Pont routier, Oued Rheraya.",
      "Sans abri : 46 personnes n'ont encore aucune place retenue.",
      "Prise en charge : 33 victimes sur place, 10 en route, 42 admises dans un hôpital.",
      "Sous-incidents : Route coupée (PK 12), Population isolée.",
      "Dernier point, 12:27 : Les secours sont à l'œuvre.",
      "Hôpital Avicenne se dit débordé. Besoins : Lits.",
    ]);
    expect(buildBriefing({ ...FACTS, title: "Douar Tikht" }, words).situation[0]).toBe("Séisme, Marrakech-Safi : Douar Tikht.");
  });

  it("met les actions en retard d'abord, puis par échéance, après ce que l'opération attend", () => {
    expect(own.next.slice(0, 3)).toEqual(["PC FAR : Installer un PC tactique.", "PC opérationnel : Ouvrir les abris (en retard, prévu 11:00).", "PC FAR : Reconnaître par air (avant 15:00)."]);
  });

  it("dit ce que le relevé des dommages appelle, aux deux publics", () => {
    for (const b of [own, civil]) expect(b.next).toEqual(expect.arrayContaining(["Reloger 46 personnes de Douar Tnirt.", "Barrer l'accès à Pont routier, Oued Rheraya."]));
  });

  it("ne compte pas les morts parmi les vies à sauver", () => {
    expect(own.aims[0]).toBe("Sauver les vies : blessés 187, disparus 12.");
    expect(own.aims).toContain(BRIEFING_FR.line.dead);
  });

  it("garde les dernières lignes de la main courante et dit combien la précèdent", () => {
    const log = Array.from({ length: 15 }, (_, k) => ({ at: `2027-01-01T${String(k).padStart(2, "0")}:00:00Z`, event: `Fait ${k}`, civil: true }));
    const { taken } = buildBriefing({ ...FACTS, log }, words);
    expect(taken[0]).toBe("3 lignes plus anciennes sont dans la main courante.");
    expect(taken).toHaveLength(13);
    expect(taken.at(-1)).toBe("14:00 : Fait 14.");
  });

  it("ne dit rien d'une province sans donnée, et dit le calme de celle qui en a", () => {
    expect(buildBriefing({ ...FACTS, hazards: [], calmIn: undefined }, words).ahead.join()).not.toContain("aléa annoncé");
    expect(buildBriefing({ ...FACTS, hazards: [] }, words).ahead[0]).toBe("Province Al Haouz : aucun aléa annoncé.");
  });

  it("une opération dont on ne sait presque rien a quand même ses six parties", () => {
    const bare = buildBriefing(
      { ...FACTS, type: "inconnu", context: undefined, toll: [], missing: 0, losses: [], subs: [], care: undefined, gaps: [], log: [], point: undefined, reports: [], hazards: [], calmIn: undefined, possible: [], far: false, lead: undefined, zones: [], units: [], sites: [], shelters: [], traces: [], plans: [], step: undefined, requests: [] },
      words,
    );
    for (const k of PARTS) expect(bare[k].length, k).toBeGreaterThan(0);
    expect(bare.concept).toEqual([BRIEFING_FR.line.no_far, BRIEFING_FR.line.units_none]);
  });
});

describe("ce que les civils en lisent", () => {
  const all = Object.values(civil).flat().join("\n");
  it("ni pertes militaires, ni moyen caché, ni action militaire", () => {
    for (const secret of ["Pertes militaires", "HMC Tikht", "Avicenne", "Génie", "Reconnaître par air", "EVASAN", "Installer un PC tactique"]) expect(all, secret).not.toContain(secret);
    expect(all).toContain("Ouvrir les abris");
    expect(all).toContain("Rouges sans lit demandé");
  });
  it("les chiffres sont ceux qu'ils voient, et le disent", () => {
    expect(civil.concept).toContain("Unités civiles ou partagées : 1, dont 1 sur zone (PC 1).");
    expect(civil.concept).toContain(BRIEFING_FR.line.units_led);
    expect(all).toContain("Hôpitaux civils ou partagés : 20 lits libres.");
  });
  it("rien n'y trahit une unité cachée : qu'il y en ait ou non, le texte est le même", () => {
    const military = FACTS.units.filter((u) => !u.civil);
    for (const far of [true, false]) {
      const hidden = buildBriefing(forCivil({ ...FACTS, far, units: military }), words);
      const none = buildBriefing(forCivil({ ...FACTS, far, units: [] }), words);
      expect(hidden).toEqual(none);
      expect(hidden.concept).toContain(BRIEFING_FR.line.units_none_civil);
      expect(hidden.concept).not.toContain(BRIEFING_FR.line.units_none);
    }
    expect(buildBriefing(forCivil(FACTS), words)).toEqual(buildBriefing(forCivil({ ...FACTS, units: FACTS.units.filter((u) => u.civil) }), words));
  });
  it("le texte proposé garde la main de l'officier, sans ce que la plateforme n'écrit qu'aux militaires ni un nom caché", () => {
    const signed: PartTexts = { ...textsOf(own), next: `${textsOf(own).next}\nRassembler les familles à Asni\nRenforcer HMC Tikht` };
    const draft = civilDraft(signed, textsOf(civil), textsOf(own), ["HMC Tikht"]);
    expect(draft.situation).toBe(textsOf(civil).situation);
    expect(draft.next).toContain("Rassembler les familles à Asni");
    expect(draft.next).not.toContain("HMC Tikht");
    expect(draft.next).not.toContain("Installer un PC tactique");
  });
});

describe("le texte d'une partie", () => {
  it("une ligne par point, sans la puce qu'on a tapée", () => {
    expect(linesOf("- Un\n\n• Deux\n3. Trois\n  Quatre  ")).toEqual(["Un", "Deux", "Trois", "Quatre"]);
    // Une heure ou un chiffre en tête de ligne n'est pas une puce.
    expect(linesOf("07:14 : Secousse\n12 disparus")).toEqual(["07:14 : Secousse", "12 disparus"]);
  });
  it("se copie en texte simple, les actions numérotées", () => {
    const text = plainText("Briefing n° 1", { ...textsOf(own), next: "Un\nDeux", ahead: "" }, BRIEFING_FR.parts);
    expect(text).toContain("ACTIONS À ENTREPRENDRE\n1. Un\n2. Deux");
    expect(text).not.toContain("ANTICIPATION");
  });
});

describe("la présentation", () => {
  it("au plus six points par page, et la suite reprend la numérotation", () => {
    const parts = { ...textsOf(own), next: Array.from({ length: 8 }, (_, k) => `Action ${k + 1}`).join("\n"), ahead: "" };
    const next = slidesOf(parts).filter((s) => s.part === "next");
    expect(next.map((s) => [s.from, s.lines.length])).toEqual([[0, 6], [6, 2]]);
    expect(slidesOf(parts).some((s) => s.part === "ahead")).toBe(false);
  });
  it("une ligne trop longue a sa page", () => {
    const pages = slidesOf({ situation: `${"a ".repeat(290)}\n${"b ".repeat(290)}`, taken: "", ahead: "", aims: "", concept: "", next: "" });
    expect(pages).toHaveLength(2);
  });
});

describe("la réponse de l'assistant", () => {
  const sent: PartTexts = { situation: "34 décès, 187 blessés.", taken: "07:14 : PC FAR activé.", ahead: "12 disparus.", aims: "Sauver.", concept: "PC FAR.", next: "Chercher." };
  const answer = (patch: Partial<PartTexts>) => draftPrompt({ ...sent, ...patch });
  it("se lit partie par partie", () => {
    expect(readDraft(answer({ aims: "Sauver les vies exposées." }), sent)).toEqual({ parts: { ...sent, aims: "Sauver les vies exposées." }, refused: [] });
    expect(readDraft(answer({}).replace("#3", "**#3**"), sent)?.parts.ahead).toBe("12 disparus.");
  });
  it("une partie dont un chiffre a changé ou disparu est refusée : la nôtre reste", () => {
    const read = readDraft(answer({ situation: "43 décès, 187 blessés.", ahead: "Des disparus." }), sent);
    expect(read?.refused).toEqual(["situation", "ahead"]);
    expect(read?.parts.situation).toBe(sent.situation);
  });
  it("sans ses six repères, elle n'est pas lue", () => {
    expect(readDraft("Voici le briefing : tout va bien.", sent)).toBeNull();
  });
});

describe("le briefing qui fait foi", () => {
  const b = (id: string, side: "civil" | "military", withdrawn = false) => ({ id, side, ...(withdrawn ? { withdrawn: { at: "", by: "", byName: "" } } : {}) }) as BriefingView;
  it("le dernier signé de son côté, hors ceux qui sont retirés", () => {
    const list = [b("4", "civil"), b("3", "military", true), b("2", "military"), b("1", "military")];
    expect(currentOf(list, "military")?.id).toBe("2");
    expect(currentOf([list[1]], "military")).toBeUndefined();
  });
});
