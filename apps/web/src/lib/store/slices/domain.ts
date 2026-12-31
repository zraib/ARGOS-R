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
  Channel,
  City,
  CommAttachment,
  CommCategory,
  CommMessage,
  DashStats,
  DeployableAccount,
  DirectoryEntry,
  FeedItem,
  FieldHospital,
  Hospital,
  Incident,
  IncidentPost,
  IncidentTypeDef,
  Mission,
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
import { tpl } from "@/lib/i18n/format";
import type { MeansKind } from "@/lib/sides";
import {
  CommMembers,
  EMPTY_MEMBERS,
  Engagement,
  } from "@/lib/store/shared";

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
  /**
   * Demandes de moyens OUVERTES, toutes entités confondues — la file
   * montante du répartiteur (lot P2-a). Distinctes de l'inbox : une demande
   * concerne la conduite dans son ensemble, pas une personne nommée.
   */
  resourceRequests: Mission[];
  // --- communications (depuis l'API) ---
  comCats: CommCategory[];
  comMsgs: Record<string, CommMessage[]>;
  comMembers: CommMembers;
  comSel: string;
  /** Qui tient quoi (titulaires d'entités, postes déployés) — chargé avec le domaine. */
  responsables: Responsible[];
  loadResponsables: () => Promise<void>;
  /**
   * Ouvre (ou retrouve) la conversation directe avec un compte et rend son
   * identifiant. Par défaut elle devient le canal affiché du centre de
   * communication ; `select: false` pour les fenêtres flottantes, qui ne
   * touchent pas à ce que l'écran de communication montre.
   */
  openDirect: (matricule: string, opts?: { select?: boolean }) => Promise<string>;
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
  comCollapsed: Record<string, boolean>;
  // --- données de référence (depuis l'API) ---
  provinces: Province[];
  cities: City[];
  /** Les mouvements de transport que le compte voit (carte, assistant) ; le tableau complet est dans la tranche `transport`. */
  movements: TransportMovement[];
  /** Charge les entités de domaine depuis l'API (incidents, unités, hôpitaux, fil). */
  /**
   * `ai: false` : sans relire les prévisions (risques, situation) — quand la
   * cause du rechargement ne les change pas (canal renommé, poste déplacé).
   * Les relire ne coûte qu'une lecture : le serveur les calcule une fois pour
   * tous les postes.
   */
  loadDomain: (opts?: { ai?: boolean }) => Promise<void>;
  addIncident: (inc: Incident) => void;
  /** Partage (ou cache) des moyens militaires aux civils d'un incident ; `false` si l'un d'eux n'a pas été enregistré. */
  setMeansShared: (incidentId: string, items: readonly { kind: MeansKind; id: string }[], shared: boolean) => Promise<boolean>;
  /** Mise à jour locale optimiste d'un hôpital (services, capacités…) */
  patchHospital: (id: string, patch: Partial<Hospital>) => void;
  selectChannel: (id: string) => void;
  /** Envoie dans le canal affiché, ou dans `channelId` (fenêtres flottantes) — avec, au besoin, une pièce déjà versée. */
  sendMessage: (txt: string, channelId?: string, attachment?: CommAttachment) => void;
  addCategory: (name: string) => void;
  /** Crée un canal texte, ou une salle vocale (`kind: "voice"`). */
  addChannel: (catId: string, name: string, matricules?: string[], kind?: "text" | "voice") => void;
  /** Relit canaux et messages depuis l'API — l'état des canaux est serveur. */
  refreshComms: () => Promise<void>;
  /** Annuaire des comptes joignables, chargé à la demande (écran de communication). */
  comDirectory: DirectoryEntry[];
  loadCommsDirectory: () => Promise<void>;
  /** Convoque des comptes dans un canal existant. Rend `true` si l'API a accepté. */
  addChannelMembers: (channelId: string, matricules: string[]) => Promise<boolean>;
  /** Retire un participant d'un canal. Rend `true` si l'API a accepté. */
  removeChannelMember: (channelId: string, matricule: string) => Promise<boolean>;
  toggleCategory: (id: string) => void;
  /**
   * Engage une unité : émet une mission « ordre » (ADR 0007). Rend `true` si
   * l'API l'a acceptée ; l'engagement affiché est celui que relit `/missions`.
   */
  engageUnit: (unitId: string, incidentId: string, reason: string, etaMin?: number) => Promise<boolean>;
  /** Relève une unité : annule son ordre ouvert (seul l'émetteur le peut). */
  relieveUnit: (unitId: string) => Promise<boolean>;
  /**
   * Solde une demande de moyens du terrain : la prend en compte puis la clôt
   * (seul son destinataire le peut). Les besoins de la file du répartiteur se
   * servent autrement : `serveNeed` (ADR 0024).
   */
  resolveQueueItem: (id: string) => Promise<boolean>;
  simTick: () => void;
}

/**
 * Marque les messages de l'utilisateur courant.
 *
 * `mine` ne peut pas venir du serveur : le même message part vers tous les
 * postes. Il se décide ici, sur le MATRICULE de l'auteur — le nom affiché ne
 * suffit pas. Les messages du jeu d'amorçage et ceux de la plateforme n'ont
 * pas d'auteur : ils ne sont à personne, ce qui est exact.
 */
function marquerMiens(
  messages: Record<string, CommMessage[]>,
  matricule: string | undefined,
): Record<string, CommMessage[]> {
  const sortie: Record<string, CommMessage[]> = {};
  for (const [canal, liste] of Object.entries(messages)) {
    sortie[canal] = liste.map((m) => ({ ...m, mine: !!matricule && !!m.author && m.author === matricule }));
  }
  return sortie;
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
  | "resourceRequests"
  | "comCats"
  | "comMsgs"
  | "comMembers"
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
    resourceRequests: [],
    comCats: [],
    comMsgs: {},
    comMembers: EMPTY_MEMBERS,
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
  resetDomain: () => set(emptyDomainData()),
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
  comSel: "c1",
  reloadMorgues: async () => {
    try {
      const res = await api.getMorgues();
      if (Array.isArray(res.data)) set({ morgues: res.data as unknown as MorgueSite[] });
    } catch {
      /* hors périmètre ou flux indisponible : la liste précédente reste */
    }
  },
  comCollapsed: {},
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
    const commsBody = comms.etat === "lue" ? comms.corps : undefined;
    const commsFermees = comms.etat === "fermee";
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
      comCats: commsFermees ? [] : commsBody?.categories ?? s.comCats,
      comMsgs: commsFermees ? {} : commsBody?.messages ? marquerMiens(commsBody.messages, s.sessionUser?.matricule) : s.comMsgs,
      comMembers: commsFermees ? EMPTY_MEMBERS : commsBody?.members ?? s.comMembers,
      provinces: referenceBody?.provinces ?? s.provinces,
      cities: referenceBody?.cities ?? s.cities,
      domainLoaded: true,
    }));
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
  selectChannel: (id) => set({ comSel: id }),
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
  openDirect: async (matricule, opts) => {
    const res = await api.openDirectChannel(matricule);
    const chan = res.data;
    if (res.error || !chan?.id) throw new Error(apiErrorMessage(res.error));
    // Le canal vient peut-être de naître : la liste locale ne le connaît pas
    // encore, et l'événement temps réel n'est pas forcément arrivé.
    const connu = get().comCats.some((c) => c.chans.some((ch) => ch.id === chan.id));
    if (!connu) await get().loadDomain({ ai: false });
    if (opts?.select !== false) {
      set({ comSel: chan.id });
      get().rtSetActiveChannel(chan.id);
    }
    return chan.id;
  },
  loadResponsables: async () => {
    const res = await api.getResponsables();
    if (res.data) set({ responsables: res.data as unknown as Responsible[] });
  },
  sendMessage: (txt, channelId, attachment) => {
    const t = txt.trim();
    // Une photo sans légende est un geste ordinaire ; le couple (texte vide, pièce absente) ne part pas.
    if (!t && !attachment) return;
    const { comCats, sessionUser } = get();
    const comSel = channelId ?? get().comSel;
    let chan: Channel | undefined;
    comCats.forEach((c) => c.chans.forEach((ch) => { if (ch.id === comSel) chan = ch; }));
    if (!chan || chan.kind === "voice") return;
    const d = new Date();
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const nom = sessionUser?.nom ?? "Moi";
    const initials = nom.replace(/^[A-Za-zÀ-ÿ]+\.?\s*/, "").split(/\s+/).map((p) => p[0]?.toUpperCase() ?? "").join("").slice(0, 2) || nom.slice(0, 2).toUpperCase();

    // BROUILLON LOCAL, identifiant NÉGATIF. Le message s'affiche tout de suite
    // — un poste de commandement ne doit pas attendre le réseau pour voir sa
    // propre phrase — mais son identifiant ne peut pas être deviné : le
    // serveur donnera le sien. Un identifiant négatif ne peut entrer en
    // collision avec aucun identifiant serveur, et la réconciliation ci-dessous
    // le remplace par le message réel. Sans cela, l'auteur voyait son message
    // DEUX FOIS : une fois en brouillon, une fois revenu par le flux temps
    // réel, sous son matricule et du côté des autres.
    const brouillon = -Date.now();
    set((s) => ({
      comMsgs: {
        ...s.comMsgs,
        [comSel]: [
          ...(s.comMsgs[comSel] || []),
          { id: brouillon, who: nom, author: sessionUser?.matricule, initials, av: "bg-or-500 text-rdia-600", time, txt: t, mine: true, attachment },
        ],
      },
    }));

    void (async () => {
      const res = await api.sendMessage(comSel, t, attachment);
      const envoye = res.error ? undefined : res.data;
      set((s) => {
        const sansBrouillon = (s.comMsgs[comSel] ?? []).filter((m) => m.id !== brouillon);
        // Échec : le brouillon disparaît et on le DIT. Laisser à l'écran une
        // phrase que personne n'a reçue est le pire des deux.
        if (!envoye?.id) return { comMsgs: { ...s.comMsgs, [comSel]: sansBrouillon } };
        // Le flux temps réel a pu arriver avant la réponse : on ne le double pas.
        const dejaLa = sansBrouillon.some((m) => m.id === envoye.id);
        return {
          comMsgs: {
            ...s.comMsgs,
            [comSel]: dejaLa ? sansBrouillon : [...sansBrouillon, { ...envoye, mine: true }],
          },
        };
      });
      if (!envoye?.id) get().showToast(get().dict.cm_send_failed);
    })();
  },
  // Création persistée côté API, puis resynchronisation des canaux/messages.
  addCategory: (name) => {
    const clean = name.trim();
    if (!clean) return;
    void (async () => {
      const res = await api.createCommCategory(clean);
      if (res.error) return;
      const comms = await api.getComms();
      const d = comms.data as { categories?: CommCategory[] } | undefined;
      if (d?.categories) set({ comCats: d.categories });
    })();
  },
  refreshComms: async () => {
    const comms = await api.getComms();
    const d = comms.data as { categories?: CommCategory[]; messages?: Record<string, CommMessage[]> } | undefined;
    if (!d?.categories) return;
    set((s) => ({
      comCats: d.categories ?? s.comCats,
      comMsgs: d.messages ? marquerMiens(d.messages, s.sessionUser?.matricule) : s.comMsgs,
    }));
  },
  comDirectory: [],
  loadCommsDirectory: async () => {
    const res = await api.getCommsDirectory();
    if (res.error || !Array.isArray(res.data)) return;
    set({ comDirectory: res.data });
  },
  // Après une écriture, on RELIT les canaux depuis l'API plutôt que de recopier
  // la réponse : la liste des participants est de l'état serveur, et deux
  // opérateurs peuvent la modifier en même temps.
  addChannelMembers: async (channelId, matricules) => {
    const propres = matricules.map((m) => m.trim()).filter(Boolean);
    if (!propres.length) return false;
    const res = await api.addChannelMembers(channelId, propres);
    if (res.error) return false;
    await get().refreshComms();
    return true;
  },
  removeChannelMember: async (channelId, matricule) => {
    const res = await api.removeChannelMember(channelId, matricule);
    if (res.error) return false;
    await get().refreshComms();
    return true;
  },
  addChannel: (catId, name, matricules, kind = "text") => {
    // Le nom part TEL QUEL : l'API le normalise (une seule orthographe, quel
    // que soit le chemin — création ici, renommage ailleurs).
    if (!name.trim()) return;
    void (async () => {
      const res = await api.createCommChannel(catId, name.trim(), matricules, kind);
      const created = res.data;
      if (res.error || !created?.id) return;
      await get().refreshComms();
      set({ comSel: created.id });
    })();
  },
  toggleCategory: (id) => set((s) => ({ comCollapsed: { ...s.comCollapsed, [id]: !s.comCollapsed[id] } })),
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
      get().showToast(tpl(get().modulesDict.conduite.dispatch.order_failed, { unit: unit?.nom ?? unitId }));
      return false;
    }
    await get().loadMissions();
    void get().loadDomain();
    return true;
  },
  relieveUnit: async (unitId) => {
    const eng = get().engagements.find((e) => e.unitId === unitId);
    if (!eng || eng.id.startsWith("pending-")) return false;
    const res = await api.cancelMission(eng.id, "Unité relevée depuis l'écran de répartition.").catch(() => null);
    const m = get().modulesDict.dispatch;
    if (!res || res.error) {
      get().showToast(m.relieve_failed);
      return false;
    }
    get().showToast(m.relieved);
    await get().loadMissions();
    void get().loadDomain();
    return true;
  },
  resolveQueueItem: async (id) => {
    // Une demande de moyens du terrain est une mission : on la clôt par sa boucle.
    const req = get().resourceRequests.find((r) => r.id === id);
    if (!req) return false;
    const accepted = req.state === "issued" ? await api.acceptMission(id).catch(() => null) : { error: undefined };
    const done = accepted && !accepted.error ? await api.completeMission(id).catch(() => null) : null;
    await get().loadMissions();
    if (!done || done.error) {
      get().showToast(get().modulesDict.dispatch.queue_failed);
      return false;
    }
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
