import { asc, desc, eq, inArray, sql, type AnyColumn } from "drizzle-orm";
import type { Db } from "@/db/client";
import { domainSettings, incidentPosts, incidentVictims, incidents } from "@/db/schema";
import type { Incident, IncidentPost, IncidentVictim } from "@/modules/domain/domain.types";
import type { IncidentsSnapshot, IncidentsStore } from "@/modules/domain/incidents.store";

const SEED_VERSION_KEY = "incidentsSeedVersion";
/** Lignes par requête : loin de la limite de paramètres de PostgreSQL (65 535). */
const CHUNK = 500;

/** L'instant de saisie écrit dans une fiche ; vide pour une fiche plus ancienne que ce champ. */
const createdAt = (data: AnyColumn) => sql`coalesce(${data}->>'createdAt', '')`;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Ce que la base contient, fiche par fiche (texte JSON de la fiche, par identifiant). */
interface Known {
  seedVersion: number;
  incidents: Map<string, string>;
  victims: Map<string, string>;
  posts: Map<string, string>;
}

/** Ce qu'une écriture doit faire sur une table. */
interface Plan<T> {
  /** Rien n'est connu de la table : on la vide puis on écrit tout. */
  replaceAll: boolean;
  upsert: T[];
  remove: string[];
}

function serialize(rows: { id: string }[]): Map<string, string> {
  return new Map(rows.map((r) => [r.id, JSON.stringify(r)]));
}

function plan<T>(before: Map<string, string> | undefined, after: Map<string, string>): Plan<T> {
  // Les fiches à écrire sont relues depuis leur texte : une copie, que le
  // service peut continuer à modifier pendant l'écriture sans rien changer ici.
  const parse = (json: string) => JSON.parse(json) as T;
  if (!before) return { replaceAll: true, upsert: [...after.values()].map(parse), remove: [] };
  const upsert = [...after].filter(([id, json]) => before.get(id) !== json).map(([, json]) => parse(json));
  const remove = [...before.keys()].filter((id) => !after.has(id));
  return { replaceAll: false, upsert, remove };
}

function* chunks<T>(rows: T[]): Generator<T[]> {
  for (let i = 0; i < rows.length; i += CHUNK) yield rows.slice(i, i + CHUNK);
}

/**
 * Incidents en PostgreSQL : une ligne par incident (sous-incidents dans sa
 * fiche), une par victime nommée, une par poste posé sur la carte ; la version
 * du jeu de démonstration dans `domain_settings`.
 *
 * Une écriture n'envoie que les fiches qui ont changé depuis la dernière
 * lecture ou écriture réussie : le service écrit après CHAQUE changement du
 * domaine (un lit d'hôpital compris), et réécrire tous les incidents et toutes
 * les victimes à chaque fois ne tiendrait pas au cœur d'une crise.
 */
export class DrizzleIncidentsStore implements IncidentsStore {
  /** `null` tant que rien n'a été lu ni écrit : la première écriture remplace alors tout. */
  private known: Known | null = null;

  constructor(private readonly db: Db) {}

  async load(): Promise<IncidentsSnapshot | null> {
    const [setting] = await this.db.select().from(domainSettings).where(eq(domainSettings.key, SEED_VERSION_KEY));
    // La version est écrite à chaque enregistrement : sans elle, rien n'a
    // jamais été enregistré ici, quoi que contiennent les tables.
    if (typeof setting?.value !== "number") {
      this.known = null;
      return null;
    }
    // Une fiche modifiée change de place dans la table : sans ordre demandé, les
    // listes se mélangeraient à chaque redémarrage. Le service range les
    // incidents du plus récent au plus ancien, le reste dans l'ordre de saisie.
    const inc = await this.db.select({ data: incidents.data }).from(incidents).orderBy(desc(createdAt(incidents.data)), desc(incidents.id));
    const vic = await this.db.select({ data: incidentVictims.data }).from(incidentVictims).orderBy(asc(createdAt(incidentVictims.data)), asc(incidentVictims.id));
    const pos = await this.db.select({ data: incidentPosts.data }).from(incidentPosts).orderBy(asc(createdAt(incidentPosts.data)), asc(incidentPosts.id));
    const snapshot: IncidentsSnapshot = {
      seedVersion: setting.value,
      incidents: inc.map((r) => r.data as Incident),
      victims: vic.map((r) => r.data as IncidentVictim),
      posts: pos.map((r) => r.data as IncidentPost),
    };
    this.known = {
      seedVersion: snapshot.seedVersion,
      incidents: serialize(snapshot.incidents),
      victims: serialize(snapshot.victims),
      posts: serialize(snapshot.posts),
    };
    return snapshot;
  }

  async save(snapshot: IncidentsSnapshot): Promise<void> {
    // Tout est lu ICI, avant la première attente : le registre du service peut
    // changer pendant que l'écriture se fait.
    const next: Known = {
      seedVersion: snapshot.seedVersion,
      incidents: serialize(snapshot.incidents),
      victims: serialize(snapshot.victims),
      posts: serialize(snapshot.posts),
    };
    const known = this.known;
    const incPlan = plan<Incident>(known?.incidents, next.incidents);
    const vicPlan = plan<IncidentVictim>(known?.victims, next.victims);
    const posPlan = plan<IncidentPost>(known?.posts, next.posts);
    const seedChanged = known?.seedVersion !== next.seedVersion;
    const idle = (p: Plan<unknown>) => !p.replaceAll && p.upsert.length === 0 && p.remove.length === 0;
    if (!seedChanged && idle(incPlan) && idle(vicPlan) && idle(posPlan)) return;

    const now = new Date();
    // Une transaction : un état à moitié écrit (une victime sans son incident,
    // un incident supprimé dont les postes restent) ne doit jamais être relu.
    await this.db.transaction(async (tx) => {
      await this.writeIncidents(tx, incPlan, now);
      await this.writeVictims(tx, vicPlan, now);
      await this.writePosts(tx, posPlan, now);
      if (seedChanged) {
        await tx
          .insert(domainSettings)
          .values({ key: SEED_VERSION_KEY, value: next.seedVersion, updatedAt: now })
          .onConflictDoUpdate({ target: domainSettings.key, set: { value: next.seedVersion, updatedAt: now } });
      }
    });
    // Seulement une fois la transaction validée : après un échec, la prochaine
    // écriture repart de ce que la base contient vraiment.
    this.known = next;
  }

  private async writeIncidents(tx: Tx, p: Plan<Incident>, now: Date): Promise<void> {
    if (p.replaceAll) await tx.delete(incidents);
    for (const ids of chunks(p.remove)) await tx.delete(incidents).where(inArray(incidents.id, ids));
    for (const rows of chunks(p.upsert)) {
      await tx
        .insert(incidents)
        .values(rows.map((i) => ({ id: i.id, region: i.region, status: i.st, archived: i.archived === true, data: i, updatedAt: now })))
        .onConflictDoUpdate({
          target: incidents.id,
          set: {
            region: sql`excluded.region`,
            status: sql`excluded.status`,
            archived: sql`excluded.archived`,
            data: sql`excluded.data`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }
  }

  private async writeVictims(tx: Tx, p: Plan<IncidentVictim>, now: Date): Promise<void> {
    if (p.replaceAll) await tx.delete(incidentVictims);
    for (const ids of chunks(p.remove)) await tx.delete(incidentVictims).where(inArray(incidentVictims.id, ids));
    for (const rows of chunks(p.upsert)) {
      await tx
        .insert(incidentVictims)
        .values(rows.map((v) => ({ id: v.id, incidentId: v.incidentId, kind: v.kind, data: v, updatedAt: now })))
        .onConflictDoUpdate({
          target: incidentVictims.id,
          set: {
            incidentId: sql`excluded.incident_id`,
            kind: sql`excluded.kind`,
            data: sql`excluded.data`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }
  }

  private async writePosts(tx: Tx, p: Plan<IncidentPost>, now: Date): Promise<void> {
    if (p.replaceAll) await tx.delete(incidentPosts);
    for (const ids of chunks(p.remove)) await tx.delete(incidentPosts).where(inArray(incidentPosts.id, ids));
    for (const rows of chunks(p.upsert)) {
      await tx
        .insert(incidentPosts)
        .values(rows.map((x) => ({ id: x.id, incidentId: x.incidentId, kind: x.kind, data: x, updatedAt: now })))
        .onConflictDoUpdate({
          target: incidentPosts.id,
          set: {
            incidentId: sql`excluded.incident_id`,
            kind: sql`excluded.kind`,
            data: sql`excluded.data`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }
  }
}
