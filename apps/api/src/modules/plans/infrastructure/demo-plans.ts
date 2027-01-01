// ============================================================================
// IRIS — registre des plans de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semé une seule fois, quand la station n'a encore rien enregistré. Chaque
// plan porte `seeded: true` : passer à `SEED_DEMO_DATA=off` retire ce qui en
// reste, et garde les plans inscrits par les opérateurs. Le plan séisme est
// déclenché avec le plan ORSEC de démonstration (demo-orsec.ts).
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { DEMO_DONE, DEMO_QUAKE, DEMO_STEPS, demoClock } from "@/common/demo-quake";
import type { Plan, PlanEvent, PlanStatus, PlansState } from "@/modules/plans/domain/plans";
import type { Role } from "@/shared/permissions";

type Scope = Partial<Pick<Plan, "hazards" | "national" | "regions" | "place" | "note" | "reviewBy">>;
/** Ce que fait faire une action : la fonction, le délai en minutes, le texte. */
type Step = [owner: Role, delay: number, text: string];

export function demoPlansState(now: Date): PlansState {
  const days = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60_000).toISOString();
  const inDays = (n: number) => days(-n).slice(0, 10);
  const planif = { by: "demo-planif", byName: DEMO_PEOPLE.farPlanification };
  const wali = { by: "demo-dos", byName: DEMO_PEOPLE.wali };
  const created = (at: string, status: PlanStatus, version: string): PlanEvent => ({ kind: "created", at, ...planif, status, version });
  const status = (at: string, to: PlanStatus): PlanEvent => ({ kind: "status", at, ...planif, status: to });
  const plan = (id: string, name: string, version: string, current: PlanStatus, scope: Scope, steps: Step[], history: PlanEvent[], triggered: Plan["triggered"] = null): Plan => ({
    id,
    name,
    hazards: [],
    national: false,
    regions: [],
    place: "",
    version,
    note: "",
    reviewBy: null,
    ...scope,
    actions: steps.map(([owner, delay, text], i) => ({ id: `A-${i + 1}`, text, owner, delay })),
    status: current,
    triggered,
    updatedAt: history[history.length - 1].at,
    history,
    seeded: true,
  });
  const quake = demoClock(now);
  const since = quake(DEMO_STEPS.plan);
  return {
    items: [
      plan(
        DEMO_QUAKE.planId,
        DEMO_QUAKE.planName,
        "v4.2",
        "active",
        {
          hazards: ["quake"],
          regions: ["Marrakech-Safi"],
          place: "Haut Atlas",
          reviewBy: inDays(240),
          note: "Dispositions spécifiques séisme. Service pilote : Protection civile de Marrakech-Safi.",
        },
        [
          ["coia", 30, "Activer le PC FAR et désigner son chef"],
          ["far_operations", 60, "Reconnaître par hélicoptère les vallées isolées"],
          ["pct_securite", 90, "Fermer les routes menacées d'éboulement"],
          ["pco_operations", 120, "Recenser les douars isolés avec les autorités locales"],
          ["pco_communication", 120, "Publier un premier communiqué : numéros d'urgence, zones à éviter"],
          ["far_logistique", 180, "Déployer les hôpitaux de campagne au plus près des vallées"],
          ["pco_logistique", 240, "Ouvrir les abris et y accueillir les familles"],
          ["pco_technique", 360, "Contrôler les barrages, les ponts et les bâtiments publics"],
        ],
        [
          created(days(400), "active", "v4.1"),
          status(days(20), "review"),
          { kind: "edited", at: days(15), ...planif, fields: ["version", "actions"], version: "v4.2" },
          status(days(10), "active"),
          { kind: "triggered", at: since, ...wali, incidentId: DEMO_QUAKE.incidentId },
        ],
        { since, ...wali, incidentId: DEMO_QUAKE.incidentId, done: DEMO_DONE.map((d) => ({ id: d.id, at: quake(d.at), by: "demo-action", byName: d.byName })) },
      ),
      plan(
        "PL-009",
        "Plan Inondation — Bassin de l'Ourika",
        "v3.0",
        "active",
        { hazards: ["flood", "rain"], regions: ["Marrakech-Safi"], place: "Bassin de l'Ourika", reviewBy: inDays(-20) },
        [
          ["pco_operations", 0, "Prévenir les douars et les campings de la vallée"],
          ["pct_securite", 30, "Fermer la route de la vallée et les gués"],
          ["pco_logistique", 90, "Ouvrir les abris en amont et en aval"],
          ["far_operations", 120, "Mettre en alerte les moyens de sauvetage en eaux vives"],
        ],
        [created(days(30), "active", "v3.0")],
      ),
      plan(
        "PL-021",
        "Plan Héliportage EVASAN",
        "v2.1",
        "active",
        { national: true, reviewBy: inDays(300) },
        [
          ["coia", 15, "Désigner les hélicoptères et leurs équipages"],
          ["far_logistique", 45, "Ouvrir et baliser les zones de poser"],
          ["pct_logistique", 60, "Trier les évacués et donner l'ordre de départ"],
        ],
        [created(days(12), "active", "v2.1")],
      ),
      plan(
        "PL-018",
        "Plan NRBC — Zone portuaire",
        "v1.4",
        "review",
        { hazards: ["nrbc"], regions: ["Casablanca-Settat"], place: "Port de Casablanca" },
        [
          ["pct_securite", 0, "Isoler le quai et mettre les équipes au vent"],
          ["pco_communication", 15, "Demander à la population de rester à l'intérieur, fenêtres fermées"],
          ["far_operations", 45, "Engager l'unité de défense NRBC"],
          ["pco_logistique", 120, "Préparer la décontamination devant l'hôpital de repli"],
        ],
        [created(days(500), "active", "v1.3"), status(days(90), "review"), { kind: "edited", at: days(90), ...planif, fields: ["version"], version: "v1.4" }],
      ),
      plan(
        "PL-025",
        "Plan Feux de forêt — Rif",
        "v2.0",
        "active",
        { hazards: ["fire"], regions: ["Tanger-Tétouan-Al Hoceïma"], place: "Rif", reviewBy: inDays(120) },
        [
          ["pco_operations", 0, "Interdire l'accès aux massifs et prévenir les douars"],
          ["far_operations", 30, "Mettre en alerte les bombardiers d'eau"],
          ["pct_operations", 60, "Placer les colonnes de première intervention aux entrées du massif"],
          ["pco_logistique", 120, "Ouvrir un abri par commune menacée"],
        ],
        [created(days(45), "active", "v2.0")],
      ),
      plan(
        "PL-007",
        "Plan Grand Froid — Moyen Atlas",
        "v1.2",
        "expired",
        { hazards: ["cold"], regions: ["Béni Mellal-Khénifra", "Fès-Meknès"], place: "Moyen Atlas", reviewBy: inDays(-210) },
        [
          ["pco_logistique", 0, "Distribuer bois, couvertures et vivres aux douars isolés"],
          ["pco_operations", 60, "Ouvrir les barrières de neige et déneiger les axes"],
        ],
        [created(days(600), "active", "v1.2"), status(days(210), "expired")],
      ),
      plan(
        "PL-030",
        "Contingence Épidémie — Sud",
        "v0.9",
        "draft",
        { hazards: ["epidemic"], regions: ["Drâa-Tafilalet"] },
        [["pco_communication", 60, "Diffuser les gestes de prévention"]],
        [created(days(8), "draft", "v0.9")],
      ),
      plan(
        "PL-012",
        "Plan Évacuation urbaine — Agadir",
        "v3.3",
        "active",
        { hazards: ["quake", "flood"], regions: ["Souss-Massa"], place: "Agadir", reviewBy: inDays(25) },
        [
          ["pco_operations", 0, "Désigner les quartiers à évacuer et les points de rassemblement"],
          ["pct_securite", 45, "Tenir les axes de sortie à sens unique"],
          ["pco_logistique", 60, "Affréter les autocars et ouvrir les abris de repli"],
        ],
        [created(days(60), "active", "v3.3")],
      ),
    ],
    seq: 30,
  };
}

/**
 * Les plans de démonstration d'avant l'ADR 0084 n'avaient que des textes : ils
 * reçoivent leur contenu, et gardent leur état, leur déclenchement et leur
 * histoire. Un plan inscrit par un opérateur n'est jamais touché.
 */
export function refreshDemo(raw: unknown, now: Date): unknown {
  const items = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return raw;
  const models = new Map(demoPlansState(now).items.map((p) => [p.id, p]));
  return {
    ...(raw as object),
    items: items.map((p: Partial<Plan> | null) => {
      const m = p?.seeded === true && !Array.isArray(p.hazards) ? models.get(p.id ?? "") : undefined;
      return m ? { ...p, hazards: m.hazards, national: m.national, regions: m.regions, place: m.place, reviewBy: m.reviewBy, actions: m.actions } : p;
    }),
  };
}

/** Retire les plans de démonstration ; rend le nombre de plans retirés. */
export function withoutDemo(state: PlansState): { state: PlansState; removed: number } {
  const items = state.items.filter((p) => p.seeded !== true);
  return { state: { ...state, items }, removed: state.items.length - items.length };
}
