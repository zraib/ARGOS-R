import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ============================================================================
// Ce que le serveur règle pour une session, et comment le poste le lit.
//
// Le client d'API (`lib/api.ts`), la tranche de session et le chargement du
// domaine sont exercés ensemble, contre un serveur simulé : `fetch` est
// remplacé par une table de réponses, rien ne sort de la machine. Sont tenus
// ici : la traduction des noms de la matrice sur le fil, la lecture des
// interrupteurs et de la matrice à chaque ouverture de session ou changement
// de rôle (et sa reprise quand elle échoue), la fermeture de session, le mot
// de passe actuel, et le filtrage des lectures du domaine par permission.
// ============================================================================

interface Appel {
  method: string;
  path: string;
  auth: string | null;
  body: unknown;
  keepalive: boolean;
}
type Reponse = { status: number; body?: unknown } | "panne";

const poste = vi.hoisted(() => {
  const session = new Map<string, string>();
  const local = new Map<string, string>();
  const stockage = (m: Map<string, string>) => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  });
  const assign = vi.fn();
  vi.stubGlobal("sessionStorage", stockage(session));
  vi.stubGlobal("localStorage", stockage(local));
  vi.stubGlobal("window", { location: { hostname: "poste.test", assign } });
  vi.stubGlobal("document", { documentElement: { classList: { toggle: () => false } } });

  const serveur: { appels: Appel[]; repondre: (appel: Appel) => Reponse } = {
    appels: [],
    repondre: () => ({ status: 200, body: {} }),
  };
  vi.stubGlobal("fetch", async (requete: Request) => {
    const texte = await requete.clone().text();
    const appel: Appel = {
      method: requete.method,
      path: new URL(requete.url).pathname,
      auth: requete.headers.get("Authorization"),
      body: texte ? JSON.parse(texte) : undefined,
      keepalive: requete.keepalive,
    };
    serveur.appels.push(appel);
    const r = serveur.repondre(appel);
    if (r === "panne") throw new TypeError("fetch failed");
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: { "Content-Type": "application/json" },
    });
  });
  return { session, local, assign, serveur };
});

import { API_BASE, TOKEN_KEY, api, loadMyPermissions, loadSessionContext, passwordRefusal } from "@/lib/api";
import { DEFAULT_ROLE_FEATURES, MODULE_FEATURES } from "@/lib/data/users";
import { EMPTY_CATALOG } from "@/lib/data/modules";
import { DEFAULT_FLAGS } from "@/lib/nav";
import { hasPermission, mayRead } from "@/lib/permissions";
import { ROLES, type Role } from "@/lib/roles";
import { useArgos } from "@/lib/store";
import { DOMAIN_READS } from "@/lib/store/slices/domain";

const { serveur } = poste;

/** Un jeton neuf à chaque appel : les lectures partagées le sont par jeton. */
let numero = 0;
const nouveauJeton = () => `jeton-${++numero}`;
const poserJeton = (jeton = nouveauJeton()) => {
  poste.session.set(TOKEN_KEY, jeton);
  return jeton;
};
/** Laisse partir ce qui devait partir : un tour de la file des tâches. */
const souffle = () => new Promise<void>((fini) => setTimeout(fini, 0));
const chemins = (method = "GET") => serveur.appels.filter((a) => a.method === method).map((a) => a.path);
const appelsVers = (path: string) => serveur.appels.filter((a) => a.path === path);

/** Interrupteurs tels que le serveur les sert : tous ouverts, sauf ceux nommés. */
const interrupteurs = (...coupes: string[]) => Object.fromEntries(Object.keys(DEFAULT_FLAGS).map((k) => [k, !coupes.includes(k)]));

/** La matrice par défaut, sous les noms du serveur, avec les cases fermées en plus (« rôle:fonctionnalité »). */
const NOM_SERVEUR: Record<string, string> = { equip: "equipment", hospitals: "hospinet" };
const matriceServeur = (...fermees: string[]) =>
  Object.fromEntries(
    ROLES.map((r) => [
      r,
      Object.fromEntries(
        MODULE_FEATURES.map((k) => {
          const nom = NOM_SERVEUR[k] ?? k;
          return [nom, DEFAULT_ROLE_FEATURES[r][k] && !fermees.includes(`${r}:${nom}`)];
        }),
      ),
    ]),
  );

/** Lectures du domaine : chemin de chaque route de `DOMAIN_READS`, et un corps reconnaissable. */
const ROUTES_DOMAINE: Record<keyof typeof DOMAIN_READS, string> = {
  incidents: "/api/incidents",
  units: "/api/units",
  hospitals: "/api/hospitals",
  fieldHosps: "/api/field-hospitals",
  feed: "/api/feed",
  movements: "/api/transport/movements",
  catalog: "/api/catalog",
  comms: "/api/comms",
  reference: "/api/reference",
  incidentTypes: "/api/incident-types",
  dashStats: "/api/dashboard/stats",
  subCatalog: "/api/sub-incident-types",
  responsables: "/api/comms/responsables",
  notices: "/api/comms/notices",
  posts: "/api/posts",
  shelters: "/api/shelters",
  morgues: "/api/morgues",
  analytics: "/api/analytics",
};
const CORPS_DOMAINE: Record<string, unknown> = {
  "/api/catalog": { ...EMPTY_CATALOG, marque: "catalogue du serveur" },
  "/api/comms": { channels: [{ id: "n-commandement", kind: "network", key: "command", audience: "military", basis: "member", canWrite: true, canShare: false, closed: false, unread: 1, readUpTo: 0 }], invitations: [] },
  "/api/reference": { provinces: [{ id: "p1" }], cities: [{ id: "v1" }] },
  "/api/transport/movements": { movements: [{ id: "TR-1" }], canCreate: false, canEdit: false, fleet: [] },
  "/api/dashboard/stats": { marque: "statistiques du serveur" },
  "/api/analytics": { marque: "analytique du serveur" },
  "/api/sub-incident-types": { types: [{ id: "st1" }], byParent: { feu: ["st1"] } },
};
const corpsDomaine = (path: string): unknown => CORPS_DOMAINE[path] ?? [{ id: `${path}#1` }];

/** Serveur nominal : réglages par défaut, domaine servi, permissions données par jeton. */
function serveurNominal(options: { permissions?: Record<string, readonly string[] | "*">; surcharge?: (appel: Appel) => Reponse | undefined } = {}) {
  serveur.repondre = (appel) => {
    const forcee = options.surcharge?.(appel);
    if (forcee) return forcee;
    if (appel.path === "/api/flags") return { status: 200, body: interrupteurs() };
    if (appel.path === "/api/iam/role-features") return { status: 200, body: matriceServeur() };
    if (appel.path === "/api/iam/me") {
      const jeton = appel.auth?.replace("Bearer ", "") ?? "";
      return { status: 200, body: { username: "x.test", role: "pct_operations", permissions: options.permissions?.[jeton] ?? "*" } };
    }
    // Un changement de poste relit aussi les prévisions : le serveur les sert vides.
    if (appel.path.startsWith("/api/forecasts/")) return { status: 200, body: { predictions: [], origin: "rules" } };
    if (appel.path === "/api/auth/logout") return { status: 200, body: { ok: true } };
    if (appel.method === "GET" && Object.values(ROUTES_DOMAINE).includes(appel.path)) return { status: 200, body: corpsDomaine(appel.path) };
    return { status: 200, body: {} };
  };
}

const ouvrirSession = (role: Role = "pct_operations", jeton = nouveauJeton()) => {
  useArgos.getState().beginSession({
    token: jeton,
    role,
    sessionUser: { matricule: "x.test", nom: "X Test", roles: [role] },
    mustChangePassword: false,
    mustChooseRole: false,
  });
  return jeton;
};

beforeEach(() => {
  poste.session.clear();
  poste.local.clear();
  poste.assign.mockClear();
  serveur.appels.length = 0;
  serveurNominal();
  useArgos.setState(useArgos.getInitialState(), true);
});

afterEach(() => {
  // Plus de jeton : une relecture encore programmée ne trouve rien à relire.
  poste.session.clear();
  vi.useRealTimers();
});

describe("client d'API — matrice rôle → fonctionnalités", () => {
  it("la base vise l'hôte qui a servi la page", () => {
    expect(API_BASE).toBe("http://poste.test:3005");
  });

  it("getRoleFeatures rend la matrice du serveur sous les clés du poste", async () => {
    const jeton = poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/iam/role-features" ? { status: 200, body: matriceServeur("wali:hospinet", "pco_operations:equipment", "wali:analytics") } : undefined) });
    const res = await api.getRoleFeatures();
    expect(appelsVers("/api/iam/role-features")).toEqual([expect.objectContaining({ method: "GET", auth: `Bearer ${jeton}` })]);
    expect(res.error).toBeUndefined();
    expect(Object.keys(res.data ?? {}).sort()).toEqual([...ROLES].sort());
    expect(Object.keys(res.data?.wali ?? {}).sort()).toEqual([...MODULE_FEATURES].sort());
    expect(res.data?.wali.hospitals).toBe(false);
    expect(res.data?.wali.analytics).toBe(false);
    expect(res.data?.pco_operations.equip).toBe(false);
    expect(res.data?.pco_operations.hospitals).toBe(true);
    expect(res.data?.pct_operations).toEqual(DEFAULT_ROLE_FEATURES.pct_operations);
  });

  it("la matrice par défaut du serveur revient égale à celle du poste", async () => {
    poserJeton();
    expect((await api.getRoleFeatures()).data).toEqual(DEFAULT_ROLE_FEATURES);
  });

  it("un refus se lit comme pour tout autre appel : pas de données, l'erreur et le code HTTP", async () => {
    poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/iam/role-features" ? { status: 403, body: { statusCode: 403, message: "Forbidden" } } : undefined) });
    const res = await api.getRoleFeatures();
    expect(res.data).toBeUndefined();
    expect(res.error).toMatchObject({ statusCode: 403 });
    expect(res.response.status).toBe(403);
  });

  it("setRoleFeature reçoit la clé du poste et envoie le nom du serveur", async () => {
    poserJeton();
    await api.setRoleFeature("wali", "hospitals", false);
    await api.setRoleFeature("wali", "equip", true);
    await api.setRoleFeature("wali", "analytics", false);
    expect(appelsVers("/api/iam/role-features/wali").map((a) => [a.method, a.body])).toEqual([
      ["PATCH", { feature: "hospinet", enabled: false }],
      ["PATCH", { feature: "equipment", enabled: true }],
      ["PATCH", { feature: "analytics", enabled: false }],
    ]);
  });

  it("chaque module du poste part sous son nom du serveur — jamais `hospitals` ni `equip`", async () => {
    poserJeton();
    for (const k of MODULE_FEATURES) await api.setRoleFeature("pco_operations", k, true);
    const envoyes = appelsVers("/api/iam/role-features/pco_operations").map((a) => (a.body as { feature: string }).feature);
    expect(envoyes).toEqual(MODULE_FEATURES.map((k) => NOM_SERVEUR[k] ?? k));
    expect(envoyes).not.toContain("hospitals");
    expect(envoyes).not.toContain("equip");
  });

  it("un nom du serveur déjà traduit passe tel quel, et la ligne rendue revient sous les clés du poste", async () => {
    poserJeton();
    serveurNominal({ surcharge: (a) => (a.method === "PATCH" ? { status: 200, body: { ...matriceServeur().wali, hospinet: false } } : undefined) });
    const res = await api.setRoleFeature("wali", "hospinet", false);
    expect(appelsVers("/api/iam/role-features/wali")[0].body).toEqual({ feature: "hospinet", enabled: false });
    expect(res.data).toEqual({ ...DEFAULT_ROLE_FEATURES.wali, hospitals: false });
  });
});

describe("client d'API — mot de passe et fermeture de session", () => {
  it("changePassword sans mot de passe actuel n'envoie que le nouveau (premier login)", async () => {
    const jeton = poserJeton();
    const res = await api.changePassword("motdepasse1");
    expect(appelsVers("/api/auth/change-password")).toEqual([
      expect.objectContaining({ method: "POST", auth: `Bearer ${jeton}`, body: { newPassword: "motdepasse1" } }),
    ]);
    expect(res.error).toBeUndefined();
  });

  it("changePassword porte le mot de passe actuel quand il est fourni", async () => {
    poserJeton();
    await api.changePassword("motdepasse2", "motdepasse1");
    expect(appelsVers("/api/auth/change-password")[0].body).toEqual({ newPassword: "motdepasse2", currentPassword: "motdepasse1" });
  });

  it("un refus de changePassword garde son motif : passwordRefusal le lit dans l'erreur", async () => {
    poserJeton();
    const refus = (code: string) => ({ status: 400, body: { statusCode: 400, error: "Bad Request", code, message: "…" } });
    serveurNominal({ surcharge: (a) => (a.path === "/api/auth/change-password" ? refus((a.body as { newPassword: string }).newPassword) : undefined) });
    const faux = await api.changePassword("current_password_invalid", "pas-le-bon");
    expect(faux.response.status).toBe(400);
    expect(passwordRefusal(faux.error)).toBe("current_password_invalid");
    expect(passwordRefusal((await api.changePassword("password_unchanged", "x")).error)).toBe("password_unchanged");
    // Tout autre refus (validation, trop d'essais) n'a pas de motif propre.
    expect(passwordRefusal((await api.changePassword("autre", "x")).error)).toBeNull();
    expect(passwordRefusal({ statusCode: 400, message: ["newPassword must be longer than or equal to 8 characters"] })).toBeNull();
    expect(passwordRefusal(undefined)).toBeNull();
    expect(passwordRefusal("Too Many Requests")).toBeNull();
  });

  it("logout prévient le serveur avec le jeton lu à l'appel, même effacé aussitôt après", async () => {
    const jeton = poserJeton();
    const envoi = api.logout();
    poste.session.delete(TOKEN_KEY);
    const res = await envoi;
    expect(appelsVers("/api/auth/logout")).toEqual([expect.objectContaining({ method: "POST", auth: `Bearer ${jeton}`, keepalive: true })]);
    expect(res.data).toEqual({ ok: true });
  });

  it("un jeton expiré à la fermeture ne déclenche rien : ni purge, ni retour à l'accueil", async () => {
    poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/auth/logout" ? { status: 401, body: { statusCode: 401 } } : undefined) });
    const res = await api.logout();
    expect(res.response.status).toBe(401);
    expect(poste.assign).not.toHaveBeenCalled();
  });

  it("un jeton expiré au changement de mot de passe ramène à l'écran de connexion", async () => {
    poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/auth/change-password" ? { status: 401, body: { statusCode: 401 } } : undefined) });
    await api.changePassword("motdepasse3", "motdepasse2");
    expect(poste.session.has(TOKEN_KEY)).toBe(false);
    expect(poste.assign).toHaveBeenCalledWith("/");
  });
});

describe("contexte de session — interrupteurs et matrice", () => {
  it("les deux lectures sont faites avec le jeton de la session et rendues ensemble", async () => {
    const jeton = poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/flags" ? { status: 200, body: interrupteurs("triage") } : undefined) });
    const ctx = await loadSessionContext();
    expect(ctx.flags?.triage).toBe(false);
    expect(ctx.flags?.incidents).toBe(true);
    expect(ctx.roleFeatures).toEqual(DEFAULT_ROLE_FEATURES);
    expect(serveur.appels.map((a) => [a.path, a.auth]).sort()).toEqual([
      ["/api/flags", `Bearer ${jeton}`],
      ["/api/iam/role-features", `Bearer ${jeton}`],
    ]);
  });

  it("une lecture refusée laisse son champ absent, l'autre est rendue", async () => {
    poserJeton();
    serveurNominal({ surcharge: (a) => (a.path === "/api/flags" ? { status: 500, body: { statusCode: 500 } } : undefined) });
    const ctx = await loadSessionContext();
    expect(ctx).not.toHaveProperty("flags");
    expect(ctx.roleFeatures).toEqual(DEFAULT_ROLE_FEATURES);
  });

  it("serveur injoignable : rien n'est rendu, rien n'est levé", async () => {
    poserJeton();
    serveur.repondre = () => "panne";
    expect(await loadSessionContext()).toEqual({});
  });

  it("deux appels simultanés pour le même jeton partagent la même lecture ; le suivant relit", async () => {
    poserJeton();
    const [a, b] = await Promise.all([loadSessionContext(), loadSessionContext()]);
    expect(a).toBe(b);
    expect(chemins().sort()).toEqual(["/api/flags", "/api/iam/role-features"]);
    await loadSessionContext();
    expect(appelsVers("/api/flags")).toHaveLength(2);
  });
});

describe("session — ce que le serveur règle parvient au poste", () => {
  it("avant la première réponse, le poste tient les valeurs par défaut", () => {
    const s = useArgos.getState();
    expect(s.flags).toEqual(DEFAULT_FLAGS);
    expect(s.roleFeatures).toEqual(DEFAULT_ROLE_FEATURES);
  });

  it("ouvrir une session relit les interrupteurs et la matrice : un module coupé l'est pour une équipe opérations", async () => {
    serveurNominal({
      surcharge: (a) =>
        a.path === "/api/flags"
          ? { status: 200, body: interrupteurs("triage") }
          : a.path === "/api/iam/role-features"
            ? { status: 200, body: matriceServeur("pct_operations:hospinet") }
            : undefined,
    });
    const jeton = ouvrirSession("pct_operations");
    await vi.waitFor(() => expect(useArgos.getState().flags.triage).toBe(false));
    const s = useArgos.getState();
    expect(s.roleFeatures.pct_operations.hospitals).toBe(false);
    expect(s.roleFeatures.pct_operations).not.toHaveProperty("hospinet");
    expect(s.roleFeatures.wali).toEqual(DEFAULT_ROLE_FEATURES.wali);
    expect(appelsVers("/api/flags")).toEqual([expect.objectContaining({ auth: `Bearer ${jeton}` })]);
  });

  it("un appel d'écran lancé pendant la relecture ne double pas les requêtes", async () => {
    ouvrirSession("wali");
    await Promise.all([loadSessionContext(), useArgos.getState().refreshAccess()]);
    expect(appelsVers("/api/flags")).toHaveLength(1);
    expect(appelsVers("/api/iam/role-features")).toHaveLength(1);
  });

  it("changer de rôle actif relit avec le nouveau jeton", async () => {
    const premier = ouvrirSession("pco_operations");
    await useArgos.getState().refreshAccess();
    serveur.appels.length = 0;
    serveurNominal({ surcharge: (a) => (a.path === "/api/flags" ? { status: 200, body: interrupteurs("dispatch") } : undefined) });
    const second = nouveauJeton();
    useArgos.getState().chooseRole(second, "pct_chef");
    await vi.waitFor(() => expect(useArgos.getState().flags.dispatch).toBe(false));
    expect(second).not.toBe(premier);
    expect(appelsVers("/api/flags").map((a) => a.auth)).toEqual([`Bearer ${second}`]);
    expect(appelsVers("/api/iam/role-features").map((a) => a.auth)).toEqual([`Bearer ${second}`]);
    expect(useArgos.getState().role).toBe("pct_chef");
  });

  it("switchRole rend la main une fois les réglages du nouveau rôle appliqués", async () => {
    ouvrirSession("pco_operations");
    await useArgos.getState().refreshAccess();
    const second = nouveauJeton();
    serveurNominal({
      surcharge: (a) =>
        a.path === "/api/auth/select-role"
          ? { status: 201, body: { access_token: second } }
          : a.path === "/api/iam/role-features"
            ? { status: 200, body: matriceServeur("pct_chef:analytics") }
            : undefined,
    });
    expect(await useArgos.getState().switchRole("pct_chef")).toBe(true);
    const s = useArgos.getState();
    expect(s.role).toBe("pct_chef");
    expect(s.token).toBe(second);
    expect(s.roleFeatures.pct_chef.analytics).toBe(false);
  });

  it("passer à l'autre entité du compte : le serveur est appelé pour elle, l'écran la prend, et `/iam/me` la confirme (ADR 0058)", async () => {
    ouvrirSession("resp_hospital");
    const held = [
      { role: "resp_hospital", kind: "hospital", id: "H4", name: "HMI" },
      { role: "resp_field_hospital", kind: "field_hospital", id: "FH-2", name: "HMC" },
    ];
    const lu = { status: 200, body: { permissions: ["hospinet:view"], scope: { hospital: "H4", field_hospital: "FH-2" }, held } };
    serveurNominal({ surcharge: (a) => (a.path === "/api/iam/me" ? lu : undefined) });
    await useArgos.getState().refreshAccess();
    expect(useArgos.getState().sessionUser).toMatchObject({ assignments: { hospital: "H4" }, held });

    const second = nouveauJeton();
    serveurNominal({
      surcharge: (a) =>
        a.path === "/api/auth/select-role" ? { status: 201, body: { access_token: second } } : a.path === "/api/iam/me" ? lu : undefined,
    });
    expect(await useArgos.getState().switchRole("resp_field_hospital", "FH-2")).toBe(true);
    expect(appelsVers("/api/auth/select-role").at(-1)?.body).toEqual({ role: "resp_field_hospital", entity: "FH-2" });
    expect(useArgos.getState()).toMatchObject({ role: "resp_field_hospital", token: second, sessionUser: { assignments: { field_hospital: "FH-2" } } });
  });

  it("restaurer un onglet relit pour son jeton — une fois, même quand `/iam/me` confirme ensuite le rôle", async () => {
    const jeton = poserJeton();
    // Réglage local d'un poste hors session serveur : il ne vaut pas ici.
    poste.local.set("argos_flags", JSON.stringify({ comms: false }));
    serveurNominal({ surcharge: (a) => (a.path === "/api/flags" ? { status: 200, body: interrupteurs("triage") } : undefined) });
    useArgos.getState().hydratePrefs();
    expect(useArgos.getState().flags).toEqual(DEFAULT_FLAGS);
    await vi.waitFor(() => expect(useArgos.getState().flags.triage).toBe(false));
    expect(useArgos.getState().flags.comms).toBe(true);
    useArgos.getState().setSession(jeton, "pct_operations");
    await souffle();
    expect(appelsVers("/api/flags")).toEqual([expect.objectContaining({ auth: `Bearer ${jeton}` })]);
    expect(appelsVers("/api/iam/role-features")).toHaveLength(1);
  });

  it("onglet restauré : la confirmation du rôle, arrivée après la relecture, garde les permissions lues", async () => {
    const jeton = poserJeton();
    serveurNominal({ permissions: { [jeton]: ["incidents:view"] } });
    useArgos.getState().hydratePrefs();
    await vi.waitFor(() => expect(useArgos.getState().permissions).toEqual(["incidents:view"]));
    useArgos.getState().setSession(jeton, "resp_hospital");
    await souffle();
    expect(useArgos.getState().permissions).toEqual(["incidents:view"]);
  });

  it("setSession avec un autre jeton remet les permissions à l'inconnu, puis relit celles du nouveau", async () => {
    const premier = poserJeton();
    const second = nouveauJeton();
    serveurNominal({ permissions: { [premier]: ["incidents:view"], [second]: ["shelters:view"] } });
    useArgos.getState().hydratePrefs();
    await vi.waitFor(() => expect(useArgos.getState().permissions).toEqual(["incidents:view"]));
    useArgos.getState().setSession(second, "resp_shelter");
    expect(useArgos.getState().permissions).toBeNull();
    await vi.waitFor(() => expect(useArgos.getState().permissions).toEqual(["shelters:view"]));
  });

  it("sans session serveur, le poste garde ses interrupteurs locaux et n'appelle rien", async () => {
    poste.local.set("argos_flags", JSON.stringify({ comms: false }));
    useArgos.getState().hydratePrefs();
    await souffle();
    expect(useArgos.getState().flags).toEqual({ ...DEFAULT_FLAGS, comms: false });
    expect(serveur.appels).toEqual([]);
  });

  it("une lecture échouée ne vaut pas « tout ouvert » : elle est reprise jusqu'à la réponse", async () => {
    vi.useFakeTimers();
    let panne = true;
    serveurNominal({
      surcharge: (a) =>
        a.path === "/api/flags" ? (panne ? { status: 503, body: { statusCode: 503 } } : { status: 200, body: interrupteurs("triage") }) : undefined,
    });
    ouvrirSession("pct_operations");
    await vi.advanceTimersByTimeAsync(0);
    // La matrice est arrivée, pas les interrupteurs : ils gardent leur valeur d'avant la réponse.
    expect(useArgos.getState().flags).toEqual(DEFAULT_FLAGS);
    expect(appelsVers("/api/flags")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(appelsVers("/api/flags")).toHaveLength(2);
    expect(useArgos.getState().flags.triage).toBe(true);

    panne = false;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(appelsVers("/api/flags")).toHaveLength(3);
    expect(useArgos.getState().flags.triage).toBe(false);

    // Répondu : plus de reprise.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(appelsVers("/api/flags")).toHaveLength(3);
  });

  it("la reprise s'arrête avec la session", async () => {
    vi.useFakeTimers();
    serveurNominal({ surcharge: (a) => (a.path === "/api/flags" ? "panne" : undefined) });
    ouvrirSession("pct_operations");
    await vi.advanceTimersByTimeAsync(0);
    expect(appelsVers("/api/flags")).toHaveLength(1);
    useArgos.getState().logout();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(appelsVers("/api/flags")).toHaveLength(1);
  });
});

describe("session — fermeture", () => {
  it("logout prévient le serveur avant d'effacer le jeton, puis ferme l'onglet", async () => {
    const jeton = ouvrirSession("wali");
    await useArgos.getState().refreshAccess();
    useArgos.getState().logout();
    // La fermeture locale est immédiate : elle n'attend pas la réponse.
    expect(poste.session.has(TOKEN_KEY)).toBe(false);
    expect(useArgos.getState()).toMatchObject({ authed: false, apiConnected: false, token: null, sessionUser: null });
    await vi.waitFor(() => expect(appelsVers("/api/auth/logout")).toHaveLength(1));
    expect(appelsVers("/api/auth/logout")[0]).toMatchObject({ method: "POST", auth: `Bearer ${jeton}` });
  });

  it("un serveur injoignable ne retient pas la fermeture locale", async () => {
    ouvrirSession("wali");
    await useArgos.getState().refreshAccess();
    serveur.repondre = () => "panne";
    expect(() => useArgos.getState().logout()).not.toThrow();
    expect(poste.session.has(TOKEN_KEY)).toBe(false);
    expect(useArgos.getState().authed).toBe(false);
    await vi.waitFor(() => expect(appelsVers("/api/auth/logout")).toHaveLength(1));
  });

  it("sans jeton (poste hors session serveur), aucun appel ne part", async () => {
    useArgos.getState().logout();
    await souffle();
    expect(serveur.appels).toEqual([]);
  });

  it("les données du compte qui s'en va ne restent pas pour le suivant", async () => {
    ouvrirSession("wali");
    await useArgos.getState().refreshAccess();
    useArgos.setState({
      incidents: [{ id: "INC-1" }] as never,
      units: [{ id: "U-1" }] as never,
      hospitals: [{ id: "H-1" }] as never,
      feed: [{ time: "07:12", c: "bg-blue-500", txt: "journal" }],
      domainLoaded: true,
      quakes: [{ id: "Q-1" }] as never,
      quakesFeed: "ok",
    });
    useArgos.getState().logout();
    expect(useArgos.getState()).toMatchObject({
      incidents: [],
      units: [],
      hospitals: [],
      feed: [],
      domainLoaded: false,
      quakes: [],
      quakesFeed: "idle",
    });
  });
});

describe("permissions du rôle actif", () => {
  it("hasPermission : liste, joker, inconnues", () => {
    expect(hasPermission(["incidents:view"], "incidents:view")).toBe(true);
    expect(hasPermission(["incidents:view"], "shelters:view")).toBe(false);
    expect(hasPermission("*", "shelters:view")).toBe(true);
    expect(hasPermission(null, "incidents:view")).toBe(false);
  });

  it("mayRead : une lecture ne s'abstient que si l'on sait qu'elle serait refusée", () => {
    expect(mayRead(["incidents:view"], "incidents:view")).toBe(true);
    expect(mayRead(["incidents:view"], "shelters:view")).toBe(false);
    expect(mayRead("*", "shelters:view")).toBe(true);
    expect(mayRead(null, "shelters:view")).toBe(true);
  });

  it("loadMyPermissions lit `/iam/me` une fois par jeton, et de nouveau quand le jeton change", async () => {
    const a = poserJeton();
    const b = nouveauJeton();
    serveurNominal({ permissions: { [a]: ["incidents:view"], [b]: "*" } });
    expect(await loadMyPermissions()).toEqual(["incidents:view"]);
    expect(await loadMyPermissions()).toEqual(["incidents:view"]);
    expect(appelsVers("/api/iam/me")).toHaveLength(1);
    poserJeton(b);
    expect(await loadMyPermissions()).toBe("*");
    expect(appelsVers("/api/iam/me").map((x) => x.auth)).toEqual([`Bearer ${a}`, `Bearer ${b}`]);
  });

  it("sans réponse du serveur : inconnues, et l'appel suivant relit", async () => {
    poserJeton();
    serveur.repondre = () => "panne";
    expect(await loadMyPermissions()).toBeNull();
    serveurNominal();
    expect(await loadMyPermissions()).toBe("*");
    expect(appelsVers("/api/iam/me")).toHaveLength(2);
  });

  it("sans session : inconnues, sans appel", async () => {
    expect(await loadMyPermissions()).toBeNull();
    expect(serveur.appels).toEqual([]);
  });
});

describe("chargement du domaine — lectures filtrées par permission", () => {
  const routesLues = () => chemins().filter((p) => Object.values(ROUTES_DOMAINE).includes(p)).sort();
  const toutes = Object.values(ROUTES_DOMAINE).sort();

  it("la table des lectures couvre les dix-huit routes du chargement", () => {
    expect(Object.keys(DOMAIN_READS).sort()).toEqual(Object.keys(ROUTES_DOMAINE).sort());
    // Ouvertes à tout compte connecté : le référentiel, et le catalogue — dont le
    // serveur ne sert à chaque rôle que les sections qu'il peut lire.
    expect(Object.entries(DOMAIN_READS).filter(([, p]) => p === null).map(([k]) => k)).toEqual(["catalog", "reference"]);
  });

  it("le Super Administrateur (joker) lit les dix-huit routes", async () => {
    ouvrirSession("superadmin");
    await useArgos.getState().loadDomain({ ai: false });
    expect(routesLues()).toEqual(toutes);
    const s = useArgos.getState();
    expect(s.domainLoaded).toBe(true);
    expect(s.incidents).toHaveLength(1);
    expect(s.shelters).toHaveLength(1);
    expect(s.dashStats).toEqual({ marque: "statistiques du serveur" });
    expect(s.analytics).toEqual({ marque: "analytique du serveur" });
    expect(s.comChannels).toHaveLength(1);
    expect(s.provinces).toHaveLength(1);
    // Les mouvements de transport : la liste de la carte et le tableau de la répartition, d'une même lecture.
    expect(s.movements).toEqual([{ id: "TR-1" }]);
    expect(s.transportBoard).toMatchObject({ movements: [{ id: "TR-1" }], canCreate: false });
  });

  it("un rôle n'envoie que les lectures que ses permissions ouvrent — aucune requête vouée au refus", async () => {
    const jeton = nouveauJeton();
    serveurNominal({ permissions: { [jeton]: ["incidents:view", "map:view", "hospinet:view", "comms:view", "morgue:view"] } });
    ouvrirSession("resp_hospital", jeton);
    await useArgos.getState().loadDomain({ ai: false });
    expect(routesLues()).toEqual(
      [
        "/api/incidents", "/api/feed", "/api/incident-types", "/api/hospitals", "/api/field-hospitals",
        "/api/comms", "/api/comms/responsables", "/api/comms/notices", "/api/posts", "/api/morgues",
        // Ouvertes à tout compte connecté.
        "/api/reference", "/api/catalog",
      ].sort(),
    );
    const s = useArgos.getState();
    expect(s.incidents).toHaveLength(1);
    expect(s.hospitals).toHaveLength(1);
    expect(s.shelters).toEqual([]);
    expect(s.dashStats).toBeNull();
    expect(s.analytics).toBeNull();
    expect(s.domainLoaded).toBe(true);
  });

  it("après un changement de rôle, ce que l'ancien rôle avait chargé ne reste pas à l'écran", async () => {
    const large = nouveauJeton();
    const etroit = nouveauJeton();
    serveurNominal({ permissions: { [large]: "*", [etroit]: ["incidents:view"] } });
    ouvrirSession("superadmin", large);
    await useArgos.getState().loadDomain({ ai: false });
    expect(useArgos.getState().catalog).toMatchObject({ marque: "catalogue du serveur" });

    useArgos.getState().chooseRole(etroit, "resp_hospital");
    serveur.appels.length = 0;
    await useArgos.getState().loadDomain({ ai: false });
    expect(routesLues()).toEqual(["/api/catalog", "/api/feed", "/api/incident-types", "/api/incidents", "/api/reference"]);
    const s = useArgos.getState();
    // Lectures ouvertes : relues.
    expect(s.incidents).toHaveLength(1);
    expect(s.incidentTypes).toHaveLength(1);
    expect(s.provinces).toHaveLength(1);
    expect(s.feed).toHaveLength(1);
    // Le catalogue est relu lui aussi : le serveur en filtre les sections selon le rôle.
    expect(s.catalog).toMatchObject({ marque: "catalogue du serveur" });
    // Lectures fermées : vidées, pas gardées de l'ancien rôle.
    expect(s.units).toEqual([]);
    expect(s.hospitals).toEqual([]);
    expect(s.fieldHosps).toEqual([]);
    expect(s.movements).toEqual([]);
    expect(s.transportBoard).toBeNull();
    expect(s.posts).toEqual([]);
    expect(s.shelters).toEqual([]);
    expect(s.morgues).toEqual([]);
    expect(s.responsables).toEqual([]);
    expect(s.rtNotices).toEqual([]);
    expect(s.dashStats).toBeNull();
    expect(s.analytics).toBeNull();
    expect(s.subCatalog).toEqual({ types: [], byParent: {} });
    expect(s.comChannels).toEqual([]);
    expect(s.comInvitations).toEqual([]);
    expect(s.comThreads).toEqual({});
  });

  it("permissions inconnues (`/iam/me` muet) : tout est tenté, et un refus garde la valeur en place", async () => {
    const jeton = nouveauJeton();
    ouvrirSession("superadmin", jeton);
    await useArgos.getState().loadDomain({ ai: false });
    expect(useArgos.getState().shelters).toHaveLength(1);

    const autre = nouveauJeton();
    serveurNominal({
      surcharge: (a) =>
        a.path === "/api/iam/me" ? "panne" : a.path === "/api/shelters" ? { status: 403, body: { statusCode: 403 } } : undefined,
    });
    useArgos.getState().chooseRole(autre, "pct_operations");
    serveur.appels.length = 0;
    await useArgos.getState().loadDomain({ ai: false });
    expect(routesLues()).toEqual(toutes);
    expect(useArgos.getState().shelters).toHaveLength(1);
  });

  it("une lecture ouverte qui échoue garde la valeur en place (liaison coupée)", async () => {
    ouvrirSession("superadmin");
    await useArgos.getState().loadDomain({ ai: false });
    serveurNominal({ surcharge: (a) => (a.path === "/api/incidents" ? "panne" : undefined) });
    await useArgos.getState().loadDomain({ ai: false });
    expect(useArgos.getState().incidents).toHaveLength(1);
  });
});

describe("flux de la carte et des simulateurs — pas de lecture vouée au refus", () => {
  /** Les lectures que la carte et les simulateurs lancent d'eux-mêmes, hors chargement du domaine. */
  const lireLesFlux = async () => {
    const s = useArgos.getState();
    s.setFireSeed([-7.6, 33.6]);
    await Promise.all([s.loadAircraft(), s.loadFloodGauges(), s.loadWxGrid(), s.loadQuakes(), s.fetchFireWeather(), s.ensureNrbcSubstances()]);
    return chemins().filter((p) => /^\/api\/(aviation|floods|weather|seismic|nrbc)\//.test(p)).sort();
  };

  it("un responsable d'hôpital (carte, sans suivi aérien, météo ni NRBC) n'en envoie aucune", async () => {
    const jeton = nouveauJeton();
    serveurNominal({ permissions: { [jeton]: ["map:view", "incidents:view", "hospinet:view"] } });
    ouvrirSession("resp_hospital", jeton);
    expect(await lireLesFlux()).toEqual([]);
  });

  it("une équipe logistique (suivi aérien et NRBC, sans la météo) n'envoie que celles-là", async () => {
    const jeton = nouveauJeton();
    serveurNominal({ permissions: { [jeton]: ["map:view", "aviation:view", "nrbc:view"] } });
    ouvrirSession("pct_logistique", jeton);
    expect(await lireLesFlux()).toEqual(["/api/aviation/states", "/api/nrbc/substances"]);
  });

  it("le Super Administrateur les envoie toutes", async () => {
    serveurNominal({ surcharge: (a) => (a.path === "/api/seismic/events" ? { status: 200, body: [] } : undefined) });
    ouvrirSession("superadmin");
    expect(await lireLesFlux()).toEqual([
      "/api/aviation/states",
      "/api/floods/gauges",
      "/api/floods/status",
      "/api/nrbc/substances",
      "/api/seismic/events",
      "/api/weather/forecast",
      "/api/weather/grid",
      "/api/weather/grid-world",
    ]);
  });
});
