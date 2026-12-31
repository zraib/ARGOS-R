// ============================================================================
// lib/store/slices/domain.ts — état serveur du domaine (incidents, unités, hôpitaux, fil, catalogue) et ses actions
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { MorgueSite } from "@/lib/types";
import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import type {
  City,
  DashStats,
  DeployableAccount,
  FeedItem,
  FieldHospital,
  Hospital,
  Incident,
  IncidentPost,
  IncidentTypeDef,
  PostKind,
  Province,
  Responsible,
  SubIncidentCatalog,
  Unit,
} from "@/lib/types";
import { FEED_POOL } from "@/lib/data/seed";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead, type Permissions } from "@/lib/permissions";
import type { TransportMovement } from "@/lib/transport";
import { EMPTY_CATALOG, type Analytics, type Catalog, Shelter } from "@/lib/data/modules";
import { throttledReload } from "@/lib/realtime/throttle";
import { messageOf } from "@/lib/store/slices/roster";
import { tpl } from "@/lib/i18n/format";
import type { MeansKind } from "@/lib/sides";
import type { Engagement } from "@/lib/store/shared";

export interface DomainSlice {
  // --- domaine (état serveur, chargé depuis l'API) ---
  incidents: Incident[];
  units: Unit[];
  hospitals: Hospital[];
  fieldHosps: FieldHospital[];
  feed: FeedItem[];
  /** catalogue des modules opérationnels (moyens, personnel, bons, abris, rapports) depuis l'API */
  catalog: Catalog;
  /**
   * Analytique de la station (API /analytics) : délais d'intervention et
   * d'évacuation, tendance, utilisation, saturation, issues du triage.
   * `null` tant qu'elle n'est pas lue, ou pour un rôle qui ne la lit pas.
   */
  analytics: Analytics | null;
  /** Relit la seule analytique (une fiche de triage a bougé). */
  reloadAnalytics: () => void;
  /** true une fois le domaine chargé depuis l'API (au moins une fois) */
  domainLoaded: boolean;
  /** Vide les données opérationnelles (déconnexion) : voir `emptyDomainData`. */
  resetDomain: () => void;
  /** Catalogue paramétrable des types d'incident (API /incident-types) */
  incidentTypes: IncidentTypeDef[];
  subCatalog: SubIncidentCatalog;
  /** Statistiques de commandement (API /dashboard/stats) */
  dashStats: DashStats | null;
  tick: number;
  /** Qui tient quoi (titulaires d'entités, postes déployés) — chargé avec le domaine. */
  responsables: Responsible[];
  loadResponsables: () => Promise<void>;
  // --- postes d'opération sur la carte (lot #12) ---
  /** Postes des opérations visibles par le compte — l'API a déjà filtré. */
  posts: IncidentPost[];
  /** Abris connus — pour poser un poste d'abri et nommer le poste sur la carte. */
  shelters: Shelter[];
  /** Sites mortuaires (fixes et mobiles) — carte, Hospinet, service morgue ; vides pour qui n'a pas `morgue:view`. */
  morgues: MorgueSite[];
  reloadMorgues: () => Promise<void>;
  /** Comptes déployables (PC, cellules) et l'opération qu'ils servent — la boîte à outils du mode édition. */
  deployable: DeployableAccount[];
  loadDeployable: () => Promise<void>;
  loadPosts: () => Promise<void>;
  createPost: (incidentId: string, body: { kind: PostKind; ll: [number, number]; label?: string; entityId?: string; matricule?: string }) => Promise<void>;
  /** Déplace un poste ; rend faux si le serveur a refusé — le poste est alors relu à sa place. */
  movePost: (id: string, ll: [number, number]) => Promise<boolean>;
  deletePost: (id: string) => Promise<void>;
  // --- données de référence (depuis l'API) ---
  provinces: Province[];
  cities: City[];
  /** Les mouvements de transport que le compte voit (carte, assistant) ; le tableau complet est dans la tranche `transport`. */
  movements: TransportMovement[];
  /** Charge les entités de domaine depuis l'API (incidents, unités, hôpitaux, fil). */
  /**
   * `ai: false` : sans relire les prévisions (risques, situation) — quand la
   * cause du rechargement ne les change pas (poste déplacé).
   * Les relire ne coûte qu'une lecture : le serveur les calcule une fois pour
   * tous les postes.
   */
  loadDomain: (opts?: { ai?: boolean }) => Promise<void>;
  addIncident: (inc: Incident) => void;
  /** Partage (ou cache) des moyens militaires aux civils d'un incident ; `false` si l'un d'eux n'a pas été enregistré. */
  setMeansShared: (incidentId: string, items: readonly { kind: MeansKind; id: string }[], shared: boolean) => Promise<boolean>;
  /** Mise à jour locale optimiste d'un hôpital (services, capacités…) */
  patchHospital: (id: string, patch: Partial<Hospital>) => void;
  /**
   * Engage une unité : émet une mission « ordre » (ADR 0007). Rend `true` si
   * l'API l'a acceptée ; l'engagement affiché est celui que relit `/missions`.
   */
  engageUnit: (unitId: string, incidentId: string, reason: string, etaMin?: number) => Promise<boolean>;
  simTick: () => void;
}

/**
 * Permission que le serveur exige pour chaque lecture de `loadDomain` (`null` :
 * route ouverte à tout compte connecté). Une lecture que le rôle actif ne
 * détient pas n'est pas envoyée. Le test `domain-reads.spec.ts` de l'API tient
 * cette table en accord avec les routes.
 */
export const DOMAIN_READS = {
  incidents: "incidents:view",
  units: "teams:view",
  hospitals: "hospinet:view",
  fieldHosps: "hospinet:view",
  feed: "dashboard:view",
  movements: "dispatch:view",
  catalog: null,
  comms: "comms:view",
  reference: null,
  incidentTypes: "incidents:view",
  dashStats: "dashboard:view",
  subCatalog: "subincidents:view",
  responsables: "comms:view",
  notices: "comms:view",
  posts: "map:view",
  shelters: "shelters:view",
  morgues: "morgue:view",
  analytics: "analytics:view",
} as const;

/**
 * Issue d'une lecture du domaine : le corps rendu par le serveur (typé par le
 * contrat OpenAPI), un échec (serveur injoignable, refus), ou une lecture
 * fermée au rôle actif — celle-là n'est pas partie.
 */
type Lecture<T> = { etat: "lue"; corps: T } | { etat: "echec" } | { etat: "fermee" };

async function lire<T>(
  perms: Permissions,
  cle: keyof typeof DOMAIN_READS,
  appel: () => Promise<{ data?: T }>,
): Promise<Lecture<T>> {
  const permission = DOMAIN_READS[cle];
  if (permission !== null && !mayRead(perms, permission)) return { etat: "fermee" };
  try {
    const { data } = await appel();
    return data === undefined ? { etat: "echec" } : { etat: "lue", corps: data };
  } catch {
    return { etat: "echec" };
  }
}

/**
 * Ce que l'état retient d'une lecture : le corps du serveur ; `vide` pour une
 * lecture fermée au rôle actif — ce qu'un autre rôle de la même session avait
 * chargé ne reste pas à l'écran ; la valeur en place quand la lecture a échoué.
 */
function retenir<T extends V, V>(lecture: Lecture<T>, enPlace: V, vide: V): V {
  if (lecture.etat === "lue") return lecture.corps;
  return lecture.etat === "fermee" ? vide : enPlace;
}

/**
 * Données opérationnelles d'un compte, vides. Une déconnexion les remet à ce
 * point : le compte suivant, dans le même onglet, ne voit pas une seconde les
 * chiffres ni le journal du précédent en attendant ses propres lectures.
 */
function emptyDomainData(): Pick<
  DomainSlice,
  | "incidents"
  | "units"
  | "hospitals"
  | "fieldHosps"
  | "feed"
  | "domainLoaded"
  | "dashStats"
  | "analytics"
  | "responsables"
  | "posts"
  | "shelters"
  | "morgues"
  | "deployable"
  | "movements"
> {
  return {
    incidents: [],
    units: [],
    hospitals: [],
    fieldHosps: [],
    feed: [],
    domainLoaded: false,
    dashStats: null,
    analytics: null,
    responsables: [],
    posts: [],
    shelters: [],
    morgues: [],
    deployable: [],
    movements: [],
  };
}

/** Relecture de l'analytique, regroupée par rafale (une seule fonction par onglet). */
let analyticsReload: (() => void) | null = null;

export const createDomainSlice: StateCreator<ArgosState, [], [], DomainSlice> = (set, get) => ({
  ...emptyDomainData(),
  resetDomain: () => {
    set(emptyDomainData());
    get().resetComms();
  },
  catalog: EMPTY_CATALOG,
  reloadAnalytics: () => {
    analyticsReload ??= throttledReload(async () => {
      try {
        const { data } = await api.getAnalytics();
        if (data) set({ analytics: data });
      } catch {
        /* flux indisponible : les chiffres précédents restent */
      }
    });
    analyticsReload();
  },
  incidentTypes: [],
  subCatalog: { types: [], byParent: {} },
  tick: 0,
  reloadMorgues: async () => {
    try {
      const res = await api.getMorgues();
      if (Array.isArray(res.data)) set({ morgues: res.data as unknown as MorgueSite[] });
    } catch {
      /* hors périmètre ou flux indisponible : la liste précédente reste */
    }
  },
  provinces: [],
  cities: [],
  // Charge le domaine depuis l'API. Les permissions du rôle actif (`/iam/me`)
  // disent quelles lectures envoyer : celles que le serveur refuserait ne
  // partent pas et leur état est vidé. Tant que les permissions sont inconnues,
  // tout est tenté et le serveur tranche.
  loadDomain: async (opts) => {
    const perms = await loadMyPermissions();
    const [
      incidents, units, hospitals, fieldHosps, feed, movements,
      catalog, comms, reference, incidentTypes, dashStats, subCatalog,
      responsables, notices, posts, shelters, morgues, analytics,
    ] = await Promise.all([
      lire(perms, "incidents", () => api.getIncidents()),
      lire(perms, "units", () => api.getUnits()),
      lire(perms, "hospitals", () => api.getHospitals()),
      lire(perms, "fieldHosps", () => api.getFieldHospitals()),
      lire(perms, "feed", () => api.getFeed()),
      lire(perms, "movements", () => api.getTransportMovements()),
      lire(perms, "catalog", () => api.getCatalog()),
      lire(perms, "comms", () => api.getComms()),
      lire(perms, "reference", () => api.getReference()),
      lire(perms, "incidentTypes", () => api.getIncidentTypes()),
      lire(perms, "dashStats", () => api.getDashboardStats()),
      lire(perms, "subCatalog", () => api.getSubIncidentTypes()),
      lire(perms, "responsables", () => api.getResponsables()),
      lire(perms, "notices", () => api.getNotices()),
      lire(perms, "posts", () => api.getPosts()),
      lire(perms, "shelters", () => api.getShelters()),
      lire(perms, "morgues", () => api.getMorgues()),
      lire(perms, "analytics", () => api.getAnalytics()),
    ]);
    const referenceBody = reference.etat === "lue" ? reference.corps : undefined;
    // Les mouvements de transport : la liste (carte, assistant) et le tableau
    // de l'écran de répartition suivent la même lecture.
    const transportBody = movements.etat === "lue" ? movements.corps : undefined;
    const transportFerme = movements.etat === "fermee";
    set((s) => ({
      // Décrits par le contrat : le type vient du serveur, sans conversion.
      incidents: retenir(incidents, s.incidents, []),
      units: retenir(units, s.units, []),
      hospitals: retenir(hospitals, s.hospitals, []),
      fieldHosps: retenir(fieldHosps, s.fieldHosps, []),
      feed: retenir(feed, s.feed, []),
      movements: transportFerme ? [] : transportBody?.movements ?? s.movements,
      transportBoard: transportFerme ? null : transportBody ?? s.transportBoard,
      posts: retenir(posts, s.posts, []),
      shelters: retenir(shelters, s.shelters, []),
      morgues: retenir(morgues, s.morgues, []),
      incidentTypes: retenir(incidentTypes, s.incidentTypes, []),
      dashStats: retenir(dashStats, s.dashStats, null),
      analytics: retenir(analytics, s.analytics, null),
      subCatalog: retenir(subCatalog, s.subCatalog, { types: [], byParent: {} }),
      responsables: retenir(responsables, s.responsables, []),
      rtNotices: retenir(notices, s.rtNotices, []),
      catalog: retenir(catalog, s.catalog, EMPTY_CATALOG),
      provinces: referenceBody?.provinces ?? s.provinces,
      cities: referenceBody?.cities ?? s.cities,
      domainLoaded: true,
    }));
    if (comms.etat !== "echec") {
      if (comms.etat === "lue") get().putComms(comms.corps);
      else get().resetComms();
    }
    // Prévisions (risques, situation) : calculées par le serveur, relues ici.
    if (opts?.ai !== false) void get().loadForecasts();
  },
  addIncident: (inc) => {
    set((s) => ({
      incidents: [inc, ...s.incidents],
      feed: [{ at: inc.createdAt, time: inc.time, incidentId: inc.id, c: "bg-danger-500", txt: `${inc.id} — ${inc.titre}` }, ...s.feed].slice(0, 8),
    }));
    // Recalcul IA prédictions
    get().recomputeRiskPredictions();
  },
  setMeansShared: async (incidentId, items, shared) => {
    let ok = true;
    // L'un après l'autre : chaque réponse porte la fiche entière, la dernière fait foi.
    for (const { kind, id } of items) {
      const res = await (shared ? api.shareMeans(incidentId, kind, id) : api.unshareMeans(incidentId, kind, id)).catch(() => null);
      const inc = res?.data;
      if (!inc) ok = false;
      else set((s) => ({ incidents: s.incidents.map((i) => (i.id === inc.id ? inc : i)) }));
    }
    return ok;
  },
  patchHospital: (id, patch) => {
    set((s) => ({
      hospitals: s.hospitals.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
    get().recomputeRiskPredictions();
  },
  loadPosts: async () => {
    const res = await api.getPosts();
    if (res.data) set({ posts: res.data });
  },
  loadDeployable: async () => {
    const res = await api.getDeployablePosts();
    if (res.data) set({ deployable: res.data });
  },
  createPost: async (incidentId, body) => {
    const res = await api.createPost(incidentId, body);
    if (res.error || !res.data) throw new Error(apiErrorMessage(res.error));
    // Poser un PC déploie son compte : les titulaires et les disponibilités
    // ont changé en même temps que les postes.
    await Promise.all([get().loadPosts(), get().loadResponsables(), get().loadDeployable()]);
  },
  // Optimiste : le marqueur reste où l'opérateur l'a lâché ; le signal temps
  // réel qui suit l'écriture relit la liste et confirme.
  movePost: async (id, ll) => {
    const post = get().posts.find((p) => p.id === id);
    if (!post) return false;
    set({ posts: get().posts.map((p) => (p.id === id ? { ...p, ll } : p)) });
    const ecrit = await api.updatePost(post.incidentId, id, { ll }).then((res) => !res.error, () => false);
    if (!ecrit) await get().loadPosts();
    return ecrit;
  },
  deletePost: async (id) => {
    const post = get().posts.find((p) => p.id === id);
    if (!post) return;
    const res = await api.deletePost(post.incidentId, id);
    if (res.error) throw new Error(apiErrorMessage(res.error));
    await get().loadPosts();
  },
  loadResponsables: async () => {
    const res = await api.getResponsables();
    if (res.data) set({ responsables: res.data as unknown as Responsible[] });
  },
  engageUnit: async (unitId, incidentId, reason, etaMin) => {
    const s = get();
    // Affichage immédiat, retiré si l'API refuse : la mission relue ensuite
    // sur `/missions` remplace cette ligne provisoire.
    const provisoire: Engagement = { id: `pending-${unitId}`, unitId, incidentId, reason, state: "issued", at: new Date().toISOString(), ...(etaMin !== undefined ? { etaMin } : {}) };
    set({ engagements: [provisoire, ...s.engagements.filter((e) => e.unitId !== unitId)] });

    // L'engagement OUVRE UNE BOUCLE côté serveur (ADR 0007, P1-b) : la mission
    // est la trace qui fait foi ; le fil et le canal de l'incident sont
    // alimentés par l'API, d'où l'absence de ligne de fil locale ici.
    const unit = s.units.find((u) => u.id === unitId);
    const res = await api
      .issueMission({
        incidentId,
        label: `${unit?.nom ?? unitId} — ${reason}`,
        to: { role: "resp_unit", entity: unitId },
        payload: { kind: "order", unitId, ...(etaMin !== undefined ? { etaMin: Math.round(etaMin) } : {}) },
      })
      .catch(() => null);
    if (!res || res.error) {
      // Émission refusée (droits, incident inconnu) : on le dit plutôt que de
      // laisser croire qu'un ordre est parti.
      set((st) => ({ engagements: st.engagements.filter((e) => e.id !== provisoire.id) }));
      get().showToast(messageOf(res?.error) ?? tpl(get().modulesDict.conduite.dispatch.order_failed, { unit: unit?.nom ?? unitId }));
      return false;
    }
    await get().loadMissions();
    void get().loadDomain();
    return true;
  },
  simTick: () =>
    set((s) => {
      let feed = s.feed;
      if (s.tick > 0 && s.tick % 6 === 0) {
        const item = FEED_POOL[Math.floor(s.tick / 6) % FEED_POOL.length];
        const d = new Date();
        const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        feed = [{ time, c: item.c, txt: item.txt }, ...s.feed].slice(0, 8);
      }
      return { tick: s.tick + 1, feed };
    }),
});

/** Le message d'un refus de l'API, tel que l'opérateur doit le lire ; sinon une phrase neutre. */
function apiErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message: unknown }).message;
    return Array.isArray(m) ? m.join(" · ") : String(m);
  }
  return "Refus de l'API";
}
