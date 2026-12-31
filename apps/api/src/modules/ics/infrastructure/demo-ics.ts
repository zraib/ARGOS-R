// ============================================================================
// IRIS — formulaires ICS de DÉMONSTRATION (`SEED_DEMO_DATA=on`)
//
// Semés une seule fois, quand la station n'a encore rien enregistré : le
// dossier de commandement du séisme d'Al Haouz (INC-2616), première période
// opérationnelle. Chaque formulaire porte `seeded: true` : passer à
// `SEED_DEMO_DATA=off` retire ce qui en reste, et garde ceux des opérateurs.
// ============================================================================

import { DEMO_PEOPLE } from "@/common/demo-people";
import { SEED_INCIDENTS } from "@/modules/domain/seed.data";
import { blankSections, type IcsEvent, type IcsForm, type IcsKind, type IcsState, type IcsStatus } from "@/modules/ics/domain/ics";

const INCIDENT = "INC-2616";

interface Person {
  by: string;
  byName: string;
}

const CHEF: Person = { by: "demo-cos", byName: DEMO_PEOPLE.farChef };
const PLANIF: Person = { by: "demo-planif", byName: DEMO_PEOPLE.farPlanification };
const OPS: Person = { by: "demo-ops", byName: DEMO_PEOPLE.farOperations };
const TRANS: Person = { by: "demo-trans", byName: "Cdt. H. Berrada" };
const MED: Person = { by: "demo-med", byName: "Méd. Cdt. S. Ouazzani" };
const PC: Person = { by: "demo-pc", byName: "Adj. R. Chraibi" };

const PERIOD = "Période 1 — J0 07:00 → 19:00";

/**
 * Les heures sont prises entre le séisme et maintenant, jamais dans le futur :
 * `t(0.5)` tombe à mi-chemin, quelle que soit l'heure du démarrage.
 */
export function demoIcsState(now: Date): IcsState {
  const start = Date.parse(SEED_INCIDENTS.find((i) => i.id === INCIDENT)?.createdAt ?? "") || now.getTime() - 6 * 3_600_000;
  const span = Math.max(now.getTime() - start, 60_000);
  const t = (frac: number) => new Date(start + Math.round(span * frac)).toISOString();

  const created = (at: string, who: Person): IcsEvent => ({ kind: "created", at, ...who, status: "draft" });
  const edited = (at: string, who: Person, fields: string[]): IcsEvent => ({ kind: "edited", at, ...who, fields });
  const status = (at: string, who: Person, to: IcsStatus): IcsEvent => ({ kind: "status", at, ...who, status: to });

  const form = (
    n: number,
    kind: IcsKind,
    author: Person,
    sections: Record<string, string>,
    history: IcsEvent[],
  ): IcsForm => {
    const last = history[history.length - 1];
    const current: IcsStatus = [...history].reverse().find((e) => e.status)?.status ?? "draft";
    const approval = current === "approved" ? history.filter((e) => e.kind === "status" && e.status === "approved").at(-1) : undefined;
    return {
      id: `FI-${n}`,
      kind,
      incidentId: INCIDENT,
      period: PERIOD,
      sections: { ...blankSections(kind), ...sections },
      status: current,
      approved: approval ? { at: approval.at, by: approval.by, byName: approval.byName } : null,
      createdAt: history[0].at,
      by: author.by,
      byName: author.byName,
      updatedAt: last.at,
      history,
      seeded: true,
    };
  };

  const forms: IcsForm[] = [
    form(
      1,
      "201",
      CHEF,
      {
        situation:
          "Séisme M5,9 à 06:42, épicentre au nord du Haut Atlas, 18 km de profondeur.\nEffondrements de bâti en terre dans les douars d'altitude ; trois axes de vallée coupés ; quatre douars isolés.",
        objectives: "Sauver les personnes ensevelies.\nOuvrir un accès routier vers les douars isolés.\nTrier et évacuer les blessés graves vers Marrakech.",
        actions: "Reconnaissance héliportée à 07:20.\nDéblaiement de l'école communale (SUB-1) en cours.\nPMA ouvert à Amizmiz.",
        organization: `Chef du PC FAR : ${DEMO_PEOPLE.farChef}. PC tactique à Amizmiz : ${DEMO_PEOPLE.pctChef}. Cellule planification et renseignement : ${DEMO_PEOPLE.farPlanification}.`,
        resources: "3e Bataillon du Génie (déployé), 7e Régiment Aéroporté (en alerte), 2 hélicoptères EVASAN.",
      },
      [created(t(0.06), CHEF), edited(t(0.1), CHEF, ["situation", "actions"]), status(t(0.12), CHEF, "review"), status(t(0.14), CHEF, "approved")],
    ),
    form(
      2,
      "202",
      PLANIF,
      {
        objectives:
          "1. Achever la recherche dans les trois douars prioritaires avant 13:00.\n2. Rouvrir la route de vallée au PK 12 avant la nuit.\n3. Évacuer tous les blessés rouges dans l'heure suivant leur tri.",
        emphasis: "Priorité absolue au sauvetage. Aucun engagement de nuit en zone d'éboulement sans avis du génie.",
        weather: "Ciel clair, 4 °C au lever, 19 °C l'après-midi. Vent faible. Risque de répliques.",
        safety: "Casque et masque anti-poussière obligatoires dans les ruines. Évacuer tout bâtiment fissuré à chaque réplique.",
      },
      [created(t(0.1), PLANIF), status(t(0.16), PLANIF, "review"), status(t(0.18), CHEF, "approved")],
    ),
    form(
      3,
      "203",
      PLANIF,
      {
        command: `Chef du PC FAR : ${DEMO_PEOPLE.farChef}\nChef du PC tactique : ${DEMO_PEOPLE.pctChef}\nÉquipe sécurité : ${DEMO_PEOPLE.pctSecurite}\nWali, chef du PC opérationnel : ${DEMO_PEOPLE.wali}`,
        general: `Opérations et synthèse : ${DEMO_PEOPLE.farOperations}\nPlanification et renseignement : ${DEMO_PEOPLE.farPlanification}\nLogistique : ${DEMO_PEOPLE.farLogistique}\nTransmissions : ${TRANS.byName}`,
        branches: "Division Nord (Amizmiz) : 3e Bataillon du Génie\nDivision Sud (Talat N'Yaaqoub) : à constituer\nGroupe santé : Méd. Cdt. S. Ouazzani",
      },
      [created(t(0.2), PLANIF), edited(t(0.3), PLANIF, ["branches"]), status(t(0.32), PLANIF, "review")],
    ),
    form(
      4,
      "204",
      OPS,
      {
        division: "Division Nord — Amizmiz et douars de la vallée",
        resources: "3e Bataillon du Génie : 2 sections de déblaiement, 1 engin de levage.\nÉquipe cynophile de recherche.",
        work: "Déblayer l'école communale (SUB-1).\nOuvrir la piste vers Douar Tinzert.\nAppuyer le PMA d'Amizmiz.",
        instructions: "Rendre compte au PC toutes les deux heures. Signaler toute victime retrouvée au PMA.",
        communications: "Canal 2 (opérations Nord). Repli : téléphone satellite du chef de division.",
      },
      [created(t(0.24), OPS), status(t(0.34), OPS, "review")],
    ),
    form(
      5,
      "205",
      TRANS,
      {
        channels: "Canal 1 — Commandement (PC FAR, PC tactique)\nCanal 2 — Opérations Nord\nCanal 3 — Opérations Sud\nCanal 4 — Santé et EVASAN\nCanal 5 — Logistique",
        instructions: "Messages brefs, indicatif en tête. Le canal 1 est réservé au commandement. Point radio à chaque heure ronde.",
      },
      [created(t(0.04), TRANS), status(t(0.05), TRANS, "review"), status(t(0.08), CHEF, "approved")],
    ),
    form(
      6,
      "206",
      MED,
      {
        aid: "PMA Amizmiz (ouvert)\nPMA Talat N'Yaaqoub (ouvert)\nPoint de tri Tizi N'Test",
        transport: "Ambulances de la Protection civile ; 2 hélicoptères pour les rouges des douars isolés.",
        hospitals: "Hôpital Militaire Avicenne (Marrakech) — réanimation presque pleine.\nHôpital Militaire d'Instruction Mohammed V (Rabat) — par voie aérienne.",
        procedures: "",
      },
      [created(t(0.4), MED), edited(t(0.6), MED, ["hospitals"])],
    ),
    form(
      7,
      "209",
      PLANIF,
      {
        summary: "Recherches en cours dans trois douars. Route de vallée toujours coupée au PK 12.",
        casualties: "34 décès, 187 blessés, 12 disparus (bilan de la wilaya).",
        threats: "Répliques possibles ; éboulements sur la route de Tizi N'Test.",
        resources: "",
        outlook: "",
      },
      [created(t(0.7), PLANIF)],
    ),
    form(
      8,
      "214",
      PC,
      {
        unit: "PC tactique — Amizmiz",
        activities:
          "07:05 Ouverture du PC.\n07:20 Décollage de la reconnaissance héliportée.\n08:20 Route de vallée signalée coupée au PK 12.\n09:15 Quatre douars sans accès routier.",
      },
      [created(t(0.08), PC), edited(t(0.45), PC, ["activities"]), status(t(0.5), PC, "review"), status(t(0.55), CHEF, "approved")],
    ),
  ];
  return { forms, seq: forms.length };
}

/** Retire les formulaires de démonstration ; rend le nombre retiré. */
export function withoutDemo(state: IcsState): { state: IcsState; removed: number } {
  const forms = state.forms.filter((f) => f.seeded !== true);
  return { state: { ...state, forms }, removed: state.forms.length - forms.length };
}
