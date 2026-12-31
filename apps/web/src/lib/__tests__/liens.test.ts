import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_FLAGS, HREF, incidentHref, opensHref, type NavContext } from "@/lib/nav";
import { DEFAULT_ROLE_FEATURES } from "@/lib/data/users";

// Un lien, un bouton ou une alerte qui mène à un écran demande d'abord s'il
// s'ouvre à ce compte (ADR 0069) : `ScreenLink`, ou `useOpens` avant
// `router.push`. Tout compte lit les incidents et la messagerie : on y mène
// sans demander. `recordHref` reste sur la page ; `areaEntryHref` choisit déjà.
const POUR_TOUS = /recordHref\(|areaEntryHref\(|HREF\.(incidents|mosaic|comms)\b|incidentHref\(|channelHref\(|SIGNALS_HREF|HOME_HREF|PROFILE_HREF/;
const ECRAN = /HREF\b|Href\(|"\/(capacite|operations|anticipation|simulation|administration)/;

/** Ceux qui mènent à un écran sans demander : la page d'où l'on part dit déjà que l'autre est ouverte. */
const SANS_DEMANDER: Record<string, string> = {
  "app/operations/rapports/page.tsx": "le poste, montré au seul responsable",
  "app/operations/repartition/_parts/MovesView.tsx": "le même écran, une fois la fiche fermée",
  "components/dashboards/RegisterMap.tsx": "les registres que le tableau de bord a déjà filtrés",
  "components/dashboards/ShelterPlans.tsx": "un abri, depuis le registre des abris",
  "components/home/SectionLauncher.tsx": "le poste, montré au seul responsable",
  "components/poste/EntitySwitch.tsx": "le poste, d'une entité à l'autre",
  "components/releases/IncidentReleases.tsx": "un communiqué que le serveur a servi à ce compte",
  "components/shell/UserMenu.tsx": "le poste, montré au seul responsable",
  "components/whatif/WhatIfPageShell.tsx": "l'accueil des simulateurs, depuis l'un d'eux",
};

const SRC = join(__dirname, "../..");
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [join(dir, e.name)] : []));

/** Les destinations d'un fichier qui ne sont pas ouvertes à tous, et qui ne passent ni par `ScreenLink` ni par une garde. */
function nues(source: string): string[] {
  const liens = [...source.matchAll(/<Link\b[^>]*?\bhref=(\{(?:[^{}]|\{[^{}]*\})*\}|"[^"]*")/g)].map((m) => m[1]);
  const pas = [...source.matchAll(/router\.(?:push|replace)\(([^;\n]*)/g)].map((m) => m[1]);
  const gardee = /\bopens\(|\bmapOpen\b|\bitemVisible\(|\bopensHref\(/.test(source);
  return [...liens, ...pas].filter((x) => ECRAN.test(x) && !POUR_TOUS.test(x)).filter(() => !gardee);
}

describe("les chemins entre écrans (ADR 0069)", () => {
  it("demandent si l'écran s'ouvre à ce compte", () => {
    const trouves = Object.fromEntries(files(SRC).map((f) => [relative(SRC, f).split(sep).join("/"), nues(readFileSync(f, "utf8"))] as const).filter(([, x]) => x.length > 0));
    expect(Object.keys(trouves).sort()).toEqual(Object.keys(SANS_DEMANDER).sort());
  });

  it("suivent la règle du menu : la carte est fermée au responsable d'équipement, l'incident lui est ouvert", () => {
    const ctx: NavContext = { role: "resp_equipment", flags: DEFAULT_FLAGS, roleFeatures: DEFAULT_ROLE_FEATURES, permissions: ["incidents:view", "map:view"] as unknown as NavContext["permissions"] };
    expect(opensHref(HREF.map, ctx)).toBe(false);
    expect(opensHref(`${incidentHref("INC-1")}?vue=x`, ctx)).toBe(true);
    expect(opensHref("/nulle-part", ctx)).toBe(true);
  });
});
