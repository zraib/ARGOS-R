// ============================================================================
// IRIS — communiqués de DÉMONSTRATION (`SEED_DEMO_DATA=on`) sur le séisme
// d'Al Haouz : un diffusé, un qui attend le Wali, un que vérifie le PC FAR.
// `SEED_DEMO_DATA=off` les retire.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import type { ReleaseActor, ReleaseStep, ReleaseStepName, ReleasesState } from "@/modules/releases/domain/releases";

const COM: ReleaseActor = { by: "i.ouazzani", byName: "Attachée de presse Imane Ouazzani", byRole: "pco_communication" };
const FAR: ReleaseActor = { by: "b.haddad", byName: DEMO_PEOPLE.farOperations, byRole: "far_operations" };
const WALI: ReleaseActor = { by: "w.marrakech", byName: "Farid Chafik", byRole: "wali" };

export function demoReleasesState(now: Date): ReleasesState {
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const step = (name: ReleaseStepName, who: ReleaseActor, minutes: number): ReleaseStep => ({ step: name, ...who, at: at(minutes) });
  const common = { incidentId: "INC-2616", ...COM, version: 1, askCheck: false, seeded: true } as const;
  return {
    seq: 3,
    items: [
      {
        ...common, id: "CP-0003", number: 3, stage: "check", checkFor: "military",
        title: "Les blessés graves évacués par hélicoptère",
        text: "Les Forces armées royales et la Protection civile évacuent par hélicoptère les blessés graves des douars encore coupés de la route.\n\nLes familles peuvent demander des nouvelles d'un proche dans les abris d'Amizmiz et d'Ijoukak.",
        at: at(-18), editedAt: at(-18), steps: [step("sent", COM, -15)],
      },
      {
        ...common, id: "CP-0002", number: 2, stage: "approval",
        title: "Séisme d'Al Haouz : la RN10 réservée aux secours",
        text: "La RN10 est réservée aux secours entre Asni et Ijoukak jusqu'à nouvel ordre. Les habitants sont priés de ne pas prendre la route vers les communes de montagne.\n\nLes dons se déposent à Marrakech, jamais sur place.",
        at: at(-34), editedAt: at(-32), steps: [step("sent", COM, -30)],
      },
      {
        ...common, id: "CP-0001", number: 1, stage: "out", checkFor: "asked", askCheck: true, outlets: ["agency", "broadcast", "local"],
        title: "Séisme d'Al Haouz : où trouver un abri",
        text: "Un séisme de magnitude 5,9 a touché la province d'Al Haouz. Des abris sont ouverts à Amizmiz, Ijoukak et Talat N'Yaaqoub.\n\nNe rentrez pas dans un bâtiment fissuré. En cas d'urgence, appelez la Protection civile.",
        at: at(-130), editedAt: at(-126),
        steps: [step("sent", COM, -125), step("checked", FAR, -112), step("approved", WALI, -104), step("out", COM, -98)],
      },
    ],
  };
}
