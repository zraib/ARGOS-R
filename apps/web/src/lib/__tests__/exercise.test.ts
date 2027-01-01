import { beforeEach, describe, expect, it, vi } from "vitest";

// ============================================================================
// Le mode exercice, vu du poste (réponse 83, ADR 0060).
//
// Ce qui ne doit jamais céder : dans un exercice, aucun appel ne part vers le
// réel avec le jeton de l'exercice, ni l'inverse ; la session réelle attend de
// côté et se retrouve telle quelle ; se déconnecter ferme les deux.
//
// L'adresse des appels se fixe au chargement de la page : chaque cas recharge
// donc les modules, comme l'onglet se recharge en entrant et en sortant.
// ============================================================================

interface Appel {
  path: string;
  auth: string | null;
}

const session = new Map<string, string>();
const stockage = {
  getItem: (k: string) => session.get(k) ?? null,
  setItem: (k: string, v: string) => void session.set(k, v),
  removeItem: (k: string) => void session.delete(k),
};
const assign = vi.fn();
const reload = vi.fn();
vi.stubGlobal("sessionStorage", stockage);
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("window", { sessionStorage: stockage, location: { hostname: "poste.test", assign, reload } });
vi.stubGlobal("document", { documentElement: { classList: { toggle: () => false } } });

const appels: Appel[] = [];
let repondre: (a: Appel) => { status: number; body: unknown } = () => ({ status: 200, body: {} });
vi.stubGlobal("fetch", async (requete: Request) => {
  const appel = { path: new URL(requete.url).pathname, auth: requete.headers.get("Authorization") };
  appels.push(appel);
  const { status, body } = repondre(appel);
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
});

const EX = { id: "EX-3", name: "Séisme de nuit" };
const reel = () => {
  session.set("argos_auth", "1");
  session.set("argos_token", "jeton-reel");
  session.set("argos_session_user", '{"matricule":"x.test"}');
};
/** Recharge la page : les modules repartent de ce que l'onglet a gardé. */
const page = async () => {
  vi.resetModules();
  return { api: await import("@/lib/api"), seat: await import("@/lib/exercise-seat") };
};

beforeEach(() => {
  session.clear();
  appels.length = 0;
  assign.mockClear();
  reload.mockClear();
  repondre = () => ({ status: 200, body: {} });
});

describe("entrer dans un exercice et en revenir", () => {
  it("la place retient le scénario que l'exercice joue, d'un jeton à l'autre (ADR 0108)", async () => {
    reel();
    const { seat } = await page();
    // Ce que la station rend porte aussi l'aléa : la place n'en garde que la référence et le nom.
    const played = { id: "SIM-3", name: "Séisme du Haouz", hazard: "quake" };
    seat.takeSeat({ ...EX, scenario: played }, "un");
    expect(seat.exerciseSeat()?.scenario).toEqual({ id: "SIM-3", name: "Séisme du Haouz" });
    seat.takeSeat({ ...EX, scenario: { id: "SIM-3", name: "Séisme du Haouz" } }, "deux");
    expect(seat.exerciseSeat()).toMatchObject({ id: "EX-3", scenario: { id: "SIM-3" } });
    seat.leaveSeat("left");
    seat.takeSeat(EX, "trois");
    expect(seat.exerciseSeat()?.scenario).toBeNull();
  });


  it("met la session réelle de côté et la rend telle quelle", async () => {
    reel();
    const avant = new Map(session);
    const { seat } = await page();
    seat.takeSeat(EX, "jeton-exercice");
    expect(session.get("argos_token")).toBe("jeton-exercice");
    expect(seat.realToken()).toBe("jeton-reel");
    // Un rôle choisi pendant l'exercice n'en sort pas.
    session.set("argos_session_role", "wali");
    seat.leaveSeat("left");
    expect(seat.takeReturnNote()).toEqual({ why: "left", name: EX.name });
    expect(session).toEqual(avant);
    // Dit une fois.
    expect(seat.takeReturnNote()).toBeNull();
  });

  it("y rentrer garde la session réelle et l'heure de la première entrée", async () => {
    reel();
    const { seat } = await page();
    seat.takeSeat(EX, "un", new Date("2026-12-31T10:00:00Z"));
    seat.takeSeat(EX, "deux", new Date("2026-12-31T11:00:00Z"));
    expect(seat.realToken()).toBe("jeton-reel");
    expect(seat.exerciseSeat()).toMatchObject({ since: "2026-12-31T10:00:00.000Z", passAt: "2026-12-31T11:00:00.000Z" });
  });

  it("se déconnecter oublie les deux mondes", async () => {
    reel();
    const { seat } = await page();
    seat.takeSeat(EX, "jeton-exercice");
    seat.clearSeat();
    expect(session.size).toBe(0);
  });

  it("une place illisible vaut le réel", async () => {
    session.set("iris_exercice", "{");
    const { seat } = await page();
    expect(seat.exerciseSeat()).toBeNull();
    expect(seat.worldBase("http://poste.test")).toBe("http://poste.test");
  });
});

describe("à qui parle l'onglet", () => {
  it("dans le réel, à la station", async () => {
    reel();
    const { api } = await page();
    await api.api.getIncidents();
    expect(appels).toEqual([{ path: "/api/incidents", auth: "Bearer jeton-reel" }]);
  });

  it("dans un exercice, chaque monde reçoit son jeton et lui seul", async () => {
    reel();
    (await page()).seat.takeSeat(EX, "jeton-exercice");
    const { api } = await page();
    await api.api.getIncidents();
    await api.station.getNotices();
    await api.api.logoutReal();
    expect(appels).toEqual([
      { path: "/api/exercise-world/api/incidents", auth: "Bearer jeton-exercice" },
      { path: "/api/comms/notices", auth: "Bearer jeton-reel" },
      { path: "/api/auth/logout", auth: "Bearer jeton-reel" },
    ]);
  });

  it("se déconnecter depuis un exercice ferme aussi la session réelle", async () => {
    reel();
    (await page()).seat.takeSeat(EX, "jeton-exercice");
    await page();
    const { useArgos } = await import("@/lib/store");
    useArgos.getState().hydratePrefs();
    expect(useArgos.getState().exercise?.id).toBe(EX.id);
    useArgos.getState().logout();
    expect(session.size).toBe(0);
    expect(assign).toHaveBeenCalledWith("/");
    await vi.waitFor(() => expect(appels.filter((a) => a.path.endsWith("/auth/logout")).map((a) => a.path).sort()).toEqual(["/api/auth/logout", "/api/exercise-world/api/auth/logout"]));
  });
});

describe("l'exercice n'ouvre plus", () => {
  const refus = (code: string, status: number) => ({ status, body: { statusCode: status, code } });
  const entre = async (passAt: Date) => {
    reel();
    (await page()).seat.takeSeat(EX, "jeton-exercice", passAt);
    return page();
  };
  const ilYAUneHeure = () => new Date(Date.now() - 3_600_000);

  it("la station a redémarré : on y rentre sans rien demander", async () => {
    const { api, seat } = await entre(ilYAUneHeure());
    repondre = (a) => (a.path === "/api/exercises/EX-3/enter" ? { status: 200, body: { access_token: "neuf", exercise: EX } } : refus("exercise_pass", 401));
    await Promise.all([api.api.getIncidents(), api.api.getUnits()]);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(appels.filter((a) => a.path.endsWith("/enter"))).toEqual([{ path: "/api/exercises/EX-3/enter", auth: "Bearer jeton-reel" }]);
    expect(session.get("argos_token")).toBe("neuf");
    expect(seat.realToken()).toBe("jeton-reel");
    expect(assign).not.toHaveBeenCalled();
  });

  it("l'exercice est fermé : retour au réel, et on dit pourquoi", async () => {
    const { api, seat } = await entre(ilYAUneHeure());
    repondre = (a) => (a.path === "/api/exercises" ? { status: 200, body: { open: null, canRun: false, exercises: [] } } : a.path.endsWith("/enter") ? refus("Conflict", 409) : refus("exercise_closed", 503));
    await api.api.getIncidents();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(session.get("argos_token")).toBe("jeton-reel");
    expect(seat.takeReturnNote()).toEqual({ why: "closed", name: EX.name });
  });

  it("refusé juste après être entré : on n'insiste pas", async () => {
    const { api, seat } = await entre(new Date());
    repondre = (a) => (a.path === "/api/exercises" ? { status: 200, body: { open: { id: "EX-3" }, canRun: false, exercises: [] } } : refus("exercise_pass", 401));
    await api.api.getIncidents();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(appels.some((a) => a.path.endsWith("/enter"))).toBe(false);
    expect(seat.takeReturnNote()?.why).toBe("lost");
  });

  it("une panne ordinaire de l'exercice n'en fait pas sortir", async () => {
    const { api } = await entre(ilYAUneHeure());
    repondre = () => ({ status: 503, body: { statusCode: 503, message: "LLM indisponible" } });
    await api.api.getIncidents();
    await new Promise((fini) => setTimeout(fini, 5));
    expect(assign).not.toHaveBeenCalled();
    expect(session.get("argos_token")).toBe("jeton-exercice");
  });
});

describe("le registre", () => {
  it("la durée court jusqu'à la fermeture, ou jusqu'à maintenant", async () => {
    const { exerciseMinutes } = await import("@/lib/exercises");
    const openedAt = "2026-12-31T10:00:00Z";
    expect(exerciseMinutes({ openedAt, closedAt: "2026-12-31T11:30:00Z" }, 0)).toBe(90);
    expect(exerciseMinutes({ openedAt, closedAt: null }, Date.parse("2026-12-31T10:05:00Z"))).toBe(5);
    expect(exerciseMinutes({ openedAt, closedAt: null }, 0)).toBe(0);
  });

  it("le bandeau ne compte que les vraies alertes arrivées depuis l'entrée", async () => {
    const { realWaiting } = await import("@/lib/exercises");
    const avis = (kind: string, at: string) => ({ kind, at }) as Parameters<typeof realWaiting>[0][number];
    const lus = [avis("incident_declared", "2026-12-31T09:59:00Z"), avis("incident_declared", "2026-12-31T10:01:00Z"), avis("exercise", "2026-12-31T10:02:00Z")];
    expect(realWaiting(lus, [], "2026-12-31T10:00:00Z")).toEqual({ alerts: 1, flash: 0 });
  });
});
