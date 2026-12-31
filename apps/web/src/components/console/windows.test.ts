import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Toute fenêtre qui ajoute ou modifie emploie `ComposerModal`, toute fiche qui
// se lit `RecordModal` (ADR 0059). `Modal` nue reste à celles-ci, et chacune
// dit pourquoi.
const NUES: Record<string, string> = {
  "app/capacite/hospinet/page.tsx": "le registre des hôpitaux de campagne autonomes et l'affecteur : des panneaux de travail",
  "app/capacite/opsnet/page.tsx": "l'affecteur : un panneau de travail",
  "app/operations/situation/page.tsx": "une tuile agrandie",
  "components/abris/composeur/SiteComposer.tsx": "la table de travail d'un abri, plein cadre",
  "components/annuaire/PersonProfileModal.tsx": "le profil d'une personne, à onglets",
  "components/command/AlertModal.tsx": "l'état d'alerte pour qui ne peut pas le changer",
  "components/comms/FlashGate.tsx": "un message à accuser avant de continuer",
  "components/console/ComposerModal.tsx": "le modèle",
  "components/console/RecordModal.tsx": "le modèle",
  "components/console/PointPicker.tsx": "la carte où l'on pose un point",
  "components/dashboard/IncidentDetailModal.tsx": "le tableau de bord d'un incident",
  "components/field-hospitals/DeployFieldHospitalModal.tsx": "`Composer` posé à la main, avec sa carte",
  "components/flux/WeatherPopup.tsx": "la météo d'un lieu",
  "components/health/HospinetIAPanel.tsx": "l'analyse d'un établissement",
  "components/morgue/AddMorgueModal.tsx": "`Composer` posé à la main, avec sa carte",
  "components/morgue/DeployMobileModal.tsx": "`Composer` posé à la main, avec sa carte",
  "components/org/AddEntityModals.tsx": "`Composer` posé à la main, avec sa carte",
  "components/substances/SubstanceSheetModal.tsx": "la fiche d'une substance",
  "components/triage/VictimModal.tsx": "le parcours d'une victime, dont chaque geste a sa fenêtre",
};

const SRC = join(__dirname, "../..");
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".tsx") && !e.name.includes(".test.") ? [join(dir, e.name)] : []));

describe("les fenêtres (ADR 0059)", () => {
  it("n'emploient `Modal` nue que là où c'est dit", () => {
    const trouvees = files(SRC)
      .filter((f) => /from "(@\/components\/ui|\.|\.\.\/ui)\/Modal"/.test(readFileSync(f, "utf8")))
      .map((f) => relative(SRC, f).split(sep).join("/"))
      .sort();
    expect(trouvees).toEqual(Object.keys(NUES).sort());
  });

  it("ne demandent rien par les boîtes du navigateur", () => {
    const fautives = files(SRC).filter((f) => /\bwindow\.(confirm|prompt|alert)\(/.test(readFileSync(f, "utf8")));
    expect(fautives.map((f) => relative(SRC, f))).toEqual([]);
  });
});
