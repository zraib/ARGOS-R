import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, Optional, type OnApplicationBootstrap, type OnApplicationShutdown, type OnModuleInit } from "@nestjs/common";
import { resolveShelterTypology, type ShelterTypology, type ShelterTypologyInput } from "@/modules/domain/shelter.rules";
import { layoutTypology, readLayout, type LayoutTypology, type ShelterLayoutInput } from "@/modules/domain/shelter.layout";
import { computeStats, type DomainSnapshot } from "@/modules/domain/domain.analytics";
import { PROVINCES_MA, llToSvg, type Province } from "@/modules/domain/provinces.data";
import { CITIES_MA, type CityDef } from "@/modules/domain/cities.data";
import { EQUIPMENT, SHELTERS, type EquipItem } from "@/modules/domain/catalog.data";
import {
  FEED_SEEDS,
  HOSPITAL_FIGURES,
  LEGACY_MARKERLESS_BEFORE,
  LEGACY_SEED_INCIDENT_IDS,
  LEGACY_SEED_UNIT_IDS,
  MORGUE_SEEDS,
  MORTUARY_RECORD_SEEDS,
  MORTUARY_SEED_DRIFT,
  SEED_INCIDENTS,
  SEED_UNITS,
  WARD_SEEDS,
  hospitalSeeds,
} from "@/modules/domain/seed.data";
import { adoptSeeded, pruneSeeds, refreshSeeds, sameContent, touched, type SeedSpec } from "@/modules/domain/seed.reconcile";
import { demoDataEnabled, logDemoRemovals, noteDemoRemoval } from "@/common/demo-data";
import { demoSitreps } from "@/modules/domain/demo-sitreps";
import { checkRecordUpdate } from "@/modules/domain/dvi.rules";
import { checkCapacity, checkReceive, checkTransfer, custodyEvent, defaultMorgueType, displayName, freePlaces, identityOf, nextReference, siteStatus } from "@/modules/domain/morgue.rules";
import { loadDevState, saveDevState } from "@/common/dev-store";
import { SerialWriter } from "@/common/serial-writer";
import { INCIDENTS_STORE, type IncidentsSnapshot, type IncidentsStore } from "@/modules/domain/incidents.store";
import { RealtimeService } from "@/modules/realtime/realtime.service";

// ============================================================================
// ARGOS — données de domaine (Phase 2, in-memory)
// Source de vérité serveur pour les entités opérationnelles consommées par le
// frontend (incidents, unités, hôpitaux, fil d'événements). En production :
// PostgreSQL + PostGIS. Les formes correspondent aux types du frontend.
// ============================================================================

// Les types du domaine vivent dans domain.types.ts ; ré-exportés ici pour les
// importateurs existants (contrôleurs, autres modules).
export type { Incident, SubIncident, Unit, Sitrep, Hospital, HospitalWard, Shelter, MorgueSite, DviStatus, DviSample, MortuaryRecord, RecordChange, FeedItem, IncidentPost, PostKind, IncidentVictim, VictimKind } from "@/modules/domain/domain.types";
export { DVI_STATUSES, DVI_SAMPLES } from "@/modules/domain/domain.types";
import type { AlertLevel, AlertLevelChange, Incident, SubIncident, Unit, Sitrep, SitrepKind, MissingSitrep, Hospital, HospitalWard, Shelter, MorgueSite, DviSample, MortuaryRecord, RecordChange, FeedItem, FeedTint, IncidentPost, PostKind, IncidentVictim, VictimKind, PersonIdentity, MilitaryLosses, MorgueType, BodyOrigin, DeathInput, Triaged } from "@/modules/domain/domain.types";
import { checkPost, POST_LABELS, type PostLookup } from "@/modules/domain/post.rules";
import { LEGACY_ROLE_MAP } from "@/shared/permissions";
import type { ResponsibilityKind } from "@/shared/responsibilities";
import { stamp } from "@/shared/stamp";
import { leadLabel, type EntityLead, type LeadKind } from "@/shared/leads";
import { orderNeeds, splitShelterNeeds, type ShelterNeed } from "@/shared/shelter-needs";
import { sideOfCorps, sideOfHospitalKind, type MeansKind, type Side } from "@/shared/sides";

/** Les capacités du domaine qui ont un responsable désigné (l'hôpital de campagne a son module). */
/** L'état d'un compte rendu, tel que le fil d'activité l'écrit. */
const SITREP_STATE_LABEL: Record<Sitrep["state"], string> = { nominal: "nominal", strained: "tendu", overwhelmed: "débordé" };

export type DomainLeadKind = Exclude<LeadKind, "field_hospital">;

/** Une capacité et son responsable désigné. */
export interface LeadRow {
  kind: LeadKind;
  entityId: string;
  lead: EntityLead;
}

/** Comment la charge se nomme dans le fil d'événements. */
const LEAD_TITLE: Record<DomainLeadKind, string> = {
  unit: "Commandant",
  hospital: "Directeur",
  shelter: "Responsable",
  morgue: "Responsable",
};


/**
 * Version des données semées par le code (référentiel hospitalier, jeu de
 * démonstration). À INCRÉMENTER quand ces données changent : sur une montée
 * de version, les lignes semées que personne n'a modifiées reprennent les
 * graines du code ; ce qu'un opérateur a créé ou modifié est conservé (voir
 * `seed.reconcile.ts`).
 * v22 — trois unités FAR en réserve dans la région Sud (U16, U17, U18) et les
 *       dépôts de vivres, d'eau et de couvertures d'Al Haouz (ADR 0094).
 * v20 — une unité ne sert qu'un incident : U2, U8, U9, U11 et U12 en servaient deux (ADR 0071).
 * v19 — le stade de Tahannaout (AB-04) est un abri hybride : gymnase et tentes (ADR 0054).
 * v18 — pertes militaires du séisme, autorité qui a signé les identités (ADR 0050).
 * v16 — le dispositif militaire du séisme et des crues, une demande en attente
 *       à Chefchaouen (`command`, ADR 0042).
 * v15 — une unité des Forces auxiliaires (U15) ; le camp de toile AB-06 est
 *       tenu par les militaires (`side`).
 * v14 — abris de démonstration d'Al Haouz rattachés au séisme INC-2616 (ADR 0036).
 * v13 — besoins des abris de démonstration choisis dans la liste (`needItems`).
 * v12 — typologie et province des abris de démonstration (tentes / dur).
 * v11 — corps des unités (`corps`) et deux unités de la DGSN (U13, U14).
 * v10 — capacités des unités (`capabilities`).
 * v9 — U3 et U10, nommées sur des incidents actifs, sont déployées.
 * v8 — fil d'événements et sous-incidents datés (`at`, `createdAt`).
 * v7 — incidents datés (`createdAt`/`closedAt`), hôpitaux `reportedAt`,
 *      marqueur `seeded` sur toutes les collections, registre DVI et file des
 *      besoins rattachés aux incidents que le jeu sème (INC-2616/2617).
 * v4 — services de soins par établissement (wards).
 * v3 — ajout du réseau hospitalier public civil (106 établissements) et du
 *      champ `kind` différenciant les symboles cartographiques.
 */
export const DOMAIN_SEED_VERSION = 22;

/** Lignes du fil des événements rendues à un poste. */
const FEED_MAX = 30;

/** Les unités que la fiche d'un incident nomme, sous-incidents compris, chacune une fois. */
export function unitsNamedOn(inc: Pick<Incident, "responders" | "subIncidents">): string[] {
  return [...new Set([...(inc.responders?.units ?? []), ...(inc.subIncidents ?? []).flatMap((s) => s.responders?.units ?? [])])];
}

/**
 * Version qui a posé le marqueur `seeded` sur toutes les collections. Dans un
 * état plus ancien, une ligne identique à une graine EST cette graine (voir
 * `adoptSeeded`) ; depuis, seul le marqueur fait foi : une ligne sans
 * marqueur est celle d'un opérateur, même si elle ressemble au jeu.
 */
const SEEDED_MARKER_SINCE = 7;

/**
 * Écarte les doublons d'identifiant, en gardant la PREMIÈRE occurrence.
 *
 * Appliqué à CHAQUE lecture du disque, et non seulement lors d'une montée de
 * version du seed. Un instantané peut porter des doublons — écrit par une
 * version antérieure, ou par une reconstruction interrompue — et la reprise
 * suivante le restituerait tel quel, puisqu'aucune reconstruction ne serait
 * déclenchée. Deux lignes de même identifiant ne sont jamais valides : une
 * boucle adressée à l'une atteindrait l'autre.
 */
function dedupeById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

/**
 * Régions non canoniques déjà écrites sur disque → valeur du référentiel.
 *
 * Corriger le seed ne répare que les installations neuves : un instantané écrit
 * avant le lot V-1 porte encore « Oriental ». Or la région est devenue une CLÉ
 * DE VISIBILITÉ — un wali affecté à « L'Oriental » ne verrait pas un incident
 * libellé « Oriental », et la liste des filtres afficherait deux entrées pour
 * une même région. La reprise se fait donc à la lecture, comme `LEGACY_ROLE_MAP`
 * le fait pour les rôles renommés.
 */
const LEGACY_REGION_MAP: Record<string, string> = {
  Oriental: "L'Oriental",
};

/** Clé de comparaison d'un nom de ville : minuscules, sans accents ni séparateurs. */
function cityKey(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

/** La région de la ville du référentiel qui porte ce nom, si elle y est. */
function cityRegion(ville: string | undefined): string | undefined {
  if (!ville) return undefined;
  const k = cityKey(ville);
  return CITIES_MA.find((c) => cityKey(c.v) === k)?.region;
}

/**
 * La position d'un lieu du référentiel : la commune de ce nom (dans sa
 * province d'abord ; un homonyme porte sa province entre parenthèses), sinon
 * le chef-lieu de la province.
 */
function referenceLL(ville: string | undefined, province: string | undefined): [number, number] | undefined {
  const k = ville ? cityKey(ville) : "";
  if (k) {
    const memes = CITIES_MA.filter((c) => cityKey(c.v.replace(/\s*\([^)]*\)$/, "")) === k);
    const c = memes.find((x) => x.province === province) ?? memes[0];
    if (c) return c.ll;
  }
  return province ? PROVINCES_MA.find((p) => p.v === province)?.ll : undefined;
}

/** Le type, le bâtiment, les tentes et la capacité d'un abri : écrits ensemble, pour ne jamais se contredire. */
function writeTypology(sh: Shelter, t: ShelterTypology | (Omit<LayoutTypology, "building"> & { building?: Shelter["building"] })): void {
  sh.kind = t.kind;
  sh.capacity = t.capacity;
  if (t.kind !== "tentes" && t.building) sh.building = t.building;
  else delete sh.building;
  if (t.kind !== "dur" && t.tents) sh.tents = t.tents;
  else delete sh.tents;
  if (t.kind !== "dur" && t.perTent) sh.perTent = t.perTent;
  else delete sh.perTent;
  if (t.kind === "hybride") sh.hardCapacity = t.hardCapacity;
  else delete sh.hardCapacity;
}

/** Un abri tel qu'il se sert : sa position, sinon celle de sa commune (une copie, jamais écrite). */
function shelterWithPlace(s: Shelter): Shelter {
  if (s.ll) return s;
  const ll = referenceLL(s.ville, s.province);
  return ll ? { ...s, ll } : s;
}

/** La ville du référentiel la plus proche d'un point. */
function nearestCity(ll: [number, number] | undefined): (typeof CITIES_MA)[number] | undefined {
  if (!ll) return undefined;
  let best: (typeof CITIES_MA)[number] | undefined;
  let bestD = Infinity;
  for (const c of CITIES_MA) {
    const d = (c.ll[0] - ll[0]) ** 2 + (c.ll[1] - ll[1]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

const pointRegion = (ll: [number, number] | undefined): string | undefined => nearestCity(ll)?.region;

function canonicalizeRegion(inc: Incident): Incident {
  const fixed = LEGACY_REGION_MAP[inc.region];
  return fixed ? { ...inc, region: fixed } : inc;
}

/** Ce que le code sème, collection par collection, selon `SEED_DEMO_DATA`. */
function seedSpecs(demo: boolean) {
  const marked = <T extends object>(rows: readonly T[]): T[] => (demo ? rows.map((r) => ({ ...structuredClone(r), seeded: true })) : []);
  return {
    incidents: { key: (i: Incident) => i.id, seeds: demo ? SEED_INCIDENTS : [] } as SeedSpec<Incident>,
    units: { key: (u: Unit) => u.id, seeds: demo ? SEED_UNITS : [] } as SeedSpec<Unit>,
    // Le référentiel est semé dans tous les cas ; seule l'occupation dépend de
    // la démonstration. Une ligne sans marqueur est reconnue sur les chiffres
    // de démonstration, ceux que les instantanés antérieurs ont écrits.
    hospitals: { key: (h: Hospital) => h.id, seeds: hospitalSeeds(demo), known: hospitalSeeds(true), ignore: ["reportedAt"] } as SeedSpec<Hospital>,
    wards: { key: (w: HospitalWard) => w.id, seeds: marked(WARD_SEEDS), known: WARD_SEEDS } as SeedSpec<HospitalWard>,
    shelters: { key: (s: Shelter) => s.id, seeds: marked(SHELTERS as Shelter[]), known: SHELTERS as Shelter[] } as SeedSpec<Shelter>,
    morgues: { key: (m: MorgueSite) => m.id, seeds: marked(MORGUE_SEEDS), known: MORGUE_SEEDS, ignore: ["deployment"] } as SeedSpec<MorgueSite>,
    mortuaryRecords: { key: (r: MortuaryRecord) => r.id, seeds: marked(MORTUARY_RECORD_SEEDS), known: MORTUARY_RECORD_SEEDS, ignore: MORTUARY_SEED_DRIFT } as SeedSpec<MortuaryRecord>,
    equipment: { key: (e: EquipItem) => e.id, seeds: marked(EQUIPMENT), known: EQUIPMENT } as SeedSpec<EquipItem>,
  };
}
type SeedSpecs = ReturnType<typeof seedSpecs>;
type SeedCollection = keyof SeedSpecs;

/** Clés des graines de chaque collection — écrites avec l'état pour la prochaine montée de version. */
function seedKeysOf(specs: SeedSpecs): Partial<Record<SeedCollection, string[]>> {
  const out: Partial<Record<SeedCollection, string[]>> = {};
  for (const name of Object.keys(specs) as SeedCollection[]) {
    const spec = specs[name] as unknown as SeedSpec<{ seeded?: boolean }>;
    out[name] = spec.seeds.map(spec.key);
  }
  return out;
}

/** Comment relire une collection semée : montée de version ou non, démonstration ou non, instantané ancien ou non. */
interface RestoreMode {
  bump: boolean;
  demo: boolean;
  /** État antérieur à `SEEDED_MARKER_SINCE` : les graines se reconnaissent à leur contenu. */
  adopt: boolean;
  /** Instantané antérieur au marqueur `seeded` (voir `LEGACY_MARKERLESS_BEFORE`). */
  legacy: boolean;
  /** Clés des graines que la station avait reçues (voir `refreshSeeds`). */
  priorKeys?: readonly string[];
}

/**
 * Une collection semée relue : dans un état antérieur au marqueur, ses lignes
 * encore intactes reconnues à leur contenu ; puis, sur une montée de version, rafraîchies et complétées des graines nouvelles. Avec
 * la démonstration, ce que le code ne sème plus part tout de suite ; sans
 * elle, le retrait est fait par l'appelant, qui sait ce qui est encore en
 * service.
 */
function restoreSeeded<T extends { seeded?: boolean }>(stored: T[], spec: SeedSpec<T>, mode: RestoreMode): T[] {
  if (mode.adopt) adoptSeeded(stored, spec);
  if (!mode.bump) return stored;
  const rows = refreshSeeds(stored, spec, { addNew: true, priorKeys: mode.priorKeys });
  return mode.demo ? pruneSeeds(rows, spec).rows : rows;
}

/**
 * Les incidents relus (instantané ou base), réconciliés avec le jeu de
 * démonstration du code.
 *
 * Reprise INTÉGRALE tant que le seed n'a pas changé. Sur une montée de
 * version, les incidents de démonstration que personne n'a touchés reprennent
 * leur graine, et ce qu'un utilisateur a créé ou modifié est CONSERVÉ — même
 * s'il porte un identifiant du jeu : un incident déclaré sur une station sans
 * démonstration peut s'appeler INC-2612.
 */
function reconcileIncidents(stored: Incident[], spec: SeedSpec<Incident>, mode: RestoreMode): Incident[] {
  const restored = stored.map(canonicalizeRegion);
  // Instantané antérieur au marqueur : les identifiants de l'ancien jeu SONT la démonstration.
  if (mode.legacy) for (const i of restored) if (!i.seeded && LEGACY_SEED_INCIDENT_IDS.has(i.id)) i.seeded = true;
  return dedupeById(restoreSeeded(restored, spec, mode));
}

/**
 * La ligne du jeu de démonstration que cette ligne du fil répète, s'il y en a
 * une. Le fil n'a pas d'identifiant ; l'instant et l'incident, posés au semis,
 * ne comptent pas.
 */
function seedOfFeed(f: FeedItem): FeedItem | undefined {
  return FEED_SEEDS.find((s) => sameContent(f, s, ["at", "incidentId"]));
}

/** Montée de version : les lignes de démonstration du fil reprennent celles du code, datées comme l'incident qu'elles racontent. */
function redateFeed(stored: FeedItem[], demo: boolean): FeedItem[] {
  return demo ? stored.map((f) => structuredClone(seedOfFeed(f) ?? f)) : stored;
}

/** Pluriel français d'un décompte : « 1 incident », « 3 incidents ». */
function compte(n: number, singulier: string, pluriel: string): string {
  return `${n} ${n > 1 ? pluriel : singulier}`;
}

/** Nature d'une entité de démonstration qu'un autre module peut encore utiliser. */
export type DemoEntityKind = "incident" | "unit" | "shelter" | "morgue";

/** Ce que le domaine lit d'un hôpital de campagne, tenu par son module. */
export interface FieldFacts {
  id: string;
  nom: string;
  /** Établissement de rattachement ; vide pour un hôpital de campagne autonome. */
  hid: string;
  kind: string;
  ll: [number, number];
  cap: number;
  occ: number;
  /** Faux une fois replié. */
  open: boolean;
  /** L'opération qu'il sert (ADR 0049). */
  incidentId?: string;
}

/** Nature d'une entité qu'on peut retirer du réseau (ADR 0032). */
export type RemovableKind = "unit" | "hospital" | "shelter" | "morgue";

/**
 * Ce qui empêche de retirer une entité, dit par un module qui en dépend
 * (« 3 personnes et 2 véhicules inscrits », « compte s.bennani responsable ») ;
 * `undefined` : rien de son côté.
 */
export type RemovalGuard = (kind: RemovableKind, id: string) => string | undefined | Promise<string | undefined>;

/** Issue d'un retrait : l'entité retirée, ou ce qui l'en empêche, ou son absence. */
export interface RemovalOutcome {
  missing?: true;
  blockers?: string[];
  removed?: { id: string; nom: string };
}

/**
 * Un changement fait à un parc d'équipement par sa gestion (ajout, correction
 * du stock, retrait d'un article), avec le compte qui l'a fait. Le journal des
 * mouvements de stock s'y inscrit (`observeEquipment`) : le domaine ignore
 * qu'il existe.
 */
export type EquipmentChange =
  | { kind: "created"; item: EquipItem; by: string }
  | { kind: "stock"; item: EquipItem; before: number; by: string }
  | { kind: "removed"; item: EquipItem; by: string };

/** Données de référence (`GET /reference`) : provinces et villes. */
export interface Reference {
  provinces: Province[];
  cities: CityDef[];
}

@Injectable()
export class DomainService implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown {
  /** Le jeu de démonstration est-il semé (`SEED_DEMO_DATA`, lu au démarrage) ? */
  private readonly demo = demoDataEnabled();
  /** Ce que le code sème à cette version, pour cette station. */
  private readonly specs = seedSpecs(this.demo);

  private incidents: Incident[] = structuredClone([...this.specs.incidents.seeds]);

  private readonly units: Unit[] = structuredClone([...this.specs.units.seeds]);

  // Référentiel hospitalier national : réseau militaire (7) + réseau public
  // civil (106). Voir hospitals.data.ts. x/y positionnent le marqueur sur la
  // silhouette du tableau de bord. Sans démonstration, l'occupation part à
  // zéro et `reportedAt` reste absent tant que l'établissement n'a rien déclaré.
  private readonly hospitals: Hospital[] = structuredClone([...this.specs.hospitals.seeds]);


  // Services de soins — pilotés par le responsable de chaque établissement
  // depuis « Ma responsabilité › Gestion ».
  private readonly wards: HospitalWard[] = structuredClone([...this.specs.wards.seeds]);

  // Abris d'hébergement — pilotés par leur responsable.
  private readonly shelters: Shelter[] = structuredClone([...this.specs.shelters.seeds]);

  private readonly morgues: MorgueSite[] = structuredClone([...this.specs.morgues.seeds]);

  /** Postes posés sur la carte des opérations (lot #12). */
  private posts: IncidentPost[] = [];
  /** Le bilan nommé des incidents : décédés (identification préliminaire), blessés, disparus. */
  private readonly victims: IncidentVictim[] = [];
  /** Morts et blessés comptés au tri, par incident : le module du triage les pose ici. */
  private triaged: ReadonlyMap<string, Triaged> = new Map();

  private readonly mortuaryRecords: MortuaryRecord[] = structuredClone([...this.specs.mortuaryRecords.seeds]);

  // Parc d'équipement — piloté par le responsable de CHAQUE unité détentrice
  // (cantonnement sur `unitId`).
  private readonly equipment: EquipItem[] = structuredClone([...this.specs.equipment.seeds]);

  private readonly feed: FeedItem[] = this.demo ? structuredClone(FEED_SEEDS) : [];

  private readonly log = new Logger("Incidents");
  /** Écritures des incidents en base, chaînées et regroupées (absentes sans base). */
  private readonly incidentsWriter?: SerialWriter<IncidentsSnapshot>;
  /**
   * Les incidents ont été relus de la base : avant, aucune écriture ne part —
   * elle remplacerait ce que la base contient par ce que dit le fichier.
   */
  private incidentsLoaded = false;
  /** L'instantané `domain.json` portait des incidents (pour le dire au passage en base). */
  private readonly incidentsInFile: boolean;
  /** Clés des graines que la station avait reçues, relues de l'instantané (voir `refreshSeeds`). */
  private readonly priorSeedKeys?: Partial<Record<SeedCollection, string[]>>;

  /**
   * Flux temps réel (module global) : chaque changement du domaine est annoncé
   * aux postes connectés, qui relisent ce qu'ils ont le droit de voir. Injecté
   * en propriété et optionnel : les tests construisent le service sans lui.
   */
  @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService;
  private changeTimer: NodeJS.Timeout | null = null;

  /**
   * Annonce « le domaine a changé » (incidents, victimes, unités, hôpitaux,
   * abris, morgues, fil…), une fois par rafale : 300 ms après le premier
   * changement. L'événement ne porte AUCUNE donnée — chaque poste relit avec
   * ses propres droits, rien ne fuit hors de sa portée.
   */
  private announceChange(): void {
    if (!this.realtime || this.changeTimer) return;
    this.changeTimer = setTimeout(() => {
      this.changeTimer = null;
      this.realtime?.emit({ kind: "domain" });
    }, 300);
    this.changeTimer.unref?.();
  }

  /**
   * `incidentsStore` : les incidents en PostgreSQL (DB_DRIVER=postgres), relus
   * dans `onModuleInit`. Absent, ils vivent dans l'instantané `domain.json`.
   */
  constructor(@Optional() @Inject(INCIDENTS_STORE) private readonly incidentsStore?: IncidentsStore) {
    if (incidentsStore) {
      this.incidentsWriter = new SerialWriter<IncidentsSnapshot>(
        () => this.incidentsSnapshot(),
        (snapshot) => incidentsStore.save(snapshot),
        (e) => this.log.error(`Incidents NON enregistrés en base : ${e.message}`),
      );
    }
    // Persistance dev : restaure les collections mutables depuis l'instantané
    // disque pour que les données NE SOIENT PAS effacées à chaque redémarrage.
    // Les référentiels statiques (provinces, villes, routes, file, mouvements)
    // ne sont pas persistés. Voir common/dev-store. (Réinitialiser : rm -rf .dev-data)
    const snap = loadDevState<{
      seedVersion?: number;
      seedKeys?: Partial<Record<SeedCollection, string[]>>;
      /** Écrit avec la démonstration ? Absent : avant le réglage, elle l'était toujours. */
      demo?: boolean;
      incidents?: Incident[];
      units?: Unit[];
      hospitals?: Hospital[];
      wards?: HospitalWard[];
      shelters?: Shelter[];
      morgues?: MorgueSite[];
      mortuaryRecords?: MortuaryRecord[];
      victims?: IncidentVictim[];
      equipment?: EquipItem[];
      feed?: FeedItem[];
      posts?: IncidentPost[];
      /** Identifiants d'entités retirées du réseau : jamais réattribués (ADR 0032). */
      retired?: string[];
    }>("domain", {});
    for (const id of snap.retired ?? []) if (typeof id === "string") this.retired.add(id);
    const sameSeed = snap.seedVersion === DOMAIN_SEED_VERSION;
    this.priorSeedKeys = snap.seedKeys;
    const mode = (name: SeedCollection): RestoreMode => ({
      bump: !sameSeed,
      demo: this.demo,
      adopt: (snap.seedVersion ?? 0) < SEEDED_MARKER_SINCE,
      legacy: (snap.seedVersion ?? 0) < LEGACY_MARKERLESS_BEFORE,
      priorKeys: snap.seedKeys?.[name],
    });

    // Incidents : reprise intégrale, ou rafraîchissement du jeu de
    // démonstration sur une montée de version (voir `reconcileIncidents`).
    // Avec la base, ce qui est relu ici n'est que le point de départ :
    // `onModuleInit` remplace par ce que la base contient, ou y copie ceci au
    // premier démarrage.
    this.incidentsInFile = Array.isArray(snap.incidents);
    this.restoreIncidents(snap, mode("incidents"));
    // Unités : même règle que les incidents.
    if (snap.units) {
      const m = mode("units");
      if (m.legacy) for (const u of snap.units) if (!u.seeded && LEGACY_SEED_UNIT_IDS.has(u.id)) u.seeded = true;
      this.units.splice(0, this.units.length, ...dedupeById(restoreSeeded(snap.units, this.specs.units, m)));
      // Une unité de départ modifiée par un opérateur garde sa ligne : elle reçoit
      // ici les capacités que le code lui connaissait, tant qu'elle n'en déclare pas.
      // Même chose pour le corps d'appartenance, déclaré après coup (OPSnet par corps).
      for (const u of this.units) {
        const seed = SEED_UNITS.find((g) => g.id === u.id && g.nom === u.nom);
        u.capabilities ??= seed?.capabilities;
        if (!u.corps && seed?.corps) u.corps = seed.corps;
      }
    }
    // Référentiel hospitalier et collections semées : les lignes intactes
    // suivent le code sur une montée de version, celles d'un opérateur restent.
    // Passage à `off` d'un état écrit avec la démonstration : les établissements
    // qui portent encore son occupation, notés AVANT qu'une montée de version
    // ne les rafraîchisse. Un état écrit sans démonstration n'a que des
    // chiffres déclarés : on n'y touche pas.
    const demoFigures = !this.demo && (snap.demo ?? true) ? this.withDemoFigures(snap.hospitals ?? []) : new Set<string>();
    if (snap.hospitals) this.hospitals.splice(0, this.hospitals.length, ...restoreSeeded(snap.hospitals, this.specs.hospitals, mode("hospitals")));
    if (snap.wards) this.wards.splice(0, this.wards.length, ...restoreSeeded(snap.wards, this.specs.wards, mode("wards")));
    if (snap.shelters) this.shelters.splice(0, this.shelters.length, ...restoreSeeded(snap.shelters, this.specs.shelters, mode("shelters")));
    // Un abri de départ modifié par un opérateur garde sa ligne : il reçoit la
    // typologie et la province que le code lui connaît, tant qu'il n'en déclare
    // pas et que sa capacité est encore celle de la graine (un camp de tentes
    // tient tentes × personnes par tente).
    for (const s of this.shelters) {
      if (s.kind) continue;
      const seed = SHELTERS.find((g) => g.id === s.id && g.nom === s.nom);
      if (!seed?.kind || seed.capacity !== s.capacity) continue;
      s.kind = seed.kind;
      if (seed.kind !== "tentes") s.building = seed.building;
      if (seed.kind !== "dur") {
        s.tents = seed.tents;
        s.perTent = seed.perTent;
      }
      if (seed.kind === "hybride") s.hardCapacity = seed.hardCapacity;
      s.region ??= seed.region;
      s.province ??= seed.province;
    }
    // Besoins en liste (ADR 0035) : un abri enregistré avant reçoit les besoins
    // que son texte nomme ; le reste du texte demeure en remarque.
    for (const s of this.shelters) if (!Array.isArray(s.needItems)) Object.assign(s, splitShelterNeeds(s.needs));
    if (snap.morgues) {
      // Les instantanés antérieurs au service morgue ignorent la nature, le
      // code, la position, l'échelon et le rattachement des sites : on les
      // complète depuis les graines. Seulement eux — un site sans nature n'a
      // pas été créé par le service, qui la pose toujours. Les sites de départ
      // ne sont plus rajoutés à chaque démarrage : retiré, un site le reste.
      for (const m of snap.morgues) {
        const graine = m.kind === undefined ? MORGUE_SEEDS.find((g) => g.id === m.id) : undefined;
        if (graine) {
          m.kind ??= graine.kind;
          m.code ??= graine.code;
          m.ll ??= graine.ll;
          m.level ??= graine.level;
          m.region ??= graine.region;
          m.province ??= graine.province;
          m.hospitalId ??= graine.hospitalId;
          m.type ??= graine.type;
        }
        m.type ??= defaultMorgueType(m);
      }
      this.morgues.splice(0, this.morgues.length, ...restoreSeeded(snap.morgues, this.specs.morgues, mode("morgues")));
    }
    if (snap.mortuaryRecords) this.mortuaryRecords.splice(0, this.mortuaryRecords.length, ...restoreSeeded(snap.mortuaryRecords, this.specs.mortuaryRecords, mode("mortuaryRecords")));
    if (snap.equipment) this.equipment.splice(0, this.equipment.length, ...restoreSeeded(snap.equipment, this.specs.equipment, mode("equipment")));
    if (snap.feed) this.feed.splice(0, this.feed.length, ...(sameSeed ? snap.feed : redateFeed(snap.feed, this.demo)));

    const pruned = this.demo ? false : this.pruneDemoAtLoad(demoFigures);
    if (!sameSeed || pruned) this.persist();
  }

  /**
   * Les établissements dont l'occupation est encore, chiffre pour chiffre,
   * celle de la démonstration — semés, ou touchés sans que leurs chiffres
   * aient changé (renommés, lits armés corrigés…). Leur `reportedAt` est alors
   * celui du jeu, pas une déclaration.
   */
  private withDemoFigures(rows: readonly Hospital[]): Set<string> {
    const demo = new Map((this.specs.hospitals.known ?? []).map((h) => [h.id, h]));
    const out = new Set<string>();
    for (const h of rows) {
      const graine = demo.get(h.id);
      if (graine && HOSPITAL_FIGURES.some((f) => h[f] !== 0) && HOSPITAL_FIGURES.every((f) => h[f] === graine[f])) out.add(h.id);
    }
    return out;
  }

  /**
   * Sans démonstration : retire ce qui est ENCORE le jeu semé, dans les
   * collections dont rien hors du domaine ne dépend, et remet à zéro
   * l'occupation de démonstration des hôpitaux qui n'ont rien déclaré
   * (`demoFigures`, voir `withDemoFigures`). Les incidents, unités, abris et
   * sites mortuaires attendent `onApplicationBootstrap`, qui sait s'ils
   * servent encore ailleurs. Rend `true` si quelque chose a changé.
   */
  private pruneDemoAtLoad(demoFigures: ReadonlySet<string>): boolean {
    const notes: string[] = [];

    // Hôpitaux : le référentiel reste, l'occupation de démonstration part. Une
    // ligne intacte reprend la graine (chiffres à zéro, sans `reportedAt`) ;
    // une ligne touchée dont les chiffres sont encore ceux du jeu les voit
    // remis à zéro, sans date de déclaration. Le reste est à l'opérateur.
    let changed = false;
    const hospitals = this.hospitals.map((h) => {
      const zero = this.specs.hospitals.seeds.find((s) => s.id === h.id);
      if (h.seeded && zero && !sameContent(h, zero)) {
        changed = true;
        return structuredClone(zero);
      }
      if (!h.seeded && demoFigures.has(h.id) && HOSPITAL_FIGURES.some((f) => h[f] !== 0)) {
        changed = true;
        const out: Hospital = { ...h };
        for (const f of HOSPITAL_FIGURES) out[f] = 0;
        delete out.reportedAt;
        return out;
      }
      return h;
    });
    this.hospitals.splice(0, this.hospitals.length, ...hospitals);
    const reset = this.hospitals.filter((h) => demoFigures.has(h.id) && HOSPITAL_FIGURES.every((f) => h[f] === 0)).length;
    if (reset) notes.push(`occupation de démonstration remise à zéro pour ${compte(reset, "hôpital", "hôpitaux")}`);

    const wards = pruneSeeds(this.wards, this.specs.wards);
    this.wards.splice(0, this.wards.length, ...wards.rows);
    // Un dossier auquel une victime nommée renvoie est celui d'un opérateur, même semé.
    const records = pruneSeeds(this.mortuaryRecords, this.specs.mortuaryRecords, (r) => this.victims.some((v) => v.recordId === r.id));
    this.mortuaryRecords.splice(0, this.mortuaryRecords.length, ...records.rows);
    const equipment = pruneSeeds(this.equipment, this.specs.equipment);
    this.equipment.splice(0, this.equipment.length, ...equipment.rows);
    // Le fil n'a pas d'identifiant : une ligne identique à une ligne du jeu EST cette ligne.
    const feedBefore = this.feed.length;
    const feed = this.feed.filter((f) => !seedOfFeed(f));
    this.feed.splice(0, this.feed.length, ...feed);

    if (wards.removed.length) notes.push(compte(wards.removed.length, "service hospitalier", "services hospitaliers"));
    if (records.removed.length) notes.push(compte(records.removed.length, "dossier mortuaire", "dossiers mortuaires"));
    if (equipment.removed.length) notes.push(compte(equipment.removed.length, "article de matériel", "articles de matériel"));
    if (feedBefore > feed.length) notes.push(compte(feedBefore - feed.length, "ligne du fil", "lignes du fil"));
    noteDemoRemoval(notes);
    return changed || notes.length > 0;
  }

  /** Incidents, victimes nommées et postes relus (instantané ou base) sur le jeu courant. */
  private restoreIncidents(snap: { incidents?: Incident[]; victims?: IncidentVictim[]; posts?: IncidentPost[] }, mode: RestoreMode): void {
    if (snap.incidents) this.incidents = reconcileIncidents(snap.incidents, this.specs.incidents, mode);
    // Un poste posé sous un ancien rôle prend le nom de la cellule qui le remplace (ADR 0040).
    if (snap.posts) this.posts = snap.posts.map((p) => ({ ...p, kind: (LEGACY_ROLE_MAP[p.kind] as PostKind | undefined) ?? p.kind }));
    if (snap.victims) this.victims.splice(0, this.victims.length, ...snap.victims);
  }

  private incidentsSnapshot(): IncidentsSnapshot {
    return { seedVersion: DOMAIN_SEED_VERSION, incidents: this.incidents, victims: this.victims, posts: this.posts };
  }

  /**
   * Incidents en base : relus avant que l'API ne serve sa première requête.
   *
   * Base VIDE : c'est le premier démarrage après le passage à PostgreSQL. Ce
   * que l'instantané `domain.json` a rendu (incidents, victimes, postes) est
   * écrit en base — si l'écriture échoue, l'API ne démarre pas : mieux vaut
   * une station qui le dit qu'une station qui perd ses incidents en silence.
   */
  async onModuleInit(): Promise<void> {
    const store = this.incidentsStore;
    if (!store) return;
    const enBase = await store.load();
    if (enBase) {
      const sameSeed = enBase.seedVersion === DOMAIN_SEED_VERSION;
      this.restoreIncidents(enBase, {
        bump: !sameSeed,
        demo: this.demo,
        adopt: enBase.seedVersion < SEEDED_MARKER_SINCE,
        legacy: enBase.seedVersion < LEGACY_MARKERLESS_BEFORE,
        priorKeys: this.priorSeedKeys?.incidents,
      });
      this.incidentsLoaded = true;
      if (!sameSeed) this.persist();
      return;
    }
    await store.save(this.incidentsSnapshot());
    this.incidentsLoaded = true;
    const compte = `incidents : ${this.incidents.length}, victimes nommées : ${this.victims.length}, postes : ${this.posts.length}`;
    this.log.log(
      this.incidentsInFile
        ? `Incidents repris de domain.json vers PostgreSQL (${compte}).`
        : `Incidents créés en PostgreSQL (${compte}).`,
    );
  }

  /**
   * Démarrage terminé — tous les modules ont relu leur état et inscrit leurs
   * usages. Sans démonstration, les incidents, unités, abris et sites
   * mortuaires encore semés et dont plus rien ne dépend sont retirés ; puis
   * une ligne de journal dit tout ce que le démarrage a retiré.
   */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.demo) await this.pruneDemoInUse();
    logDemoRemovals();
  }

  /**
   * Usages d'une entité de démonstration hors du domaine (boucles d'un
   * incident, compte affecté à une unité…), inscrits par les modules qui
   * dépendent du domaine — même inversion que les cascades de suppression.
   */
  private readonly usages: ((kind: DemoEntityKind, id: string) => boolean | Promise<boolean>)[] = [];

  /** Inscrit un usage : rend `true` si l'entité sert encore dans ce module. */
  registerDemoUsage(fn: (kind: DemoEntityKind, id: string) => boolean | Promise<boolean>): void {
    this.usages.push(fn);
  }

  // --- retrait d'une entité du réseau (ADR 0032) ---------------------------------

  /** Identifiants d'entités retirées : un nouvel identifiant ne les reprend jamais. */
  private readonly retired = new Set<string>();

  /** Ce que les modules qui dépendent d'une entité disent de son retrait. */
  private readonly removalGuards: RemovalGuard[] = [];

  /** Inscrit une garde : elle dit ce qui, dans son module, empêche de retirer l'entité. */
  registerRemovalGuard(fn: RemovalGuard): void {
    this.removalGuards.push(fn);
  }

  /** Les incidents ouverts sur lesquels l'entité est engagée (intervenants, sous-incidents). */
  openIncidentsOf(kind: RemovableKind, id: string): string[] {
    if (kind === "shelter") return [];
    return this.incidents
      .filter((i) => i.st !== "closed" && !i.archived)
      .filter((i) => {
        const r = i.responders;
        if (kind === "unit") return (r?.units ?? []).includes(id) || (i.subIncidents ?? []).some((s) => (s.responders?.units ?? []).includes(id));
        if (kind === "hospital") return (r?.hospitals ?? []).includes(id) || (i.subIncidents ?? []).some((s) => (s.responders?.hospitals ?? []).includes(id));
        return (r?.morgues ?? []).includes(id);
      })
      .map((i) => i.id);
  }

  /** Ce que le domaine lui-même dit du retrait : ce qu'elle tient encore, où elle sert. */
  private ownBlockers(kind: RemovableKind, id: string): string[] {
    const out: string[] = [];
    const engaged = this.openIncidentsOf(kind, id);
    if (engaged.length) out.push(`engagement sur ${engaged.join(", ")}`);
    if (kind === "unit") {
      const u = this.findUnit(id);
      if (u?.dispo === "deployed") out.push("unité déployée");
      const items = this.equipment.filter((e) => e.unitId === id).length;
      if (items) out.push(`${compte(items, "article", "articles")} dans son parc d'équipement`);
    } else if (kind === "hospital") {
      const h = this.findHospital(id);
      if (h && h.occ > 0) out.push(`${compte(h.occ, "lit occupé", "lits occupés")}`);
      if (h && (h.reserved ?? 0) > 0) out.push(`${compte(h.reserved ?? 0, "lit réservé", "lits réservés")} pour une évacuation en route`);
      const sites = this.morgues.filter((m) => m.hospitalId === id).map((m) => m.nom);
      if (sites.length) out.push(`${sites.length > 1 ? "sites mortuaires rattachés" : "site mortuaire rattaché"} (${sites.join(", ")})`);
    } else if (kind === "shelter") {
      const sh = this.findShelter(id);
      if (sh && sh.occupants > 0) out.push(`${compte(sh.occupants, "personne hébergée", "personnes hébergées")}`);
    } else {
      const m = this.findMorgue(id);
      const held = this.mortuaryRecords.filter((r) => r.mid === id && r.status !== "released").length;
      if (held) out.push(`${compte(held, "corps", "corps")} au registre`);
      if (m?.deployment) out.push("morgue mobile déployée (à replier)");
    }
    return out;
  }

  /** Tout ce qui empêche de retirer l'entité ; `undefined` si elle n'existe pas. */
  async removalBlockers(kind: RemovableKind, id: string): Promise<string[] | undefined> {
    if (!this.entityName(kind, id)) return undefined;
    const out = this.ownBlockers(kind, id);
    for (const guard of this.removalGuards) {
      const reason = await guard(kind, id);
      if (reason) out.push(reason);
    }
    return out;
  }

  private entityName(kind: RemovableKind, id: string): string | undefined {
    switch (kind) {
      case "unit":
        return this.findUnit(id)?.nom;
      case "hospital":
        return this.findHospital(id)?.nom;
      case "shelter":
        return this.findShelter(id)?.nom;
      case "morgue":
        return this.findMorgue(id)?.nom;
    }
  }

  /**
   * Retire une entité du réseau — seulement vide et libre : ni engagée sur un
   * incident ouvert, ni tenant encore des personnes, des véhicules, du
   * matériel, des patients, des hébergés ou des corps, ni sous la
   * responsabilité d'un compte. Le refus dit tout ce qui reste à faire. Les
   * services d'un hôpital partent avec lui ; son identifiant n'est jamais
   * réattribué ; le fil le dit.
   */
  async removeEntity(kind: RemovableKind, id: string, actor: string): Promise<RemovalOutcome> {
    const blockers = await this.removalBlockers(kind, id);
    if (blockers === undefined) return { missing: true };
    if (blockers.length > 0) return { blockers };
    // Relu APRÈS les gardes (qui peuvent attendre) : l'entité a pu partir entre-temps.
    const nom = this.entityName(kind, id);
    if (!nom) return { missing: true };
    const drop = <T extends { id: string }>(rows: T[]) => rows.splice(0, rows.length, ...rows.filter((r) => r.id !== id));
    const label = { unit: "Unité retirée du réseau", hospital: "Établissement retiré du réseau", shelter: "Abri fermé et retiré", morgue: "Site mortuaire retiré" }[kind];
    if (kind === "unit") drop(this.units);
    if (kind === "hospital") {
      drop(this.hospitals);
      this.wards.splice(0, this.wards.length, ...this.wards.filter((w) => w.hid !== id));
    }
    if (kind === "shelter") drop(this.shelters);
    if (kind === "morgue") drop(this.morgues);
    this.retired.add(id);
    this.writeFeed(`${label} : ${nom} (par ${actor})`, "bg-slate-500", undefined, { kind, id });
    this.persist();
    return { removed: { id, nom } };
  }

  /**
   * Prochain numéro d'identifiant : un de plus que le plus grand nombre lu
   * dans les identifiants de la collection et dans ceux des entités retirées
   * de même préfixe — un identifiant retiré n'est jamais réattribué.
   */
  private nextNumber(ids: readonly string[], prefix: string): number {
    const all = [...ids, ...[...this.retired].filter((id) => id.startsWith(prefix))];
    return Math.max(0, ...all.map((id) => parseInt(id.replace(/\D/g, ""), 10) || 0)) + 1;
  }

  private async usedElsewhere(kind: DemoEntityKind, id: string): Promise<boolean> {
    for (const fn of this.usages) if (await fn(kind, id)) return true;
    return false;
  }

  /** Les lignes encore semées et sans graine courante, que `keepLocal` ou un module ne retient pas. */
  private async unused<T extends { seeded?: boolean }>(
    rows: readonly T[],
    spec: SeedSpec<T>,
    kind: DemoEntityKind,
    id: (row: T) => string,
    keepLocal: (row: T) => boolean,
  ): Promise<Set<string>> {
    const current = new Set(spec.seeds.map(spec.key));
    const out = new Set<string>();
    for (const r of rows) {
      if (!r.seeded || current.has(spec.key(r)) || keepLocal(r)) continue;
      if (!(await this.usedElsewhere(kind, id(r)))) out.add(id(r));
    }
    return out;
  }

  /**
   * Retire les incidents, unités, abris et sites mortuaires encore semés que
   * plus rien n'utilise : ni victime, poste, dossier ou compte rendu ici, ni
   * boucle ou affectation de compte dans un autre module. Les incidents
   * d'abord : une unité ne sert plus si le seul incident qui l'engageait part.
   */
  private async pruneDemoInUse(): Promise<void> {
    const notes: string[] = [];
    const incidents = await this.unused(this.incidents, this.specs.incidents, "incident", (i) => i.id, (i) =>
      this.victims.some((v) => v.incidentId === i.id) ||
      this.posts.some((p) => p.incidentId === i.id) ||
      this.mortuaryRecords.some((r) => r.incidentId === i.id) ||
      // Une morgue mobile ou un abri de démonstration intact part avec le jeu : seul celui d'un opérateur retient son incident.
      this.morgues.some((m) => !m.seeded && m.deployment?.incidentId === i.id) ||
      this.shelters.some((s) => !s.seeded && s.incidentId === i.id),
    );
    this.incidents = this.incidents.filter((i) => !incidents.has(i.id));

    const unitRefs = new Set<string>([
      ...this.incidents.flatMap(unitsNamedOn),
      ...this.equipment.map((e) => e.unitId),
      ...this.posts.flatMap((p) => (p.kind === "equipment" && p.entityId ? [p.entityId] : [])),
      ...this.sitreps.filter((r) => r.entityKind === "unit").map((r) => r.entityId),
    ]);
    const units = await this.unused(this.units, this.specs.units, "unit", (u) => u.id, (u) => unitRefs.has(u.id));
    this.units.splice(0, this.units.length, ...this.units.filter((u) => !units.has(u.id)));

    const shelterRefs = new Set<string>([
      ...this.posts.flatMap((p) => (p.kind === "shelter" && p.entityId ? [p.entityId] : [])),
      ...this.sitreps.filter((r) => r.entityKind === "shelter").map((r) => r.entityId),
    ]);
    const shelters = await this.unused(this.shelters, this.specs.shelters, "shelter", (s) => s.id, (s) => shelterRefs.has(s.id));
    this.shelters.splice(0, this.shelters.length, ...this.shelters.filter((s) => !shelters.has(s.id)));

    const morgueRefs = new Set<string>([
      ...this.mortuaryRecords.map((r) => r.mid),
      ...this.victims.flatMap((v) => (v.morgueId ? [v.morgueId] : [])),
      ...this.incidents.flatMap((i) => i.responders?.morgues ?? []),
      ...this.sitreps.filter((r) => r.entityKind === "morgue").map((r) => r.entityId),
    ]);
    const morgues = await this.unused(this.morgues, this.specs.morgues, "morgue", (m) => m.id, (m) => morgueRefs.has(m.id));
    this.morgues.splice(0, this.morgues.length, ...this.morgues.filter((m) => !morgues.has(m.id)));

    if (incidents.size) notes.push(compte(incidents.size, "incident", "incidents"));
    if (units.size) notes.push(compte(units.size, "unité", "unités"));
    if (shelters.size) notes.push(compte(shelters.size, "abri", "abris"));
    if (morgues.size) notes.push(compte(morgues.size, "site mortuaire", "sites mortuaires"));
    if (notes.length === 0) return;
    noteDemoRemoval(notes);
    this.persist();
  }

  /** Arrêt propre : la dernière écriture en base se termine avant la sortie. */
  async onApplicationShutdown(): Promise<void> {
    await this.flushed();
  }

  /** Attend la fin des écritures en base en cours (tests, arrêt). */
  flushed(): Promise<void> {
    return this.incidentsWriter?.flushed() ?? Promise.resolve();
  }

  /**
   * Enregistre l'état du domaine sous le nom `domain` (en base avec
   * DB_DRIVER=postgres, sinon en fichier ; débounce), et les incidents dans
   * leurs tables quand il y en a.
   *
   * L'état `domain` garde AUSSI les incidents : c'est ce qui permet de
   * revenir en arrière (DB_DRIVER=memory, relu de la copie JSON) sans rien
   * perdre. Au démarrage, les tables des incidents font autorité.
   */
  private persist(): void {
    if (this.incidentsLoaded) this.incidentsWriter?.schedule();
    this.announceChange();
    saveDevState("domain", this.stateToSave());
  }

  /** L'état du domaine tel qu'il s'enregistre. */
  stateToSave() {
    return {
      seedVersion: DOMAIN_SEED_VERSION,
      seedKeys: seedKeysOf(this.specs),
      demo: this.demo,
      incidents: this.incidents,
      units: this.units,
      hospitals: this.hospitals,
      wards: this.wards,
      shelters: this.shelters,
      morgues: this.morgues,
      mortuaryRecords: this.mortuaryRecords,
      victims: this.victims,
      equipment: this.equipment,
      feed: this.feed,
      posts: this.posts,
      retired: [...this.retired],
    };
  }
  // --- région d'une entité ------------------------------------------------------

  /**
   * La région où une entité se trouve : celle qu'elle déclare, sinon celle de
   * sa ville dans le référentiel, sinon celle de la ville la plus proche de
   * son point. Sert deux choses qui doivent dire la même chose : QUI est
   * prévenu d'un incident déclaré dans une région, et QUI voit cet incident.
   */
  regionOfEntity(kind: ResponsibilityKind, id: string): string | undefined {
    switch (kind) {
      case "field_hospital": {
        const f = this.fieldFacts().find((x) => x.id === id);
        return f && ((f.hid ? this.regionOfEntity("hospital", f.hid) : undefined) ?? pointRegion(f.ll));
      }
      case "hospital": {
        const h = this.hospitals.find((x) => x.id === id);
        return h && (h.region ?? cityRegion(h.ville) ?? pointRegion(h.ll));
      }
      case "unit":
      case "equipment": {
        const u = this.units.find((x) => x.id === id);
        return u && (cityRegion(u.ville) ?? pointRegion(u.ll));
      }
      case "shelter": {
        const sh = this.shelters.find((x) => x.id === id);
        return sh && (sh.region ?? cityRegion(sh.ville) ?? (sh.ll ? pointRegion(sh.ll) : undefined));
      }
      case "morgue": {
        const m = this.morgues.find((x) => x.id === id);
        return m && (m.region ?? cityRegion(m.ville) ?? (m.ll ? pointRegion(m.ll) : undefined));
      }
    }
  }

  /**
   * De quel côté est un moyen (`shared/sides.ts`) : le corps d'une unité, le
   * réseau d'un hôpital, fixe ou de campagne, ce que dit la fiche d'une morgue
   * ou d'un abri, à défaut l'établissement de rattachement de la morgue.
   * `undefined` si le moyen n'existe pas.
   */
  sideOf(kind: MeansKind | "equipment", id: string): Side | undefined {
    switch (kind) {
      case "unit":
      case "equipment": {
        const u = this.units.find((x) => x.id === id);
        return u && sideOfCorps(u.corps);
      }
      case "hospital": {
        const h = this.hospitals.find((x) => x.id === id);
        return h && sideOfHospitalKind(h.kind);
      }
      case "field_hospital": {
        const f = this.fieldFacts().find((x) => x.id === id);
        return f && sideOfHospitalKind(f.kind);
      }
      case "morgue": {
        const m = this.morgues.find((x) => x.id === id);
        return m && (m.side ?? (m.hospitalId ? this.sideOf("hospital", m.hospitalId) : undefined) ?? (m.kind === "mobile" ? "military" : "civil"));
      }
      case "shelter": {
        const s = this.shelters.find((x) => x.id === id);
        return s && (s.side ?? "civil");
      }
    }
  }

  /** Partage un moyen militaire avec les civils d'un incident ; sans effet s'il l'est déjà. */
  shareMeans(incidentId: string, kind: MeansKind, id: string, by: string): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc) return undefined;
    if (!inc.shares?.some((s) => s.kind === kind && s.id === id)) {
      inc.shares = [...(inc.shares ?? []), { kind, id, by, at: new Date().toISOString() }];
      touched(inc);
      this.persist();
    }
    return inc;
  }

  /** Retire un partage ; sans effet s'il n'existe pas. */
  unshareMeans(incidentId: string, kind: MeansKind, id: string): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc) return undefined;
    if (inc.shares?.some((s) => s.kind === kind && s.id === id)) {
      inc.shares = inc.shares.filter((s) => s.kind !== kind || s.id !== id);
      touched(inc);
      this.persist();
    }
    return inc;
  }

  /** Les hôpitaux de campagne, repliés compris : donnés par leur module, que le domaine ne connaît pas. */
  private fieldFacts: () => readonly FieldFacts[] = () => [];

  /** Inscrit la source des hôpitaux de campagne — même inversion que les gardes de retrait. */
  registerFieldSource(list: () => readonly FieldFacts[]): void {
    this.fieldFacts = list;
  }

  /** Un hôpital de campagne, replié compris, avec la ville où il se trouve. */
  findField(id: string): (FieldFacts & { ville: string }) | undefined {
    const f = this.fieldFacts().find((x) => x.id === id);
    return f && { ...f, ville: this.fieldCity(f) };
  }

  /** Les hôpitaux de campagne ouverts, avec la ville où ils se trouvent. */
  listFields(): (FieldFacts & { ville: string })[] {
    return this.fieldFacts()
      .filter((f) => f.open)
      .map((f) => ({ ...f, ville: this.fieldCity(f) }));
  }

  private fieldCity(f: FieldFacts): string {
    return (f.hid ? this.findHospital(f.hid)?.ville : undefined) ?? nearestCity(f.ll)?.v ?? "";
  }

  /** Le nom de tout ce que la station tient comme moyens, avec sa nature : de quoi reconnaître un moyen cité dans un texte. */
  listMeansNames(): { kind: MeansKind; id: string; nom: string }[] {
    const named = (kind: MeansKind, rows: readonly { id: string; nom: string }[]) => rows.map(({ id, nom }) => ({ kind, id, nom }));
    return [
      ...named("unit", this.units),
      ...named("hospital", this.hospitals),
      ...named("field_hospital", this.fieldFacts()),
      ...named("morgue", this.morgues),
      ...named("shelter", this.shelters),
    ];
  }

  /** Le nom d'une entité tenue par un responsable, et le point où elle se trouve ; `undefined` si elle n'existe pas. */
  entityOf(kind: ResponsibilityKind, id: string): { nom: string; ll?: [number, number] } | undefined {
    const e = {
      hospital: () => this.findHospital(id),
      field_hospital: () => this.findField(id),
      unit: () => this.findUnit(id),
      equipment: () => this.findUnit(id),
      shelter: () => this.findShelter(id),
      morgue: () => this.findMorgue(id),
    }[kind]();
    // Un abri sans point se situe à sa commune.
    const ll = e?.ll ?? (kind === "shelter" && e ? shelterWithPlace(e as Shelter).ll : undefined);
    return e && { nom: e.nom, ...(ll ? { ll: [ll[0], ll[1]] as [number, number] } : {}) };
  }

  /** L'entité affectée à un compte existe-t-elle ? `undefined` si oui, sinon ce qui manque. */
  missingEntity(kind: ResponsibilityKind, id: string, morgueKind?: "fixed" | "mobile"): string | undefined {
    switch (kind) {
      case "hospital":
        return this.findHospital(id) ? undefined : `Hôpital inconnu : ${id}`;
      case "field_hospital":
        return this.findField(id) ? undefined : `Hôpital de campagne inconnu : ${id}`;
      case "unit":
      case "equipment":
        return this.findUnit(id) ? undefined : `Unité inconnue : ${id}`;
      case "shelter":
        return this.findShelter(id) ? undefined : `Abri inconnu : ${id}`;
      case "morgue": {
        const m = this.findMorgue(id);
        if (!m) return `Site mortuaire inconnu : ${id}`;
        if (!morgueKind || (m.kind ?? "fixed") === morgueKind) return undefined;
        return morgueKind === "mobile"
          ? `${m.nom} est une morgue fixe : elle revient à un Responsable Morgue.`
          : `${m.nom} est une morgue mobile : elle revient à un Responsable Morgue mobile.`;
      }
    }
  }

  // --- postes d'opération sur la carte (lot #12) ------------------------------

  /** Postes posés sur la carte — ceux de ces incidents seulement, si la liste est donnée. */
  listPosts(incidentIds?: readonly string[]): IncidentPost[] {
    if (!incidentIds) return this.posts;
    const set = new Set(incidentIds);
    return this.posts.filter((p) => set.has(p.incidentId));
  }

  /** Ce que les règles d'un poste ont besoin de savoir de la plateforme. */
  private postLookup(accountHasRole: (matricule: string, role: PostKind) => boolean): PostLookup {
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    return {
      shelter: (id) => this.shelters.some((x) => x.id === id),
      unit: (id) => this.units.some((u) => u.id === id),
      account: accountHasRole,
      placedAccount: (m) => this.posts.find((p) => !!p.matricule && same(p.matricule, m))?.incidentId,
      placedEntity: (kind, id) => this.posts.find((p) => p.kind === kind && p.entityId === id)?.incidentId,
    };
  }

  /**
   * Vérifie qu'un poste PEUT se poser — sans le poser. L'appelant déploie le
   * compte AVANT de poser, et ne doit pas déployer pour rien : on tranche ici
   * d'abord. Incident inconnu → 404 ; instance invalide → 400 ; déjà posée → 409.
   */
  assertPostAllowed(
    input: { incidentId: string; kind: PostKind; entityId?: string; matricule?: string },
    accountHasRole: (matricule: string, role: PostKind) => boolean,
  ): { entityId?: string; matricule?: string } {
    if (!this.incidents.some((i) => i.id === input.incidentId)) throw new NotFoundException(`Incident inconnu : ${input.incidentId}`);
    const check = checkPost(input, this.postLookup(accountHasRole));
    if (!check.ok) {
      if (check.conflict) throw new ConflictException(check.reason);
      throw new BadRequestException(check.reason);
    }
    return { entityId: check.entityId, matricule: check.matricule };
  }

  /** Pose un poste sur une opération — après `assertPostAllowed`, qui est rejoué ici. */
  createPost(
    input: { incidentId: string; kind: PostKind; ll: [number, number]; label?: string; entityId?: string; matricule?: string },
    author: string,
    accountHasRole: (matricule: string, role: PostKind) => boolean,
  ): IncidentPost {
    const ids = this.assertPostAllowed(input, accountHasRole);
    const n = Math.max(0, ...this.posts.map((p) => parseInt(p.id.replace(/\D/g, ""), 10) || 0)) + 1;
    const now = new Date().toISOString();
    const post: IncidentPost = {
      id: `P${n}`,
      incidentId: input.incidentId,
      kind: input.kind,
      ll: input.ll,
      label: input.label?.trim() || undefined,
      entityId: ids.entityId,
      matricule: ids.matricule,
      createdBy: author,
      createdAt: now,
      updatedAt: now,
    };
    this.posts.push(post);
    this.pushFeed(
      `${input.incidentId} — poste ${POST_LABELS[post.kind]}${post.matricule ? ` (${post.matricule})` : ""} posé sur la carte par ${author}`,
      "bg-or-500",
      input.incidentId,
    );
    this.persist();
    return post;
  }

  /** Déplace ou renomme un poste. `undefined` si le poste est inconnu. */
  updatePost(id: string, patch: { ll?: [number, number]; label?: string }): IncidentPost | undefined {
    const post = this.posts.find((p) => p.id === id);
    if (!post) return undefined;
    if (patch.ll) post.ll = patch.ll;
    if (patch.label !== undefined) post.label = patch.label.trim() || undefined;
    post.updatedAt = new Date().toISOString();
    this.persist();
    return post;
  }

  /** Retire un poste ; `false` s'il n'existait pas. */
  deletePost(id: string, actor: string): boolean {
    const post = this.posts.find((p) => p.id === id);
    if (!post) return false;
    this.posts = this.posts.filter((p) => p.id !== id);
    this.pushFeed(`${post.incidentId} — poste ${POST_LABELS[post.kind]} retiré de la carte par ${actor}`, "bg-gray-400", post.incidentId);
    this.persist();
    return true;
  }

  listIncidents(): Incident[] {
    return this.incidents;
  }

  createIncident(input: Omit<Incident, "id" | "time"> & { time?: string }): Incident {
    const d = new Date();
    const { at: createdAt, time: heure } = stamp(d);
    const time = input.time ?? heure;
    // Numérotation par le PLUS GRAND rang existant, et non par le NOMBRE
    // d'incidents. Compter produisait un identifiant déjà pris dès qu'un
    // incident avait été supprimé — et, depuis le jeu de démonstration V-4 qui
    // en amorce onze, dès la PREMIÈRE création. Deux incidents partageant un
    // identifiant sur une plateforme de commandement, c'est une boucle adressée
    // à la mauvaise opération.
    const highest = this.incidents.reduce((max, i) => {
      const n = Number.parseInt(i.id.replace(/^INC-/, ""), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 2607);
    // `archived: false` explicite : un incident fraîchement déclaré est actif ;
    // l'absence du champ laissait les filtres « actifs » interpréter `undefined`.
    // La date de déclaration est celle du serveur, jamais celle du client :
    // c'est elle que l'évolution sur 30 jours compte.
    const inc: Incident = {
      archived: false,
      ...input,
      id: `INC-${highest + 1}`,
      time,
      createdAt,
      ...(input.st === "closed" ? { closedAt: createdAt } : {}),
    };
    this.incidents.unshift(inc);
    this.writeFeed(`${inc.id} — ${inc.titre}`, "bg-danger-500", inc.id);
    this.persist();
    return inc;
  }

  /** Mise à jour partielle d'un incident (édition / archivage). */
  updateIncident(id: string, patch: Partial<Omit<Incident, "id">>): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) return undefined;
    // N'écrase que les champs réellement fournis : les DTO exposent les champs
    // optionnels absents comme `undefined`, et un Object.assign brut effacerait
    // les valeurs existantes (titre, type, gravité…) lors d'une mise à jour partielle.
    const wasClosed = inc.st === "closed";
    const bilan = inc.casualties;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (inc as unknown as Record<string, unknown>)[k] = v;
    }
    // Même règle DANS le bilan : un écran qui ne corrige que décès, blessés et
    // disparus ne doit pas effacer les infectés ou les contaminés déclarés.
    if (patch.casualties && bilan) {
      inc.casualties = {
        ...patch.casualties,
        infected: patch.casualties.infected ?? bilan.infected,
        contaminated: patch.casualties.contaminated ?? bilan.contaminated,
      };
    }
    touched(inc);
    this.dateClosure(inc, wasClosed);
    // Un bilan corrigé par l'opérateur devient le nouveau chiffre déclaré ; la lecture garde le plancher des victimes nommées.
    if (patch.casualties) {
      inc.declaredCasualties = { dead: patch.casualties.dead, injured: patch.casualties.injured, missing: patch.casualties.missing };
      this.reconcileCasualties(inc);
    }
    // Même règle pour les pertes militaires, comptées à part.
    if (patch.militaryLosses) {
      const { dead, injured, missing } = patch.militaryLosses;
      inc.declaredMilitary = { dead, injured, missing };
      this.reconcileCasualties(inc);
    }
    this.persist();
    return inc;
  }

  /** Clôture datée au passage à « closed » ; une réouverture retire la date. */
  private dateClosure(inc: Incident, wasClosed: boolean): void {
    if (inc.st === "closed" && !wasClosed) inc.closedAt = new Date().toISOString();
    else if (inc.st !== "closed") delete inc.closedAt;
  }

  /**
   * Un pas du dispositif ou de la clôture : le domaine enregistre ce que les
   * règles (`command.rules.ts`) ont décidé, et inscrit la ligne au fil de l'incident.
   */
  recordCommand(id: string, patch: Pick<Incident, "command" | "closure"> & { st?: Incident["st"] }, line?: string, tone: FeedTint = "bg-or-500"): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) return undefined;
    const wasClosed = inc.st === "closed";
    if (patch.command) inc.command = patch.command;
    if (patch.closure) inc.closure = patch.closure;
    if (patch.st) inc.st = patch.st;
    this.dateClosure(inc, wasClosed);
    touched(inc);
    if (line) this.writeFeed(line, tone, inc.id);
    this.persist();
    return inc;
  }

  /** Les incidents en cours dont la fiche nomme cette unité. */
  incidentsNaming(unitId: string): string[] {
    return this.incidents.filter((i) => i.st !== "closed" && !i.archived && unitsNamedOn(i).includes(unitId)).map((i) => i.id);
  }

  /** L'unité rejoint l'incident : sa fiche la nomme, si l'un de ses sous-incidents ne le fait pas déjà (ADR 0071). */
  nameUnit(incidentId: string, unitId: string): void {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc || unitsNamedOn(inc).includes(unitId)) return;
    const { units, ...others } = inc.responders ?? { units: [], hospitals: [] };
    inc.responders = { ...others, units: [...units, unitId] };
    touched(inc);
    this.persist();
  }

  /** L'unité quitte l'incident : sa fiche ne la nomme plus, sous-incidents compris, et elle n'y est plus partagée avec les civils. */
  withdrawUnit(incidentId: string, unitId: string): void {
    this.unshareMeans(incidentId, "unit", unitId);
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc || !unitsNamedOn(inc).includes(unitId)) return;
    for (const sheet of [inc, ...(inc.subIncidents ?? [])]) {
      if (sheet.responders?.units) sheet.responders = { ...sheet.responders, units: sheet.responders.units.filter((id) => id !== unitId) };
    }
    touched(inc);
    const unit = this.units.find((u) => u.id === unitId);
    if (unit?.dispo === "deployed") {
      unit.dispo = "ready";
      touched(unit);
    }
    this.writeFeed(`${unit?.nom ?? unitId} quitte ${incidentId}`, "bg-or-500", incidentId);
    this.persist();
  }

  /** Rattache un sous-incident à un incident et trace l'événement. */
  addSubIncident(id: string, input: Omit<SubIncident, "id" | "time"> & { time?: string }): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) return undefined;
    const d = new Date();
    const { at: createdAt, time: heure } = stamp(d);
    const time = input.time ?? heure;
    // Le rang suit le plus haut déjà donné : en retirer un ne redonne pas son numéro à un autre.
    const n = Math.max(0, ...(inc.subIncidents ?? []).map((s) => Number(s.id.split("-S").at(-1)) || 0)) + 1;
    const sub: SubIncident = {
      id: `${inc.id}-S${n}`,
      type: input.type,
      sev: input.sev,
      note: input.note,
      time,
      createdAt,
      ll: input.ll,
      casualties: input.casualties,
      responders: input.responders,
    };
    inc.subIncidents = [...(inc.subIncidents ?? []), sub];
    touched(inc);
    this.writeFeed(`Sous-incident rattaché à ${inc.id}`, "bg-or-500", inc.id);
    this.persist();
    return inc;
  }

  /** Corrige un sous-incident : la situation change, il garde son numéro et son heure. */
  updateSubIncident(id: string, subId: string, patch: Partial<Omit<SubIncident, "id" | "time" | "createdAt">>): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === id);
    const sub = inc?.subIncidents?.find((s) => s.id === subId);
    if (!inc || !sub) return undefined;
    Object.assign(sub, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    touched(inc);
    this.writeFeed(`Sous-incident ${sub.id} mis à jour`, "bg-or-500", inc.id);
    this.persist();
    return inc;
  }

  /**
   * Cascades à exécuter lors de la suppression d'un incident.
   *
   * POURQUOI UN REGISTRE plutôt qu'un appel direct : la suppression doit
   * annuler puis purger les missions de l'incident, mais le module `missions`
   * importe DÉJÀ `domain`. Un appel direct créerait un cycle de modules, et
   * `forwardRef` ne ferait que le masquer.
   *
   * Ici, l'inversion est franche : le domaine expose un point d'accroche, et
   * c'est le module qui dépend de lui (missions) qui vient s'y inscrire au
   * démarrage. Le domaine ignore toujours ce qu'est une mission.
   */
  private readonly cascades: ((incidentId: string) => Promise<void>)[] = [];

  /** Inscrit une cascade de suppression (appelé par les modules dépendants). */
  registerIncidentCascade(fn: (incidentId: string) => Promise<void>): void {
    this.cascades.push(fn);
  }

  /**
   * Suppression DÉFINITIVE d'un incident — réservée au superadmin par le RBAC
   * (`incidents:delete`, que la matrice n'accorde à personne).
   *
   * L'archivage reste le geste par défaut de tous les autres rôles : la
   * suppression est l'exception outillée, pas le raccourci.
   *
   * NON ATOMIQUE en dépôt mémoire : si une cascade échoue, l'incident est
   * déjà retiré. Le passage à PostgreSQL apportera la transaction.
   */
  async deleteIncident(id: string, actor: string): Promise<{ id: string; cascades: number }> {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) return { id, cascades: 0 };

    // Les cascades D'ABORD : elles ont besoin de l'incident pour le retrouver.
    for (const fn of this.cascades) await fn(id);

    this.incidents = this.incidents.filter((i) => i.id !== id);
    // Les postes partent avec leur opération : un PC sans opération n'est rien.
    this.posts = this.posts.filter((p) => p.incidentId !== id);
    // Un abri, lui, reste : il héberge encore du monde. Il perd seulement son rattachement.
    for (const sh of this.shelters) if (sh.incidentId === id) delete sh.incidentId;
    this.pushFeed(`${id} — SUPPRIMÉ par ${actor}`, "bg-danger-500", id);
    this.persist();
    return { id, cascades: this.cascades.length };
  }

  /**
   * Les lits réservés pour des blessés, par hôpital : le registre des blessés
   * les compte sur ses fiches (ADR 0048) et les pose ici, où tous les écrans
   * lisent les lits libres. Ce n'est pas une déclaration de l'établissement.
   */
  setReservedBeds(counts: ReadonlyMap<string, number>): void {
    const changed = this.hospitals.filter((h) => (counts.get(h.id) ?? 0) !== (h.reserved ?? 0));
    if (changed.length === 0) return;
    for (const h of changed) {
      const n = counts.get(h.id) ?? 0;
      if (n > 0) h.reserved = n;
      else delete h.reserved;
    }
    this.persist();
  }

  /**
   * Ce que le tri a compté, par opération (ADR 0096) : le bilan d'une opération
   * ne dit pas « 0 blessé » quand ses points de tri en ont reçu quatre.
   */
  setTriaged(counts: ReadonlyMap<string, Triaged>): void {
    const before = this.triaged;
    this.triaged = counts;
    const moved = this.incidents.filter((i) => !sameContent(before.get(i.id), counts.get(i.id)));
    for (const inc of moved) this.readToll(inc);
    if (moved.length > 0) this.persist();
  }

  /** Des blessés arrivent dans un hôpital, ou en repartent. */
  shiftOccupancy(hospitalId: string, delta: number): void {
    const h = this.hospitals.find((x) => x.id === hospitalId);
    if (!h) return;
    h.occ = Math.min(h.lits, Math.max(0, h.occ + delta));
    touched(h);
    this.persist();
  }

  // ==========================================================================
  // Comptes rendus de situation — SITREP (lot P3-b)
  //
  // L'état-major lisait des jauges, jamais des comptes rendus : impossible de
  // savoir si le silence d'un abri voulait dire « rien à signaler » ou
  // « débordé ». Le SITREP est volontairement LÉGER — trois champs saisis,
  // le reste photographié automatiquement — parce qu'un compte rendu long
  // n'est pas rendu.
  //
  // Publié = IMMUABLE et numéroté (MASTER_PLAN § rapports) : un compte rendu
  // qu'on peut réécrire après coup ne prouve rien.
  // ==========================================================================

  private sitreps: Sitrep[] = this.restoreSitreps();

  /** Une station neuve de démonstration part avec ceux du séisme ; sans démonstration, ils sont retirés. */
  private restoreSitreps(): Sitrep[] {
    const kept = loadDevState<Sitrep[] | null>("sitreps", null);
    if (demoDataEnabled()) return kept ?? demoSitreps();
    const real = (kept ?? []).filter((r) => !r.seeded);
    const removed = (kept ?? []).length - real.length;
    if (removed > 0) {
      noteDemoRemoval([compte(removed, "compte rendu", "comptes rendus")]);
      saveDevState("sitreps", real);
    }
    return real;
  }

  /** Cadence attendue, en minutes, selon le niveau d'alerte national. */
  private cadenceMinutes(): number {
    return { 1: 24 * 60, 2: 8 * 60, 3: 4 * 60, 4: 60 }[this.alertLevel];
  }

  /** Publie un compte rendu — immuable une fois écrit. */
  publishSitrep(input: Omit<Sitrep, "id" | "number" | "publishedAt" | "incidentIds">): Sitrep {
    const number = Math.max(0, ...this.sitreps.map((r) => r.number)) + 1;
    const snapshot = this.sitrepFigures(input.entityKind, input.entityId);
    const rec: Sitrep = {
      ...input,
      ...(snapshot ? { snapshot } : {}),
      incidentIds: this.operationsOf(input.entityKind, input.entityId),
      id: `SIT-${String(number).padStart(4, "0")}`,
      number,
      publishedAt: new Date().toISOString(),
    };
    this.sitreps.unshift(rec);
    saveDevState("sitreps", this.sitreps);
    this.pushFeed(`${rec.id} — compte rendu de ${this.reporterName(rec)} : ${SITREP_STATE_LABEL[rec.state]}`, "bg-blue-500", undefined, { kind: rec.entityKind, id: rec.entityId });
    return rec;
  }

  /** Le nom de l'entité qui rend compte. */
  reporterName({ entityKind, entityId }: Pick<Sitrep, "entityKind" | "entityId">): string {
    return this.nameOfEntity(entityKind, entityId);
  }

  /** Le nom d'une entité tenue par un responsable ; un parc porte celui de son unité. */
  nameOfEntity(kind: ResponsibilityKind, id: string): string {
    if (kind === "field_hospital") return this.findField(id)?.nom ?? id;
    return this.entityName(kind === "equipment" ? "unit" : kind, id) ?? id;
  }

  /** Les opérations ouvertes que cette entité sert ; à défaut, celles qu'un PC conduit dans sa région. */
  operationsOf(kind: SitrepKind, id: string): string[] {
    const open = this.incidents.filter((i) => i.st !== "closed" && !i.archived);
    const served = open.filter((i) => this.entitiesOnIncident(i.id).includes(id));
    if (served.length > 0) return served.map((i) => i.id);
    const region = this.regionOfEntity(kind, id);
    return open.filter((i) => i.region === region && i.command?.far && !i.command.far.ended).map((i) => i.id);
  }

  /**
   * Les chiffres de l'entité au moment du compte rendu, tels que le serveur
   * les connaît : le compte rendu les fige, pour qu'on relise plus tard ce qui
   * était vrai à l'heure où il a été rendu. `undefined` si l'entité est inconnue.
   */
  private sitrepFigures(kind: Sitrep["entityKind"], id: string): Record<string, number> | undefined {
    if (kind === "hospital") {
      const h = this.hospitals.find((x) => x.id === id);
      if (!h) return undefined;
      // Un établissement qui n'a pas déclaré son occupation n'a que sa capacité
      // de référence : ses zéros ne sont pas des chiffres à figer.
      return h.reportedAt
        ? { lits: h.lits, occ: h.occ, rea: h.rea, reaOcc: h.reaOcc, staff: h.staff, amb: h.amb, heli: h.heli }
        : { lits: h.lits, rea: h.rea };
    }
    if (kind === "field_hospital") {
      const f = this.findField(id);
      return f && { lits: f.cap, occ: f.occ };
    }
    if (kind === "unit") {
      const u = this.units.find((x) => x.id === id);
      return u && { eff: u.eff, readiness: u.readiness };
    }
    if (kind === "shelter") {
      const a = this.shelters.find((x) => x.id === id);
      return a && { capacity: a.capacity, occupants: a.occupants, staff: a.staff };
    }
    const m = this.morgues.find((x) => x.id === id);
    if (!m) return undefined;
    return { capacity: m.capacity, staff: m.staff, libres: freePlaces(m, this.mortuaryRecords) };
  }

  /** Comptes rendus, du plus récent au plus ancien. */
  listSitreps(entityId?: string): Sitrep[] {
    return entityId ? this.sitreps.filter((r) => r.entityId === entityId) : this.sitreps;
  }

  /** Les entités dont un compte répond (`nature:identifiant`) : elles seules peuvent rendre compte. Donné par le registre des comptes. */
  private held: (() => ReadonlySet<string>) | undefined;

  registerHeldEntities(fn: () => ReadonlySet<string>): void {
    this.held = fn;
  }

  /**
   * Entités EN RETARD de compte rendu.
   *
   * C'est le cœur du lot : le silence devient un signal. Une entité qui n'a
   * jamais rendu compte est en retard dès que quelqu'un en répond — sinon un
   * abri muet depuis toujours passerait pour à jour. Celle dont aucun compte
   * ne répond n'y figure pas : personne ne pourrait lever le retard, et cent
   * hôpitaux muets cacheraient celui qui se tait.
   */
  missingSitreps(): MissingSitrep[] {
    const cadence = this.cadenceMinutes();
    const now = Date.now();
    const watched: { kind: MissingSitrep["entityKind"]; id: string; nom: string }[] = [
      ...this.hospitals.map((h) => ({ kind: "hospital" as const, id: h.id, nom: h.nom })),
      ...this.listFields().map((f) => ({ kind: "field_hospital" as const, id: f.id, nom: f.nom })),
      ...this.units.map((u) => ({ kind: "unit" as const, id: u.id, nom: u.nom })),
      ...this.shelters.map((s) => ({ kind: "shelter" as const, id: s.id, nom: s.nom })),
      ...this.morgues.map((m) => ({ kind: "morgue" as const, id: m.id, nom: m.nom })),
    ];
    const held = this.held?.();
    return watched
      .filter((e) => !held || held.has(`${e.kind}:${e.id}`))
      .map((e) => {
        const last = this.sitreps.find((r) => r.entityId === e.id);
        const lastMs = last ? Date.parse(last.publishedAt) : null;
        const elapsed = lastMs === null ? Number.POSITIVE_INFINITY : Math.round((now - lastMs) / 60_000);
        return {
          entityKind: e.kind,
          entityId: e.id,
          nom: e.nom,
          lastAt: last?.publishedAt ?? null,
          overdueMin: elapsed === Number.POSITIVE_INFINITY ? -1 : Math.max(0, elapsed - cadence),
        };
      })
      .filter((e) => e.lastAt === null || e.overdueMin > 0);
  }

  /** Cadence attendue en minutes (exposée à l'IHM). */
  sitrepCadence(): number {
    return this.cadenceMinutes();
  }

  // ==========================================================================
  // Niveau d'alerte national (lot P3-a)
  //
  // Il vivait dans une CONSTANTE du frontend (`lib/config.ts`) : chaque poste
  // affichait la même valeur figée, et rien ne permettait de la changer sans
  // redéployer. C'est pourtant une décision de commandement — et c'est elle
  // qui cadence les comptes rendus (P3-b).
  // ==========================================================================

  // Une station neuve part au niveau 1 : le niveau 3 n'est qu'un décor de la
  // démonstration, et c'est le commandement qui le relève.
  private alertLevel: 1 | 2 | 3 | 4 = loadDevState<1 | 2 | 3 | 4>("alert-level", demoDataEnabled() ? 3 : 1);

  /** Niveau d'alerte national courant. */
  getAlertLevel(): 1 | 2 | 3 | 4 {
    return this.alertLevel;
  }

  /** La dernière décision qui a fixé le niveau. */
  private alertChange: AlertLevelChange | null = loadDevState<AlertLevelChange | null>("alert-level-change", null);

  /** Le niveau et la décision qui l'a fixé. */
  alertState(): AlertLevel {
    return { level: this.alertLevel, ...(this.alertChange ? { change: { ...this.alertChange } } : {}) };
  }

  /** Change le niveau — décision de commandement, motivée, auditée par l'intercepteur. */
  setAlertLevel(level: 1 | 2 | 3 | 4, actor: string, byName = actor, reason = ""): AlertLevel {
    const before = this.alertLevel;
    if (before === level) return this.alertState();
    const note = reason.trim();
    this.alertLevel = level;
    this.alertChange = { by: actor, byName, at: new Date().toISOString(), from: before, ...(note ? { note } : {}) };
    saveDevState("alert-level", level);
    saveDevState("alert-level-change", this.alertChange);
    this.pushFeed(
      `NIVEAU D'ALERTE ${before} → ${level} — décidé par ${byName}${note ? ` : ${note}` : ""}`,
      level >= 3 ? "bg-danger-500" : "bg-or-500",
    );
    return this.alertState();
  }

  /** Un incident est-il encore actif (non archivé, non clos) ? */
  isIncidentActive(id: string): boolean {
    const inc = this.incidents.find((i) => i.id === id);
    return !!inc && !inc.archived && inc.st !== "closed";
  }

  /** Détache un sous-incident d'un incident. */
  removeSubIncident(id: string, subId: string): Incident | undefined {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) return undefined;
    const units = (inc.subIncidents ?? []).find((s) => s.id === subId)?.responders?.units ?? [];
    inc.subIncidents = (inc.subIncidents ?? []).filter((s) => s.id !== subId);
    touched(inc);
    // L'aléa est fini, pas l'opération : ses unités y restent, sur la fiche.
    for (const unit of units) this.nameUnit(id, unit);
    this.persist();
    return inc;
  }

  /**
   * Entités engagées sur un incident — unités, hôpitaux ET sites mortuaires.
   *
   * Sert la portée « entity » : un responsable d'hôpital voit les opérations où
   * SON établissement sert. La liste vit ici parce que la donnée y vit ; la
   * doctrine de visibilité la reçoit sans connaître la forme d'un incident.
   *
   * Une morgue n'est pas « engagée » par la fiche d'incident : elle sert dès
   * qu'un corps de cet incident lui est admis. Sans cette lecture, le
   * responsable de morgue — classé multi-incidents par la doctrine — ne voyait
   * AUCUNE opération, et le default-deny passait pour une panne.
   */
  entitiesOnIncident(incidentId: string): string[] {
    const inc = this.incidents.find((i) => i.id === incidentId);
    const morgues = new Set(this.mortuaryRecords.filter((r) => r.incidentId === incidentId).map((r) => r.mid));
    // Une morgue mobile sert l'opération pour laquelle elle est déployée, avant même le premier corps reçu.
    for (const m of this.morgues) if (m.deployment?.incidentId === incidentId) morgues.add(m.id);
    // Un abri rattaché sert l'opération dont il accueille les sinistrés (ADR 0036).
    const shelters = this.shelters.filter((s) => s.incidentId === incidentId).map((s) => s.id);
    const awaited = this.serving.flatMap((of) => of(incidentId));
    return [...(inc?.responders?.units ?? []), ...(inc?.responders?.hospitals ?? []), ...(inc?.responders?.morgues ?? []), ...morgues, ...shelters, ...awaited];
  }

  /**
   * Les sites ouverts pour une opération, avec le monde qu'ils tiennent : un
   * abri héberge, un hôpital de campagne soigne, une morgue mobile garde. Ils
   * ne ferment pas avec elle (ADR 0061).
   */
  sitesServing(incidentId: string): { kind: "shelter" | "field_hospital" | "morgue"; id: string; nom: string; people: number }[] {
    return [
      ...this.shelters.filter((s) => s.incidentId === incidentId).map((s) => ({ kind: "shelter" as const, id: s.id, nom: s.nom, people: s.occupants })),
      ...this.fieldFacts().filter((f) => f.open && f.incidentId === incidentId).map((f) => ({ kind: "field_hospital" as const, id: f.id, nom: f.nom, people: f.occ })),
      ...this.morgues
        .filter((m) => m.deployment?.incidentId === incidentId)
        .map((m) => ({ kind: "morgue" as const, id: m.id, nom: m.nom, people: this.mortuaryRecords.filter((r) => r.mid === m.id && r.status !== "released").length })),
    ];
  }

  /** Les entités qu'un autre module attend sur un incident : l'unité qu'un ordre y envoie. */
  private readonly serving: ((incidentId: string) => string[])[] = [];

  registerServing(of: (incidentId: string) => string[]): void {
    this.serving.push(of);
  }

  listUnits(): Unit[] {
    return this.units;
  }

  /** Crée une unité (id séquentiel U<n>) et trace l'événement dans le fil. */
  createUnit(input: Omit<Unit, "id" | "cmdt"> & { cmdt?: string }): Unit {
    const n = this.nextNumber(this.units.map((u) => u.id), "U");
    // Le commandant est un COMPTE désigné (ADR 0035) : `cmdt` en reprend le
    // nom. Sans désignation, un tiret — jamais un nom inventé ; on le désigne
    // plus tard, depuis la fiche ou la création de son compte.
    const { lead, ...rest } = input;
    const unit: Unit = { ...rest, cmdt: lead ? leadLabel(lead) : input.cmdt?.trim() || "—", ...(lead ? { lead } : {}), id: `U${n}` };
    this.units.push(unit);
    this.writeFeed(`Nouvelle unité enregistrée : ${unit.nom} (${unit.ville})`, "bg-green-500", undefined, { kind: "unit", id: unit.id });
    this.persist();
    return unit;
  }

  /**
   * Ouvre un abri (lot OPSnet).
   *
   * Les répartitions par âge partent à zéro plutôt que d'être devinées depuis
   * les occupants : un abri qu'on ouvre n'a pas encore de recensement, et des
   * chiffres inventés se liraient comme un dénombrement.
   */
  createShelter(input: ShelterTypologyInput & {
    nom: string;
    ville: string;
    region?: string;
    province?: string;
    ll?: [number, number];
    occupants?: number;
    staff?: number;
    supplies?: Shelter["supplies"];
    needItems?: ShelterNeed[];
    needs?: string;
    lead?: EntityLead;
    incidentId?: string;
    side?: Side;
    /** Le plan composé avant même l'ouverture (ADR 0054) : il décide alors du type et de la capacité. */
    layout?: ShelterLayoutInput;
    /** Qui ouvre l'abri, pour signer le plan. */
    by?: string;
  }): Shelter {
    const plan = input.layout ? this.layoutOrRefuse(input.layout) : null;
    // La typologie décide de la capacité — et refuse ce qui ne tient pas.
    const typo = plan ? { ok: true as const, value: { ...plan.typo, building: input.building ?? plan.typo.building } } : resolveShelterTypology(input);
    if (!typo.ok) throw new BadRequestException(typo.reason);
    const incidentId = input.incidentId?.trim() || undefined;
    if (incidentId) this.requireIncident(incidentId);
    const n = this.nextNumber(this.shelters.map((x) => x.id), "AB-");
    const shelter: Shelter = {
      id: `AB-${String(n).padStart(2, "0")}`,
      nom: input.nom,
      ville: input.ville,
      ...(input.region ? { region: input.region } : {}),
      ...(input.province ? { province: input.province } : {}),
      ...(input.ll ? { ll: input.ll } : {}),
      side: input.side ?? "civil",
      capacity: typo.value.capacity,
      occupants: Math.min(input.occupants ?? 0, typo.value.capacity),
      staff: input.staff ?? 0,
      supplies: input.supplies ?? "ok",
      needItems: orderNeeds(input.needItems ?? []),
      needs: input.needs?.trim() || "—",
      ...(input.lead ? { lead: input.lead } : {}),
      ...(incidentId ? { incidentId } : {}),
      adults: 0,
      children: 0,
      elderly: 0,
      ...(plan ? { layout: { ...plan.layout, at: new Date().toISOString(), by: input.by ?? "" } } : {}),
    };
    writeTypology(shelter, typo.value);
    this.shelters.push(shelter);
    // Rattaché, l'ouverture entre aussi dans le fil de CETTE opération.
    this.writeFeed(
      incidentId ? `${incidentId} — abri ouvert pour l'opération : ${shelter.nom} (${shelter.ville})` : `Abri ouvert : ${shelter.nom} (${shelter.ville})`,
      "bg-green-500",
      incidentId,
      { kind: "shelter", id: shelter.id },
    );
    this.persist();
    return shelter;
  }

  /** L'incident existe, sinon 404 — un abri ne se rattache pas à un identifiant deviné. */
  private requireIncident(id: string): Incident {
    const inc = this.incidents.find((i) => i.id === id);
    if (!inc) throw new NotFoundException(`Incident inconnu : ${id}`);
    return inc;
  }

  listHospitals(): Hospital[] {
    return this.hospitals;
  }

  findHospital(id: string): Hospital | undefined {
    return this.hospitals.find((h) => h.id === id);
  }

  /**
   * Mise à jour partielle d'un hôpital (pilotage par son responsable).
   * Le cantonnement au périmètre affecté est appliqué en amont par le
   * `ScopeGuard` — ce service ne connaît pas la notion de responsable.
   *
   * Une mise à jour qui porte l'occupation, l'effectif ou la flotte est une
   * DÉCLARATION : `reportedAt` en prend la date. Avant, l'établissement n'a
   * rien déclaré et ses chiffres ne disent rien.
   */
  updateHospital(id: string, patch: Partial<Omit<Hospital, "id" | "reportedAt" | "seeded">>): Hospital | undefined {
    const h = this.hospitals.find((x) => x.id === id);
    if (!h) return undefined;
    // N'écrase que les champs réellement fournis (les DTO exposent les champs
    // optionnels absents comme `undefined`).
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (h as unknown as Record<string, unknown>)[k] = v;
    }
    touched(h);
    if (HOSPITAL_FIGURES.some((f) => patch[f] !== undefined)) h.reportedAt = new Date().toISOString();
    this.persist();
    return h;
  }

  /** Crée un hôpital (id séquentiel H<n>) — occupation initiale à zéro. */
  createHospital(input: Omit<Hospital, "id" | "occ" | "reaOcc">): Hospital {
    const n = this.nextNumber(this.hospitals.map((h) => h.id), "H");
    // `kind` par défaut : militaire — le réseau de commandement historique.
    const hosp: Hospital = { ...input, kind: input.kind ?? "mil", id: `H${n}`, occ: 0, reaOcc: 0 };
    this.hospitals.push(hosp);
    this.writeFeed(`Nouvel hôpital intégré au réseau : ${hosp.nom}`, "bg-green-500", undefined, { kind: "hospital", id: hosp.id });
    this.persist();
    return hosp;
  }

  // --- services de soins (wards) -------------------------------------------

  /** Services d'un établissement, ou tous si `hid` est omis. */
  listWards(hid?: string): HospitalWard[] {
    return hid ? this.wards.filter((w) => w.hid === hid) : this.wards;
  }

  /** Ouvre un service dans un établissement (id séquentiel W-<n>). */
  createWard(hid: string, input: Omit<HospitalWard, "id" | "hid">): HospitalWard {
    const n = Math.max(0, ...this.wards.map((w) => parseInt(w.id.replace(/\D/g, ""), 10) || 0)) + 1;
    const ward: HospitalWard = { ...input, id: `W-${n}`, hid };
    this.wards.push(ward);
    this.persist();
    return ward;
  }

  /** Mise à jour partielle d'un service — restreinte à l'établissement `hid`. */
  updateWard(hid: string, wid: string, patch: Partial<Omit<HospitalWard, "id" | "hid">>): HospitalWard | undefined {
    const w = this.wards.find((x) => x.id === wid && x.hid === hid);
    if (!w) return undefined;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (w as unknown as Record<string, unknown>)[k] = v;
    }
    touched(w);
    this.persist();
    return w;
  }

  /** Ferme définitivement un service — restreint à l'établissement `hid`. */
  deleteWard(hid: string, wid: string): boolean {
    const i = this.wards.findIndex((x) => x.id === wid && x.hid === hid);
    if (i < 0) return false;
    this.wards.splice(i, 1);
    this.persist();
    return true;
  }

  // --- abris ----------------------------------------------------------------

  /**
   * Les abris, chacun avec une position pour la carte : la sienne, sinon
   * celle de sa commune du référentiel, sinon celle du chef-lieu de sa
   * province (ADR 0034). Déduite à la lecture, jamais écrite : poser le
   * point exact reste le geste de l'opérateur.
   */
  listShelters(): Shelter[] {
    // Un rattachement vers un incident qui n'existe plus (retiré sans passer
    // par la suppression, graine en retard) ne se lit pas : l'abri est servi
    // hors opération plutôt que « sur une autre opération ».
    const incidents = new Set(this.incidents.map((i) => i.id));
    return this.shelters.map((s) => {
      const placed = shelterWithPlace(s);
      if (!placed.incidentId || incidents.has(placed.incidentId)) return placed;
      const { incidentId: _perdu, ...rest } = placed;
      return rest;
    });
  }

  findShelter(id: string): Shelter | undefined {
    return this.shelters.find((s) => s.id === id);
  }

  /** Les personnes inscrites par famille dans un abri (module des familles, ADR 0051). */
  private shelterCensus: (shelterId: string) => number = () => 0;

  registerShelterCensus(fn: (shelterId: string) => number): void {
    this.shelterCensus = fn;
  }

  /**
   * Le type et la capacité qu'aurait un abri après `patch`, ou `null` si le
   * patch n'y touche pas (un bâtiment qui change seulement ses places s'écrit
   * tel quel). Refuse, avant toute écriture, ce qui ne tient pas.
   */
  private typologyAfter(sh: Shelter, patch: Partial<Omit<Shelter, "id">>): ShelterTypology | null {
    const asked = (["kind", "building", "tents", "perTent", "hardCapacity", "capacity"] as const).filter((k) => patch[k] !== undefined && patch[k] !== sh[k]);
    if (asked.length === 0) return null;
    if (sh.layout && asked.some((k) => k !== "building")) {
      throw new ConflictException("Le type et la capacité de cet abri suivent son plan composé : modifiez le plan, ou retirez-le d'abord.");
    }
    const kind = patch.kind ?? sh.kind;
    if (sh.layout || (patch.kind === undefined && (!kind || kind === "dur" || (!sh.tents && patch.tents === undefined)))) return null;
    // D'un type à l'autre, ce qui est connu suit : l'école qui reçoit des tentes garde ses places.
    const hardCapacity = patch.hardCapacity ?? sh.hardCapacity ?? (sh.kind === "tentes" ? undefined : sh.capacity);
    const typo = resolveShelterTypology({
      kind: kind as ShelterTypology["kind"],
      building: patch.building ?? sh.building,
      tents: patch.tents ?? sh.tents,
      perTent: patch.perTent ?? sh.perTent,
      hardCapacity,
      capacity: patch.capacity ?? hardCapacity,
    });
    if (!typo.ok) throw new BadRequestException(typo.reason);
    return typo.value;
  }

  // --- plan composé (ADR 0054) ---------------------------------------------------

  /** Un plan rangé, avec le type et la capacité qu'il donne ; 400 s'il ne tient pas. */
  private layoutOrRefuse(input: ShelterLayoutInput): { layout: ShelterLayoutInput; typo: LayoutTypology } {
    const read = readLayout(input);
    if (!read.ok) throw new BadRequestException(read.reason);
    return { layout: read.value, typo: layoutTypology(read.value.parts) as LayoutTypology };
  }

  /**
   * Enregistre le plan composé d'un abri. Le type, les tentes et la capacité de
   * la fiche en découlent aussitôt ; on refuse un plan qui laisserait dehors
   * des personnes déjà hébergées, et celui qui écraserait le travail d'un autre.
   */
  saveShelterLayout(id: string, input: ShelterLayoutInput, by: string, basedOn?: string): Shelter | undefined {
    const sh = this.findShelter(id);
    if (!sh) return undefined;
    if (basedOn !== undefined && basedOn !== (sh.layout?.at ?? "")) {
      throw new ConflictException(sh.layout ? `Ce plan a été changé entre-temps par ${sh.layout.by || "un autre compte"}. Rouvrez-le pour repartir de sa version.` : "Ce plan a été retiré entre-temps par un autre compte.");
    }
    const { layout, typo } = this.layoutOrRefuse(input);
    const present = Math.max(sh.occupants, this.shelterCensus(id));
    if (typo.capacity < present) throw new ConflictException(`${present} personnes sont hébergées ici : ce plan n'offre que ${typo.capacity} places.`);
    sh.layout = { ...layout, at: new Date().toISOString(), by };
    writeTypology(sh, { ...typo, building: sh.building ?? typo.building });
    touched(sh);
    this.persist();
    return shelterWithPlace(sh);
  }

  /**
   * Retire le plan composé : la maquette revient à l'implantation type. Le type
   * et la capacité restent ceux du dernier plan ; des tentes de tailles
   * différentes n'ont plus de gabarit commun, on retient leur moyenne.
   */
  removeShelterLayout(id: string): Shelter | undefined {
    const sh = this.findShelter(id);
    if (!sh) return undefined;
    if (!sh.layout) return shelterWithPlace(sh);
    delete sh.layout;
    if (sh.tents && !sh.perTent) {
      const hard = sh.hardCapacity ?? 0;
      sh.perTent = Math.max(1, Math.round((sh.capacity - hard) / sh.tents));
      const capacity = hard + sh.tents * sh.perTent;
      // L'arrondi ne met personne dehors.
      if (capacity < Math.max(sh.occupants, this.shelterCensus(id))) sh.perTent += 1;
      sh.capacity = hard + sh.tents * sh.perTent;
    }
    touched(sh);
    this.persist();
    return shelterWithPlace(sh);
  }

  /** Mise à jour d'un abri par son responsable (cantonnement : ScopeGuard). */
  updateShelter(id: string, patch: Partial<Omit<Shelter, "id">>): Shelter | undefined {
    const sh = this.shelters.find((x) => x.id === id);
    if (!sh) return undefined;
    // On ne déclare pas moins d'hébergés, ni moins de places, qu'il n'y a de personnes inscrites.
    const inscrits = this.shelterCensus(id);
    if ((patch.occupants ?? inscrits) < inscrits) throw new ConflictException(`${inscrits} personnes sont inscrites par famille dans cet abri. Enregistrez d'abord le départ de celles qui sont parties.`);
    const typo = this.typologyAfter(sh, patch);
    const places = typo ? typo.capacity : patch.capacity;
    if ((places ?? inscrits) < inscrits) throw new ConflictException(`${inscrits} personnes sont inscrites par famille dans cet abri : sa capacité ne peut pas être plus basse.`);
    // Le rattachement à un incident se lit à part : vide le détache, un
    // identifiant doit exister (ADR 0036). Vérifié AVANT toute écriture.
    const { incidentId: rattache, incidentElsewhere: _tu, ...rest } = patch;
    if (typo) for (const k of ["kind", "building", "tents", "perTent", "hardCapacity", "capacity"] as const) delete rest[k];
    const avant = sh.incidentId;
    const apres = rattache === undefined ? avant : rattache.trim() || undefined;
    if (apres && apres !== avant) this.requireIncident(apres);
    for (const [k, v] of Object.entries(rest)) {
      if (v !== undefined) (sh as unknown as Record<string, unknown>)[k] = v;
    }
    if (apres !== avant) {
      if (apres) sh.incidentId = apres;
      else delete sh.incidentId;
      if (avant) this.writeFeed(`${avant} — abri détaché de l'opération : ${sh.nom} (${sh.ville})`, "bg-gray-400", avant, { kind: "shelter", id: sh.id });
      if (apres) this.writeFeed(`${apres} — abri rattaché à l'opération : ${sh.nom} (${sh.ville})`, "bg-green-500", apres, { kind: "shelter", id: sh.id });
    }
    // Les besoins se lisent toujours dans l'ordre de la liste (ADR 0035).
    if (patch.needItems !== undefined) sh.needItems = orderNeeds(patch.needItems);
    // Une remarque vidée se lit « — », comme à l'ouverture de l'abri.
    if (patch.needs !== undefined) sh.needs = patch.needs.trim() || "—";
    touched(sh);
    // Tentes et hybride : la capacité SUIT ce qui est monté, elle ne se saisit pas.
    if (typo) {
      writeTypology(sh, typo);
      sh.occupants = Math.min(sh.occupants, sh.capacity);
    }
    this.persist();
    return shelterWithPlace(sh);
  }

  // --- responsables désignés (ADR 0035) ------------------------------------------

  /**
   * Désigne (ou retire, `null`) le responsable d'une capacité du domaine. Le
   * compte est déjà lu par l'adaptateur : le domaine ne connaît pas les
   * comptes. Une unité reprend le nom du commandant dans `cmdt`, que la liste
   * et la carte affichent. Rend la fiche, `undefined` si elle n'existe pas.
   */
  setLead(kind: DomainLeadKind, id: string, lead: EntityLead | null): Unit | Hospital | Shelter | MorgueSite | undefined {
    const row: (Unit | Hospital | Shelter | MorgueSite) | undefined =
      kind === "unit" ? this.findUnit(id) : kind === "hospital" ? this.findHospital(id) : kind === "shelter" ? this.findShelter(id) : this.findMorgue(id);
    if (!row) return undefined;
    if ((row.lead?.matricule ?? null) !== (lead?.matricule ?? null)) {
      if (lead) row.lead = lead;
      else delete row.lead;
      if (kind === "unit") (row as Unit).cmdt = lead ? leadLabel(lead) : "—";
      touched(row);
      this.writeFeed(
        lead ? `${LEAD_TITLE[kind]} désigné pour ${row.nom} : ${leadLabel(lead)}` : `${LEAD_TITLE[kind]} de ${row.nom} : désignation retirée`,
        "bg-sky-500",
        undefined,
        { kind, id },
      );
      this.persist();
    }
    if (kind === "shelter") return shelterWithPlace(row as Shelter);
    if (kind === "morgue") return this.morgueView(row as MorgueSite);
    return row;
  }

  /** Les sources de responsables hors du domaine (hôpitaux de campagne), inscrites par leur module. */
  private readonly leadSources: (() => LeadRow[])[] = [];

  /** Inscrit une source de responsables désignés — même inversion que les gardes de retrait. */
  registerLeadSource(fn: () => LeadRow[]): void {
    this.leadSources.push(fn);
  }

  /** Toutes les capacités qui ont un responsable désigné, et lui. */
  leadRows(): LeadRow[] {
    const of = (kind: LeadKind, rows: readonly { id: string; lead?: EntityLead }[]): LeadRow[] =>
      rows.filter((r) => r.lead).map((r) => ({ kind, entityId: r.id, lead: r.lead as EntityLead }));
    return [
      ...of("unit", this.units),
      ...of("hospital", this.hospitals),
      ...of("shelter", this.shelters),
      ...of("morgue", this.morgues),
      ...this.leadSources.flatMap((fn) => fn()),
    ];
  }

  // --- unités -----------------------------------------------------------------

  findUnit(id: string): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  /** Mise à jour d'une unité par son responsable (cantonnement : ScopeGuard). */
  /**
   * Ajoute une ligne au fil d'événements du poste de commandement.
   *
   * Point d'entrée unique : le fil est un tableau privé, et un adaptateur
   * extérieur (comme le publieur d'événements des missions) n'a pas à savoir
   * comment il est ordonné ni persisté.
   */
  pushFeed(txt: string, colorClass: FeedTint = "bg-or-500", incidentId?: string, about?: FeedItem["about"]): void {
    this.writeFeed(txt, colorClass, incidentId, about);
    this.persist();
  }

  /** Une ligne datée en tête du fil ; l'appelant enregistre. */
  private writeFeed(txt: string, c: FeedTint, incidentId?: string, about?: FeedItem["about"]): void {
    this.feed.unshift({ ...stamp(), c, txt, ...(incidentId ? { incidentId } : {}), ...(about ? { about } : {}) });
  }

  updateUnit(id: string, patch: Partial<Omit<Unit, "id">>): Unit | undefined {
    const u = this.units.find((x) => x.id === id);
    if (!u) return undefined;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (u as unknown as Record<string, unknown>)[k] = v;
    }
    touched(u);
    this.persist();
    return u;
  }

  // --- morgue / registre DVI ---------------------------------------------

  /** Les sites avec leur statut tel qu'il se lit : « plein » quand la capacité est atteinte. */
  listMorgues(): MorgueSite[] {
    return this.morgues.map((m) => this.morgueView(m));
  }

  /**
   * Un site tel que l'API le rend : type par défaut et statut calculé (« plein »
   * à capacité atteinte). Toutes les réponses passent par là, sans quoi une
   * modification rendait le site sans son statut, autrement que la liste.
   */
  private morgueView(m: MorgueSite): MorgueSite {
    return { ...m, type: m.type ?? defaultMorgueType(m), statut: siteStatus(m, this.mortuaryRecords) };
  }

  findMorgue(id: string): MorgueSite | undefined {
    return this.morgues.find((m) => m.id === id);
  }

  updateMorgue(id: string, patch: Partial<Omit<MorgueSite, "id">>): MorgueSite | undefined {
    const m = this.morgues.find((x) => x.id === id);
    if (!m) return undefined;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (m as unknown as Record<string, unknown>)[k] = v;
    }
    touched(m);
    this.persist();
    return this.morgueView(m);
  }

  /** Registre d'un site mortuaire, du plus récemment modifié au plus ancien. */
  listMortuaryRecords(mid: string): MortuaryRecord[] {
    return this.mortuaryRecords
      .filter((r) => r.mid === mid)
      .slice()
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  }

  private nextRecordId(): string {
    const n = Math.max(0, ...this.mortuaryRecords.map((r) => parseInt(r.id.replace(/\D/g, ""), 10) || 0)) + 1;
    return `DVI-${n}`;
  }

  /** La prochaine référence d'un site : code, année, numéro d'ordre — jamais réattribuée. */
  nextReference(site: MorgueSite): string {
    return nextReference(site.code ?? site.id, new Date().getUTCFullYear(), this.mortuaryRecords.map((r) => r.reference));
  }

  /**
   * Admission d'un corps sous référence provisoire (statut « non identifié »),
   * première étape de sa chaîne de garde — reçu par le site, signé par qui l'acte.
   */
  admitBody(
    mid: string,
    input: Omit<MortuaryRecord, "id" | "mid" | "status" | "samples" | "admittedAt" | "updatedAt" | "reference"> & { reference?: string; samples?: DviSample[] },
    by = "—",
  ): MortuaryRecord {
    const site = this.findMorgue(mid);
    const now = new Date().toISOString();
    const reference = input.reference?.trim() || (site ? this.nextReference(site) : `${mid}-${now.slice(0, 4)}-001`);
    const rec: MortuaryRecord = {
      ...input,
      reference,
      id: this.nextRecordId(),
      mid,
      // Un nom connu à l'admission : l'identification est « en cours », pas confirmée.
      status: displayName(input) ? "in_progress" : "unidentified",
      samples: input.samples ?? [],
      origin: input.origin ?? { kind: "field", label: input.foundAt ?? "" },
      custody: [custodyEvent("received", by, { to: site?.nom ?? mid }, now)],
      admittedAt: now,
      updatedAt: now,
    };
    this.mortuaryRecords.push(rec);
    this.persist();
    return rec;
  }

  /** Le registre de TOUS les sites (service morgue), du plus récent au plus ancien, par incident au besoin. */
  listMortuaryRegistry(incidentId?: string): MortuaryRecord[] {
    return this.mortuaryRecords
      .filter((r) => !incidentId || r.incidentId === incidentId)
      .slice()
      .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  }

  /**
   * Un mort part vers une morgue (ADR 0070) : d'un hôpital, d'un hôpital de
   * campagne ou d'un point de tri. Son dossier naît là-bas, « réception à
   * confirmer ». Rattaché à une opération, il compte dans son bilan : la
   * personne déjà nommée devient un décès, sinon elle y est ajoutée.
   */
  declareDeath(origin: BodyOrigin, input: DeathInput, by: string): { record?: MortuaryRecord; victim?: IncidentVictim; error?: string; missing?: "morgue" | "incident" | "victim" } {
    const site = this.findMorgue(input.mid);
    if (!site) return { missing: "morgue" };
    const inc = input.incidentId ? this.findIncident(input.incidentId) : undefined;
    if (input.incidentId && !inc) return { missing: "incident" };
    const known = inc && this.knownVictim(inc.id, input);
    if (input.victimId && !known) return { missing: "victim" };
    if (known?.recordId) return { error: `${known.id} est déjà affecté à une morgue (${known.morgueId}).` };
    const refusal = this.refusesBody(site, input.reference);
    if (refusal) return { error: refusal };
    const person = { ...identityOf(known), ...identityOf(input) };
    const victim = inc && this.recordDeath(inc, known, { ...person, military: input.military, note: input.note, deathAt: input.deathAt }, by);
    const record = this.openBody(site, origin, { ...input, ...person, ageRange: input.ageRange, deathAt: victim?.deathAt ?? input.deathAt }, victim, by);
    this.persist();
    return { record, victim };
  }

  /** La personne du bilan que ce décès concerne : celle qu'on a choisie, ou celle qui porte la même CNI. */
  private knownVictim(incidentId: string, input: Pick<DeathInput, "victimId" | "cni">): IncidentVictim | undefined {
    const here = this.victims.filter((v) => v.incidentId === incidentId);
    if (input.victimId) return here.find((v) => v.id === input.victimId);
    const cni = input.cni?.trim().toUpperCase();
    return cni ? here.find((v) => v.cni?.trim().toUpperCase() === cni) : undefined;
  }

  /** Le blessé, le disparu ou l'inconnu devient un décès du bilan. */
  private recordDeath(inc: Incident, known: IncidentVictim | undefined, input: PersonIdentity & { military?: boolean; note?: string; deathAt?: string }, by: string): IncidentVictim {
    const v = known ?? this.newVictim(inc.id, { ...input, kind: "dead" }, by);
    if (known) {
      Object.assign(known, identityOf(input), { kind: "dead", by, updatedAt: new Date().toISOString() });
      if (input.deathAt) known.deathAt = input.deathAt;
      if (input.note?.trim()) known.note = input.note.trim();
      if (input.military) known.military = true;
    } else this.victims.push(v);
    this.reconcileCasualties(inc);
    return v;
  }

  private refusesBody(site: MorgueSite, reference?: string): string | null {
    const wanted = reference?.trim();
    if (wanted && this.mortuaryRecords.some((r) => r.reference === wanted)) return `Référence ${wanted} déjà attribuée.`;
    return checkCapacity(site, this.mortuaryRecords);
  }

  /** Ouvre le dossier d'un corps annoncé, avec ses deux premières étapes de garde : le lieu qu'il quitte, puis le transfert. */
  private openBody(
    site: MorgueSite,
    origin: BodyOrigin,
    input: PersonIdentity & { reference?: string; incidentId?: string; identifiedAs?: string; ageRange?: string; note?: string; deathAt?: string },
    victim: IncidentVictim | undefined,
    by: string,
  ): MortuaryRecord {
    const now = new Date().toISOString();
    const name = input.identifiedAs?.trim() || displayName(input);
    const from = origin.label;
    const rec: MortuaryRecord = {
      id: this.nextRecordId(),
      mid: site.id,
      reference: input.reference?.trim() || this.nextReference(site),
      incidentId: input.incidentId || undefined,
      foundAt: from,
      ...identityOf(input),
      sex: input.sex ?? "unknown",
      ageRange: input.ageRange?.trim() || undefined,
      deathAt: input.deathAt || undefined,
      // Le nom donné reste à valider : la morgue le confirme, une autorité le signe (réponse 72).
      status: name ? "in_progress" : "unidentified",
      samples: [],
      identifiedAs: input.identifiedAs?.trim() || (origin.kind === "field" ? undefined : name),
      origin,
      custody: [
        custodyEvent(origin.kind === "field" ? "recovered" : "hospital", by, { to: from, note: input.note }, now),
        custodyEvent("transferred", by, { from, to: site.nom }, now),
      ],
      pendingReceipt: true,
      ...(victim ? { victimId: victim.id } : {}),
      admittedAt: now,
      updatedAt: now,
    };
    this.mortuaryRecords.push(rec);
    if (victim) this.entrust(victim, rec, by, now);
    return rec;
  }

  /** Le décédé a son dossier, et la morgue qui le reçoit sert désormais l'opération. */
  private entrust(v: IncidentVictim, rec: MortuaryRecord, by: string, now: string): void {
    Object.assign(v, { morgueId: rec.mid, recordId: rec.id, updatedAt: now, by });
    const inc = this.findIncident(v.incidentId);
    if (!inc) return;
    touched(inc);
    const resp = (inc.responders ??= { units: [], hospitals: [] });
    if (!(resp.morgues ??= []).includes(rec.mid)) resp.morgues.push(rec.mid);
  }

  /** Le site confirme qu'il a le corps : la réception clôt le transfert. */
  receiveBody(mid: string, rid: string, by: string): { record?: MortuaryRecord; error?: string; missing?: boolean } {
    const rec = this.mortuaryRecords.find((r) => r.id === rid && r.mid === mid);
    const site = this.findMorgue(mid);
    if (!rec || !site) return { missing: true };
    const error = checkReceive(rec);
    if (error) return { error };
    rec.pendingReceipt = false;
    rec.custody = [...(rec.custody ?? []), custodyEvent("received", by, { to: site.nom })];
    rec.updatedAt = new Date().toISOString();
    touched(rec);
    this.persist();
    return { record: rec };
  }

  /** Le corps part vers un autre site (morgue mobile → institut, par exemple) ; réception à confirmer là-bas. */
  transferBody(mid: string, rid: string, toMid: string, by: string, note?: string): { record?: MortuaryRecord; error?: string; missing?: boolean } {
    const rec = this.mortuaryRecords.find((r) => r.id === rid && r.mid === mid);
    const from = this.findMorgue(mid);
    if (!rec || !from) return { missing: true };
    const to = this.findMorgue(toMid);
    const error = checkTransfer(rec, from, to) ?? (to ? checkCapacity(to, this.mortuaryRecords) : null);
    if (error || !to) return { error: error ?? "Site de destination introuvable." };
    rec.mid = to.id;
    rec.pendingReceipt = true;
    rec.custody = [...(rec.custody ?? []), custodyEvent("transferred", by, { from: from.nom, to: to.nom, note })];
    rec.updatedAt = new Date().toISOString();
    touched(rec);
    this.persist();
    return { record: rec };
  }

  // --- bilan des victimes d'un incident -----------------------------------------------
  // Les compteurs disent COMBIEN ; les victimes nommées disent QUI. Un décédé
  // affecté à une morgue y ouvre son dossier — la préliminaire du terrain part
  // avec lui, la morgue confirme.

  findIncident(id: string): Incident | undefined {
    return this.incidents.find((i) => i.id === id);
  }

  listVictims(incidentId: string): IncidentVictim[] {
    return this.victims.filter((v) => v.incidentId === incidentId);
  }

  private nextVictimId(): string {
    const n = Math.max(0, ...this.victims.map((v) => parseInt(v.id.replace(/\D/g, ""), 10) || 0)) + 1;
    return `VIC-${n}`;
  }

  /**
   * Les compteurs lus = max(déclaré, victimes nommées, comptées au tri) par nature, RECALCULÉ
   * depuis le chiffre déclaré à chaque changement : reclasser ou retirer une
   * victime nommée fait redescendre ce qu'elle avait fait monter.
   */
  private reconcileCasualties(inc: Incident): void {
    touched(inc);
    this.readToll(inc);
  }

  /** Le même calcul sans toucher au marqueur de démonstration : le tri qui compte n'est pas une saisie sur la fiche. */
  private readToll(inc: Incident): void {
    const named = this.victims.filter((v) => v.incidentId === inc.id);
    const civils = named.filter((v) => !v.military);
    const soldiers = named.filter((v) => v.military);
    const { civil, military } = this.triaged.get(inc.id) ?? {};
    const count = (list: IncidentVictim[], k: VictimKind) => list.filter((v) => v.kind === k).length;
    const floor = (base: MilitaryLosses, list: IncidentVictim[], seen: Triaged["civil"] | undefined): MilitaryLosses => ({
      dead: Math.max(base.dead, count(list, "dead"), seen?.dead ?? 0),
      injured: Math.max(base.injured, count(list, "injured"), seen?.wounded ?? 0),
      missing: Math.max(base.missing, count(list, "missing")),
    });
    // Un militaire nommé sur un incident sans bilan n'en fait pas un bilan à zéro : personne n'a dit « aucune victime ».
    if (inc.casualties || civils.length > 0 || (civil && civil.dead + civil.wounded > 0)) {
      const c = inc.casualties ?? { dead: 0, injured: 0, missing: 0 };
      const base = (inc.declaredCasualties ??= { dead: c.dead, injured: c.injured, missing: c.missing });
      // Un infecté ou un contaminé passé par le tri est déjà dans son propre compteur.
      const apart = (c.infected ?? 0) + (c.contaminated ?? 0);
      inc.casualties = { ...c, ...floor(base, civils, civil && { dead: civil.dead, wounded: civil.wounded - apart }) };
    }
    if (inc.declaredMilitary || soldiers.length > 0 || (military && military.dead + military.wounded > 0)) {
      const base = (inc.declaredMilitary ??= { dead: 0, injured: 0, missing: 0 });
      inc.militaryLosses = floor(base, soldiers, military);
    }
  }

  /** Les dossiers mortuaires de militaires : ceux dont la victime l'est. Un compte civil ne les lit que dans SA morgue. */
  militaryRecordIds(): ReadonlySet<string> {
    return new Set(this.victims.flatMap((v) => (v.military && v.recordId ? [v.recordId] : [])));
  }

  addVictim(
    incidentId: string,
    input: PersonIdentity & { kind: VictimKind; military?: boolean; note?: string; deathAt?: string; hospitalId?: string; lastSeen?: string },
    by: string,
  ): IncidentVictim | undefined {
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!inc) return undefined;
    const v = this.newVictim(incidentId, input, by);
    this.victims.push(v);
    this.reconcileCasualties(inc);
    this.persist();
    return v;
  }

  private newVictim(
    incidentId: string,
    input: PersonIdentity & { kind: VictimKind; military?: boolean; note?: string; deathAt?: string; hospitalId?: string; lastSeen?: string },
    by: string,
  ): IncidentVictim {
    const now = new Date().toISOString();
    return {
      id: this.nextVictimId(),
      incidentId,
      kind: input.kind,
      ...(input.military ? { military: true as const } : {}),
      lastName: input.lastName?.trim() || undefined,
      firstName: input.firstName?.trim() || undefined,
      cni: input.cni?.trim() || undefined,
      sex: input.sex ?? "unknown",
      age: input.age,
      note: input.note?.trim() || undefined,
      deathAt: input.kind === "dead" ? input.deathAt || undefined : undefined,
      hospitalId: input.kind === "injured" ? input.hospitalId || undefined : undefined,
      lastSeen: input.kind === "missing" ? input.lastSeen?.trim() || undefined : undefined,
      createdAt: now,
      updatedAt: now,
      by,
    };
  }

  updateVictim(
    incidentId: string,
    vid: string,
    changes: Partial<PersonIdentity & { kind: VictimKind; military: boolean; note: string; deathAt: string; hospitalId: string; lastSeen: string }>,
    by: string,
  ): { victim?: IncidentVictim; error?: string; missing?: boolean } {
    const v = this.victims.find((x) => x.id === vid && x.incidentId === incidentId);
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!v || !inc) return { missing: true };
    const { military, ...patch } = changes;
    if (patch.kind && patch.kind !== v.kind && v.recordId) return { error: `${v.id} est affecté à une morgue : sa nature ne change plus.` };
    for (const [k, val] of Object.entries(patch)) {
      if (val !== undefined) (v as unknown as Record<string, unknown>)[k] = typeof val === "string" ? val.trim() || undefined : val;
    }
    if (military) v.military = true;
    else if (military === false) delete v.military;
    v.updatedAt = new Date().toISOString();
    v.by = by;
    // La préliminaire suit jusqu'à la morgue tant qu'elle n'a pas confirmé.
    const rec = v.recordId ? this.mortuaryRecords.find((r) => r.id === v.recordId) : undefined;
    if (rec && rec.status !== "identified" && rec.status !== "released") {
      rec.lastName = v.lastName;
      rec.firstName = v.firstName;
      rec.cni = v.cni;
      rec.sex = v.sex;
      rec.age = v.age;
      rec.deathAt ??= v.deathAt;
      rec.updatedAt = v.updatedAt;
      touched(rec);
    }
    this.reconcileCasualties(inc);
    this.persist();
    return { victim: v };
  }

  removeVictim(incidentId: string, vid: string): { ok?: true; error?: string; missing?: boolean } {
    const i = this.victims.findIndex((x) => x.id === vid && x.incidentId === incidentId);
    if (i < 0) return { missing: true };
    if (this.victims[i].recordId) return { error: `${vid} est affecté à une morgue : le dossier existe là-bas, la victime ne s'efface plus.` };
    const [v] = this.victims.splice(i, 1);
    const inc = this.incidents.find((x) => x.id === v.incidentId);
    if (inc) this.reconcileCasualties(inc);
    this.persist();
    return { ok: true };
  }

  /**
   * Affecte un décédé à une morgue : son dossier s'ouvre là-bas avec la
   * préliminaire du terrain, réception à confirmer, deux premières étapes de
   * garde (relevé sur le terrain, transfert). La morgue confirme ensuite
   * l'identité — c'est elle qui « identifie ».
   */
  assignVictimMorgue(incidentId: string, vid: string, mid: string, by: string): { victim?: IncidentVictim; record?: MortuaryRecord; error?: string; missing?: boolean } {
    const v = this.victims.find((x) => x.id === vid && x.incidentId === incidentId);
    const inc = this.incidents.find((i) => i.id === incidentId);
    if (!v || !inc) return { missing: true };
    if (v.kind !== "dead") return { error: `${vid} n'est pas un décédé.` };
    if (v.recordId) return { error: `${vid} est déjà affecté à une morgue (${v.morgueId}).` };
    const site = this.findMorgue(mid);
    if (!site) return { error: `Site mortuaire introuvable : ${mid}.` };
    const refusal = this.refusesBody(site);
    if (refusal) return { error: refusal };
    const record = this.openBody(site, { kind: "field", label: inc.adresse?.trim() || inc.titre }, { ...identityOf(v), incidentId, deathAt: v.deathAt, note: v.note }, v, by);
    this.persist();
    return { victim: v, record };
  }

  /** Un site mortuaire fixe de plus — de ville ou régional, rattaché à un établissement, à sa position. */
  createMorgue(input: { nom: string; type: MorgueType; level?: "regional" | "city"; region: string; province?: string; ville: string; hospitalId?: string; capacity: number; staff?: number; ll?: [number, number]; lead?: EntityLead; side?: Side }): { site?: MorgueSite; error?: string } {
    const hospital = input.hospitalId ? this.hospitals.find((h) => h.id === input.hospitalId) : undefined;
    if (input.hospitalId && !hospital) return { error: `Établissement introuvable : ${input.hospitalId}.` };
    let n = this.morgues.filter((m) => m.kind !== "mobile").length + 1;
    while (this.morgues.some((m) => m.id === `M${n}`) || this.retired.has(`M${n}`)) n++;
    // Le code des références : trois lettres de la ville, sans accents, uniques.
    const base = input.ville.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3).padEnd(3, "X");
    let code = base;
    let k = 2;
    while (this.morgues.some((m) => m.code === code)) code = `${base}${k++}`;
    const m: MorgueSite = {
      id: `M${n}`,
      nom: input.nom.trim(),
      ville: input.ville.trim(),
      region: input.region.trim(),
      province: input.province?.trim() || undefined,
      level: input.level ?? "city",
      type: input.type,
      hospitalId: hospital?.id,
      capacity: input.capacity,
      staff: input.staff ?? 0,
      statut: "op",
      kind: "fixed",
      code,
      ll: input.ll ?? hospital?.ll,
      ...(input.side ? { side: input.side } : {}),
      ...(input.lead ? { lead: input.lead } : {}),
    };
    this.morgues.push(m);
    this.persist();
    return { site: this.morgueView(m) };
  }

  /** Une morgue mobile part sur le terrain : un site de plus, à sa position, pour un incident. */
  deployMobileMorgue(input: { nom: string; type?: MorgueType; capacity: number; staff?: number; ll: [number, number]; site: string; incidentId?: string; side?: Side; hospitalId?: string; lead?: EntityLead }, by: string): MorgueSite {
    let n = this.morgues.filter((m) => m.kind === "mobile").length + 1;
    while (this.morgues.some((m) => m.id === `MM${n}`)) n++;
    const m: MorgueSite = {
      id: `MM${n}`,
      nom: input.nom.trim(),
      ville: input.site.trim(),
      capacity: input.capacity,
      staff: input.staff ?? 0,
      statut: "op",
      kind: "mobile",
      type: input.type ?? "truck",
      code: `MM${n}`,
      ll: input.ll,
      deployment: { site: input.site.trim(), ll: input.ll, incidentId: input.incidentId || undefined, at: new Date().toISOString(), by },
      ...(input.side ? { side: input.side } : {}),
      ...(input.hospitalId ? { hospitalId: input.hospitalId } : {}),
      ...(input.lead ? { lead: input.lead } : {}),
    };
    this.morgues.push(m);
    this.persist();
    return this.morgueView(m);
  }

  /** Une morgue mobile se replie : fermée, plus déployée ; ses dossiers restent, à transférer. */
  recallMorgue(id: string): { site?: MorgueSite; error?: string; missing?: boolean } {
    const m = this.findMorgue(id);
    if (!m) return { missing: true };
    if (m.kind !== "mobile") return { error: "Seule une morgue mobile se replie." };
    const presents = this.mortuaryRecords.filter((r) => r.mid === id && r.status !== "released").length;
    if (presents > 0) return { error: `${presents} corps encore présents : transférez-les avant de replier l'unité.` };
    m.statut = "closed";
    m.deployment = null;
    touched(m);
    this.persist();
    return { site: this.morgueView(m) };
  }

  /**
   * Fait évoluer un dossier. Les invariants du parcours DVI sont vérifiés par
   * `dvi.rules` ; une violation renvoie le message métier, jamais une exception
   * HTTP (la traduction est faite par le contrôleur).
   */
  updateMortuaryRecord(
    mid: string,
    rid: string,
    patch: Partial<Omit<MortuaryRecord, "id" | "mid" | "admittedAt" | "updatedAt">>,
    by = "—",
  ): { record?: MortuaryRecord; error?: string; missing?: boolean } {
    const rec = this.mortuaryRecords.find((r) => r.id === rid && r.mid === mid);
    if (!rec) return { missing: true };
    // Nom et prénom saisis à la morgue composent l'identité confirmée que la règle DVI attend.
    const nom = displayName({ lastName: patch.lastName ?? rec.lastName, firstName: patch.firstName ?? rec.firstName });
    if (nom && patch.identifiedAs === undefined && (patch.lastName !== undefined || patch.firstName !== undefined)) patch = { ...patch, identifiedAs: nom };
    const error = checkRecordUpdate(rec, patch, { mobile: this.findMorgue(mid)?.kind === "mobile" });
    if (error) return { error };
    // Une validation est datée et porte le nom de qui la fait, même si l'écran ne les envoie pas.
    if (patch.status === "identified" && rec.status !== "identified") {
      patch = { ...patch, identifiedBy: patch.identifiedBy?.trim() || rec.identifiedBy || by, identifiedAt: patch.identifiedAt || rec.identifiedAt || new Date().toISOString() };
    }
    // Traçabilité : ce qui change vraiment, avant → après, signé. Une clé
    // fournie à l'identique ne fait pas une modification ; un patch qui ne
    // change rien ne laisse aucune trace — et ne change pas `updatedAt`.
    const cible = rec as unknown as Record<string, unknown>;
    const change: RecordChange = { at: new Date().toISOString(), by, fields: [], before: {}, after: {} };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) continue;
      const avant = cible[k];
      if (JSON.stringify(avant ?? null) === JSON.stringify(v ?? null)) continue;
      change.fields.push(k);
      if (avant !== undefined) change.before[k] = avant;
      change.after[k] = v;
      cible[k] = v;
    }
    if (change.fields.length === 0) return { record: rec };
    rec.history = [...(rec.history ?? []), change];
    touched(rec);
    // La restitution est la dernière étape de la chaîne de garde : datée, signée, à qui.
    if (patch.status === "released") rec.custody = [...(rec.custody ?? []), custodyEvent("released", by, { to: rec.releasedTo })];
    rec.updatedAt = change.at;
    this.persist();
    return { record: rec };
  }

  // --- parc d'équipement ----------------------------------------------------
  // Le « parc » d'une unité est l'ensemble de ses équipements. La route porte
  // l'identifiant d'UNITÉ (et non celui de l'article) pour que le ScopeGuard
  // puisse cantonner sans connaître la ressource — même schéma que les services
  // de soins d'un hôpital.

  listEquipment(unitId?: string): EquipItem[] {
    return unitId ? this.equipment.filter((e) => e.unitId === unitId) : this.equipment;
  }

  /** Un article, quel que soit son parc. */
  findEquipment(eid: string): EquipItem | undefined {
    return this.equipment.find((x) => x.id === eid);
  }

  private readonly equipmentObservers: ((change: EquipmentChange) => void)[] = [];

  /**
   * S'inscrit aux changements faits par la gestion des parcs. Un observateur
   * qui échoue est journalisé : il ne défait pas le geste.
   */
  observeEquipment(fn: (change: EquipmentChange) => void): void {
    this.equipmentObservers.push(fn);
  }

  private notifyEquipment(change: EquipmentChange): void {
    for (const fn of this.equipmentObservers) {
      try {
        fn(change);
      } catch (e) {
        this.log.error(`Suivi du parc impossible (${change.kind} ${change.item.id}) : ${(e as Error).message}`);
      }
    }
  }

  private nextEquipmentId(): string {
    const n = Math.max(0, ...this.equipment.map((e) => parseInt(e.id.replace(/\D/g, ""), 10) || 0)) + 1;
    return `EQ-${n}`;
  }

  /** Ajoute un article au parc d'une unité (id séquentiel EQ-<n>). `by` : le compte qui l'ajoute. */
  addEquipment(unitId: string, unitLabel: string, input: Omit<EquipItem, "id" | "unit" | "unitId">, by = "système"): EquipItem {
    const item: EquipItem = { ...input, id: this.nextEquipmentId(), unit: unitLabel, unitId };
    this.equipment.push(item);
    this.persist();
    this.notifyEquipment({ kind: "created", item: { ...item }, by });
    return item;
  }

  /** Mise à jour d'un article — restreinte au parc de l'unité `unitId`. `by` : le compte qui la fait. */
  updateEquipment(unitId: string, eid: string, patch: Partial<Omit<EquipItem, "id" | "unit" | "unitId">>, by = "système"): EquipItem | undefined {
    const e = this.equipment.find((x) => x.id === eid && x.unitId === unitId);
    if (!e) return undefined;
    const before = e.stock;
    for (const [k, v] of Object.entries(patch)) {
      if (v !== undefined) (e as unknown as Record<string, unknown>)[k] = v;
    }
    touched(e);
    this.persist();
    if (e.stock !== before) this.notifyEquipment({ kind: "stock", item: { ...e }, before, by });
    return e;
  }

  /** Sort un article du parc — restreint au parc de l'unité `unitId`. `by` : le compte qui le retire. */
  removeEquipment(unitId: string, eid: string, by = "système"): boolean {
    const i = this.equipment.findIndex((x) => x.id === eid && x.unitId === unitId);
    if (i < 0) return false;
    const [item] = this.equipment.splice(i, 1);
    this.persist();
    this.notifyEquipment({ kind: "removed", item: { ...item }, by });
    return true;
  }

  /**
   * Fait varier le stock d'un article (mouvement de stock). Ne prévient pas
   * les observateurs : c'est le journal des mouvements qui l'appelle. Rend le
   * stock après le mouvement, ou `undefined` si l'article n'existe pas.
   */
  shiftEquipmentStock(eid: string, delta: number): number | undefined {
    const e = this.equipment.find((x) => x.id === eid);
    if (!e) return undefined;
    e.stock = Math.max(0, e.stock + delta);
    touched(e);
    this.persist();
    return e.stock;
  }

  /**
   * Un parc reçoit `qty` exemplaires d'un article (transfert depuis un autre
   * parc) : ils rejoignent l'article de même désignation s'il en a un, sinon un
   * nouvel article est créé (seuil 0, même catégorie et même état). Rend
   * l'article qui les a reçus, ou `undefined` si l'unité n'existe pas.
   */
  receiveEquipment(unitId: string, model: Pick<EquipItem, "desig" | "cat" | "cond">, qty: number): EquipItem | undefined {
    const unit = this.findUnit(unitId);
    if (!unit) return undefined;
    const key = model.desig.trim().toLocaleLowerCase("fr");
    let e = this.equipment.find((x) => x.unitId === unitId && x.desig.trim().toLocaleLowerCase("fr") === key);
    if (e) {
      e.stock += qty;
      touched(e);
    } else {
      e = { id: this.nextEquipmentId(), desig: model.desig, cat: model.cat, unit: unit.nom, unitId, stock: qty, threshold: 0, cond: model.cond };
      this.equipment.push(e);
    }
    this.persist();
    return e;
  }

  /** Les dernières lignes du fil que ce lecteur peut lire (`feedReach`). */
  listFeed(reads: (line: FeedItem) => boolean = () => true): FeedItem[] {
    return this.feed.filter(reads).slice(0, FEED_MAX);
  }

  /**
   * Le fil d'UNE opération. Filtrer les dernières lignes du poste de
   * commandement vidait celui d'un incident dès que d'autres événements
   * arrivaient ailleurs.
   */
  listIncidentFeed(incidentId: string, max: number, reads: (line: FeedItem) => boolean = () => true): FeedItem[] {
    return this.feed.filter((f) => f.incidentId === incidentId && reads(f)).slice(0, max);
  }

  // --- données de référence (géographie) ------------------------------------

  // Les 75 provinces/préfectures du Royaume, coordonnées SVG dérivées des
  // coordonnées géographiques (transformation partagée avec le frontend).
  private readonly provinces: Province[] = PROVINCES_MA.map((p) => ({ ...p, ...llToSvg(p.ll) }));

  reference(): Reference {
    return { provinces: this.provinces, cities: CITIES_MA };
  }

  // --- statistiques de commandement (tableau de bord national) -------------

  stats() {
    return computeStats(this.snapshot());
  }

  /** L'instantané que lisent les calculs purs (domain.analytics.ts). */
  private snapshot(): DomainSnapshot {
    return { incidents: this.incidents, units: this.units, hospitals: this.hospitals, equipment: this.equipment };
  }

  /**
   * Ce que lit l'analytique de la station (`modules/analytics`) : incidents,
   * unités, hôpitaux et équipements, en lecture seule.
   */
  analyticsFacts(): Readonly<DomainSnapshot> {
    return this.snapshot();
  }
}
