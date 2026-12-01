import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Logger } from "@nestjs/common";

// ============================================================================
// ARGOS — instantané JSON sur disque : la persistance de tout ce qui n'est pas
// encore en base
//
// Les dépôts du domaine (unités, hôpitaux, abris, missions, comptes rendus,
// types d'incident, alertes sismiques, météo) sont encore in-memory ; l'audit,
// les drapeaux de fonctionnalité, les bons de travail, les comptes et les
// incidents ont un dépôt PostgreSQL (DB_DRIVER=postgres). Cet utilitaire
// écrit et relit un instantané JSON par module pour que l'état SURVIVE aux
// redémarrages — sur le poste du développeur comme sur la station déployée.
//
// QUI DÉCIDE. `STATE_SNAPSHOT` tranche explicitement :
//   - `on`  : persistance active, quels que soient NODE_ENV et DB_DRIVER — c'est
//             le réglage du DÉPLOIEMENT (deploy/), où le dossier est un volume
//             Docker. Avec DB_DRIVER=postgres, les modules qui ont un dépôt
//             Drizzle n'appellent pas cet utilitaire : pas de double écriture.
//             Une exception, le temps du passage : `domain.json` garde aussi
//             les incidents, déjà en base, tant que le reste du domaine n'y
//             est pas — c'est ce qui permet de revenir à DB_DRIVER=memory.
//   - `off` : jamais (tests, ou base complète le jour où tout y sera).
//   - absent : le réglage historique — actif en mémoire, hors production et
//             hors tests. `DEV_PERSIST` reste lu, pour compatibilité.
// Sans `STATE_SNAPSHOT=on`, un déploiement en NODE_ENV=production perdrait
// TOUT le domaine à chaque redémarrage sans qu'aucun message ne le dise :
// c'est exactement le cas que ce réglage rend impossible à ignorer.
//
// - Dossier (défaut) : <cwd>/.dev-data (git-ignoré) — réglable via DEV_DATA_DIR
//   (le déploiement monte un volume sur /data).
// - Réinitialiser : supprimer le dossier.
//
// ÉCRITURE SÛRE. Sur la station, ces fichiers SONT la base : une écriture
// interrompue (coupure, arrêt du conteneur) ne doit jamais laisser un fichier
// tronqué. Chaque écriture passe par un fichier temporaire renommé d'un coup
// (atomique sur un même volume), et la version précédente est gardée en
// `<nom>.json.bak`. À la relecture, un fichier illisible n'est JAMAIS remplacé
// en silence par le jeu de démonstration : on reprend la copie `.bak`, et le
// fichier abîmé est mis de côté (`<nom>.corrupt-<horodatage>.json`) pour
// qu'aucune donnée ne soit écrasée. Les échecs d'écriture sont journalisés.
// ============================================================================

const log = new Logger("StateSnapshot");

const DATA_DIR = process.env.DEV_DATA_DIR ?? resolve(process.cwd(), ".dev-data");

const NODE_ENV = process.env.NODE_ENV ?? "development";

/** Lecture du réglage explicite : `on`, `off`, ou rien. */
function explicitSetting(): "on" | "off" | undefined {
  const raw = (process.env.STATE_SNAPSHOT ?? process.env.DEV_PERSIST ?? "").trim().toLowerCase();
  return raw === "on" || raw === "off" ? raw : undefined;
}

/**
 * Persistance active : explicitement demandée, sinon le réglage historique —
 * mode mémoire, hors production ET hors tests (isolation des specs).
 */
export const DEV_PERSIST = (() => {
  const explicit = explicitSetting();
  if (explicit) return explicit === "on";
  return (process.env.DB_DRIVER ?? "memory") === "memory" && NODE_ENV !== "production" && NODE_ENV !== "test";
})();

/** Où l'instantané est écrit — pour le dire au démarrage et dans la santé. */
export const STATE_SNAPSHOT_DIR = DATA_DIR;

/** Relit un instantané ; renvoie le repli si absent ou persistance off. */
export function loadDevState<T>(name: string, fallback: T): T {
  if (!DEV_PERSIST) return fallback;
  return readSnapshot(DATA_DIR, name, fallback);
}

/**
 * Lecture d'un instantané dans un dossier donné (exportée pour les tests).
 *
 * Absent : le repli. Illisible : la copie `.bak` de l'écriture précédente ; et
 * le fichier abîmé est mis de côté, jamais écrasé — sans quoi la prochaine
 * écriture remplaçait l'état réel par le jeu de démonstration.
 */
export function readSnapshot<T>(dir: string, name: string, fallback: T): T {
  const file = join(dir, `${name}.json`);
  if (!existsSync(file)) return fallback;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch (e) {
    const aside = join(dir, `${name}.corrupt-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    try {
      renameSync(file, aside);
    } catch {
      /* le fichier reste en place : rien n'est perdu, il sera lu de nouveau */
    }
    const backup = `${file}.bak`;
    if (existsSync(backup)) {
      try {
        const restored = JSON.parse(readFileSync(backup, "utf8")) as T;
        log.error(`Instantané « ${name} » illisible (${(e as Error).message}) : copie précédente reprise, fichier abîmé mis de côté dans ${aside}.`);
        return restored;
      } catch {
        /* la copie aussi est illisible : voir ci-dessous */
      }
    }
    log.error(
      `Instantané « ${name} » illisible et sans copie exploitable (${(e as Error).message}). ` +
        `Fichier mis de côté dans ${aside} — à restaurer depuis une sauvegarde. Démarrage sur l'état initial.`,
    );
    return fallback;
  }
}

/**
 * Écrit un instantané maintenant (exportée pour les tests) : fichier
 * temporaire puis renommage, version précédente gardée en `.bak`.
 */
export function writeSnapshot(dir: string, name: string, data: unknown): void {
  const file = join(dir, `${name}.json`);
  const tmp = `${file}.tmp`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  if (existsSync(file)) copyFileSync(file, `${file}.bak`);
  renameSync(tmp, file);
}

const timers = new Map<string, NodeJS.Timeout>();
const pending = new Map<string, unknown>();

function flushOne(name: string): void {
  const data = pending.get(name);
  pending.delete(name);
  timers.delete(name);
  try {
    writeSnapshot(DATA_DIR, name, data);
  } catch (e) {
    // Jamais silencieux : sur la station, un instantané qui ne s'écrit plus est
    // une perte de données en cours.
    log.error(`Écriture de l'instantané « ${name} » impossible dans ${DATA_DIR} : ${(e as Error).message}`);
  }
}

/** Écrit un instantané (débounce 150 ms pour coalescer les rafales d'écriture). */
export function saveDevState(name: string, data: unknown): void {
  if (!DEV_PERSIST) return;
  const prev = timers.get(name);
  if (prev) clearTimeout(prev);
  pending.set(name, data);
  const t = setTimeout(() => flushOne(name), 150);
  // Ne pas maintenir le process en vie juste pour un flush en attente : l'arrêt
  // propre appelle `flushDevState` (voir DatabaseModule).
  t.unref?.();
  timers.set(name, t);
}

/** Écrit tout de suite les instantanés en attente — à l'arrêt de l'application. */
export function flushDevState(): void {
  for (const name of [...pending.keys()]) {
    const t = timers.get(name);
    if (t) clearTimeout(t);
    flushOne(name);
  }
}
