import { Logger } from "@nestjs/common";

// ============================================================================
// ARGOS — le jeu de DÉMONSTRATION est-il semé ? (`SEED_DEMO_DATA`)
//
// Une station de production ne doit montrer que des données réelles : des
// incidents inventés, des occupations hospitalières estimées ou des messages
// d'exemple ne se distinguent pas, à l'écran, d'une vraie situation.
//
//   - `on`  : le jeu de démonstration est semé (développement, tests,
//             présentations) : incidents, unités, hôpitaux de campagne,
//             services, abris, morgues, registre DVI, matériel, fil, file de
//             besoins, mouvements, convois, messagerie d'exemple, écrans du
//             catalogue, bons de travail ;
//   - `off` : rien de tout cela. Les listes partent vides ; seuls restent les
//             référentiels réels (hôpitaux : noms, positions, capacités en
//             lits — occupation à zéro tant qu'elle n'est pas déclarée).
//   - absent : `on`, sauf avec `NODE_ENV=production` où c'est `off`.
//
// Même esprit que `SEED_DEMO_ACCOUNTS` (comptes de démonstration, voir
// `modules/iam/users.service.ts`). Lu au démarrage, dans le constructeur de
// chaque service qui sème : la valeur est relue à chaque appel pour que les
// tests puissent la changer entre deux instanciations.
//
// Passer de `on` à `off` sur une station qui a déjà tourné avec la
// démonstration retire au démarrage ce qui est ENCORE le jeu semé (mêmes
// identifiants, jamais modifié) et garde tout ce qu'un opérateur a créé ou
// modifié. Une ligne de journal dit ce qui a été retiré.
// ============================================================================

/** Le jeu de démonstration est-il semé sur cette station ? */
export function demoDataEnabled(): boolean {
  const raw = (process.env.SEED_DEMO_DATA ?? "").trim().toLowerCase();
  if (raw === "on") return true;
  if (raw === "off") return false;
  return (process.env.NODE_ENV ?? "development") !== "production";
}

/** Ce que le démarrage a retiré du jeu de démonstration, par service — dit en une ligne. */
const removed: string[] = [];

/** Note ce qu'un service a retiré du jeu de démonstration (« 11 incidents », « 5 messages »…). */
export function noteDemoRemoval(parts: string[]): void {
  removed.push(...parts.filter(Boolean));
}

/**
 * Journalise, en une ligne, ce qui a été retiré du jeu de démonstration
 * depuis le dernier appel — rien si rien n'a été retiré. Appelé une fois au
 * démarrage, quand tous les services ont relu leur état.
 */
export function logDemoRemovals(log: Pick<Logger, "log"> = new Logger("Démonstration")): void {
  if (removed.length === 0) return;
  log.log(`SEED_DEMO_DATA=off — jeu de démonstration retiré de la station : ${removed.join(", ")}. Ce qu'un opérateur a créé ou modifié est conservé.`);
  removed.length = 0;
}
