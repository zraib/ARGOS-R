import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Logger } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { SerialWriter } from "@/common/serial-writer";
import type { Db } from "@/db/client";
import { stateSnapshots } from "@/db/schema";

// ============================================================================
// ARGOS — l'état des modules qui n'ont pas de table à eux
//
// Les comptes, les incidents, l'audit, les drapeaux de fonctionnalité et les
// bons de travail ont leurs tables (DB_DRIVER=postgres). Le reste (unités,
// hôpitaux, abris, morgues, matériel, fil d'activité, comptes rendus, niveau
// d'alerte, messagerie et pièces jointes, alertes adressées, missions,
// balises, aéronefs suivis, types d'incident, alertes sismiques, seuils de
// crue, météo) est gardé en mémoire par son service, qui en reste la seule
// autorité, et ENREGISTRÉ ici d'un bloc après chaque changement, sous un nom
// par module (`domain`, `sitreps`, `missions`…).
//
// OÙ C'EST ENREGISTRÉ.
//   - DB_DRIVER=postgres : dans la table `state_snapshots`, une ligne par nom.
//     Tout est relu de la base AVANT que Nest ne construise les services
//     (`useDatabaseForState`, appelé par `main.ts`) : les services lisent leur
//     état dans leur constructeur, sans attendre. Au premier démarrage, les
//     noms absents de la base sont repris des fichiers JSON du dossier, qui
//     restent en place.
//   - DB_DRIVER=memory : un fichier JSON par nom dans le dossier (voir plus bas).
//
// LES FICHIERS JSON. `STATE_SNAPSHOT` décide s'ils sont écrits :
//   - `on`  : oui, quels que soient NODE_ENV et DB_DRIVER. Avec la base, ils
//             sont une COPIE DE SECOURS, écrite à côté d'elle et jamais relue
//             tant que la base a la ligne : c'est ce qui permet de revenir à
//             DB_DRIVER=memory sans rien perdre. C'est le réglage du
//             déploiement (deploy/), où le dossier est un volume Docker.
//   - `off` : non (tests ; ou station dont la base suffit).
//   - absent : le réglage historique, actif en mémoire hors production et
//             hors tests. `DEV_PERSIST` reste lu, pour compatibilité.
// Sans base et sans fichiers, tout ce qui suit est PERDU au redémarrage : le
// démarrage le dit en toutes lettres (voir DatabaseModule).
//
// - Dossier (défaut) : <cwd>/.dev-data (git-ignoré) — réglable via DEV_DATA_DIR
//   (le déploiement monte un volume sur /data).
// - Réinitialiser : vider la table et supprimer le dossier.
//
// ÉCRITURE SÛRE. Une écriture interrompue (coupure, arrêt du conteneur) ne
// doit jamais laisser un état tronqué. En base, chaque nom est écrit d'une
// requête, une écriture à la fois et dans l'ordre ; un échec est journalisé et
// réessayé. En fichier, chaque écriture passe par un fichier temporaire
// renommé d'un coup (atomique sur un même volume), et la version précédente
// est gardée en `<nom>.json.bak`. À la relecture, un fichier illisible n'est
// JAMAIS remplacé en silence par le jeu de démonstration : on reprend la
// copie `.bak`, et le fichier abîmé est mis de côté
// (`<nom>.corrupt-<horodatage>.json`) pour qu'aucune donnée ne soit écrasée.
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
 * Fichiers JSON écrits : explicitement demandé, sinon le réglage historique —
 * mode mémoire, hors production ET hors tests (isolation des specs).
 */
export const DEV_PERSIST = (() => {
  const explicit = explicitSetting();
  if (explicit) return explicit === "on";
  return (process.env.DB_DRIVER ?? "memory") === "memory" && NODE_ENV !== "production" && NODE_ENV !== "test";
})();

/** Où les fichiers sont écrits — pour le dire au démarrage. */
export const STATE_SNAPSHOT_DIR = DATA_DIR;

// --- La base, quand elle est branchée ------------------------------------------

/** Client de la base, posé par `useDatabaseForState` ; `null` : fichiers seulement. */
let database: Db | null = null;
/** Texte JSON de chaque nom tel que la base le contient (ou le contiendra à la prochaine écriture). */
const texts = new Map<string, string>();
const writers = new Map<string, SerialWriter<string>>();
/** Noms dont la dernière écriture en base a échoué : réessayés, et à l'arrêt. */
const failed = new Set<string>();
const RETRY_MS = 10_000;
let report: { restored: string[]; imported: string[] } | null = null;

/**
 * Branche la base : relit tout `state_snapshots`, et reprend des fichiers JSON
 * du dossier les noms que la base n'a pas encore (premier démarrage). Appelé
 * une fois, AVANT que Nest ne construise les services (`main.ts`).
 */
export async function useDatabaseForState(db: Db): Promise<{ restored: string[]; imported: string[] }> {
  const rows = await db.select({ name: stateSnapshots.name, data: stateSnapshots.data }).from(stateSnapshots);
  texts.clear();
  for (const r of rows) texts.set(r.name, JSON.stringify(r.data));

  // Les fichiers ne sont repris que s'ils sont actifs (STATE_SNAPSHOT=on) :
  // ce sont alors eux qui tenaient l'état jusqu'ici.
  const toImport: { name: string; text: string }[] = [];
  if (DEV_PERSIST && existsSync(DATA_DIR)) {
    for (const file of readdirSync(DATA_DIR).sort()) {
      const name = /^([a-z0-9][a-z0-9-]*)\.json$/.exec(file)?.[1];
      if (!name || texts.has(name)) continue;
      const data = readSnapshot<unknown>(DATA_DIR, name, undefined);
      if (data !== undefined) toImport.push({ name, text: JSON.stringify(data) });
    }
  }
  if (toImport.length > 0) {
    // D'un bloc : un démarrage interrompu ne laisse pas une reprise à moitié faite.
    await db.transaction(async (tx) => {
      for (const r of toImport) {
        await tx
          .insert(stateSnapshots)
          .values({ name: r.name, data: sql`${r.text}::jsonb` })
          .onConflictDoNothing();
      }
    });
    for (const r of toImport) texts.set(r.name, r.text);
  }

  database = db;
  report = { restored: rows.map((r) => r.name).sort(), imported: toImport.map((r) => r.name) };
  return report;
}

/** L'état des modules est-il en base (DB_DRIVER=postgres, branchée au démarrage) ? */
export function stateInDatabase(): boolean {
  return database !== null;
}

/** Où l'état des modules est enregistré — une phrase, dite au démarrage. */
export function describeStatePersistence(): string {
  const files = DEV_PERSIST ? `copie de secours en fichiers JSON dans ${DATA_DIR}` : "sans copie en fichiers JSON";
  if (database && report) {
    const repris = report.imported.length > 0 ? `, repris des fichiers JSON : ${report.imported.join(", ")}` : "";
    return `état des modules en base (relus : ${report.restored.length}${repris}) ; ${files}`;
  }
  return DEV_PERSIST
    ? `état des modules en fichiers JSON dans ${DATA_DIR}`
    : "AUCUN enregistrement de l'état des modules : domaine, missions, messagerie… seront PERDUS au redémarrage (DB_DRIVER=postgres ou STATE_SNAPSHOT=on pour les garder)";
}

async function upsert(db: Db, name: string, text: string): Promise<void> {
  await db
    .insert(stateSnapshots)
    .values({ name, data: sql`${text}::jsonb`, updatedAt: new Date() })
    .onConflictDoUpdate({ target: stateSnapshots.name, set: { data: sql`excluded.data`, updatedAt: sql`excluded.updated_at` } });
}

/** Un écrivain par nom : une écriture à la fois, la plus récente l'emporte. */
function writerFor(name: string): SerialWriter<string> {
  const existing = writers.get(name);
  if (existing) return existing;
  const writer: SerialWriter<string> = new SerialWriter<string>(
    () => texts.get(name) as string,
    async (text) => {
      await upsert(database as Db, name, text);
      if (failed.delete(name)) log.log(`État « ${name} » de nouveau enregistré en base.`);
    },
    (e) => {
      // Jamais silencieux, et jamais abandonné : tant que la base refuse,
      // l'état le plus récent reste en mémoire et l'écriture est retentée.
      failed.add(name);
      log.error(`Écriture de l'état « ${name} » en base impossible : ${e.message}. Nouvel essai dans ${RETRY_MS / 1000} s.`);
      setTimeout(() => {
        if (failed.has(name)) writer.schedule();
      }, RETRY_MS).unref?.();
    },
  );
  writers.set(name, writer);
  return writer;
}

/** Relit l'état enregistré sous ce nom ; renvoie le repli s'il n'y en a pas. */
export function loadDevState<T>(name: string, fallback: T): T {
  if (database) {
    const text = texts.get(name);
    // Relu depuis le texte : une copie, comme depuis un fichier.
    return text === undefined ? fallback : (JSON.parse(text) as T);
  }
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
  if (database) {
    // Sérialisé MAINTENANT : le service peut continuer à modifier son état
    // pendant que la requête part.
    texts.set(name, JSON.stringify(data));
    writerFor(name).schedule();
  }
  if (!DEV_PERSIST) return;
  try {
    writeSnapshot(DATA_DIR, name, data);
  } catch (e) {
    // Jamais silencieux : sans base, un instantané qui ne s'écrit plus est une
    // perte de données en cours.
    log.error(`Écriture de l'instantané « ${name} » impossible dans ${DATA_DIR} : ${(e as Error).message}`);
  }
}

/** Enregistre l'état d'un module (débounce 150 ms pour coalescer les rafales d'écriture). */
export function saveDevState(name: string, data: unknown): void {
  if (!database && !DEV_PERSIST) return;
  const prev = timers.get(name);
  if (prev) clearTimeout(prev);
  pending.set(name, data);
  const t = setTimeout(() => flushOne(name), 150);
  // Ne pas maintenir le process en vie juste pour un flush en attente : l'arrêt
  // propre appelle `flushDevState` (voir DatabaseModule).
  t.unref?.();
  timers.set(name, t);
}

/**
 * Enregistre tout de suite ce qui attend — à l'arrêt de l'application. Les
 * fichiers sont écrits avant le retour ; la promesse se résout quand la base a
 * reçu les dernières écritures (ou les a refusées : c'est journalisé).
 */
export function flushDevState(): Promise<void> {
  for (const name of [...pending.keys()]) {
    const t = timers.get(name);
    if (t) clearTimeout(t);
    flushOne(name);
  }
  for (const name of failed) writerFor(name).schedule();
  return Promise.all([...writers.values()].map((w) => w.flushed())).then(() => undefined);
}
