import { describe, expect, it } from "vitest";
import {
  SPEAKING_HOLD_MS,
  goneKeys,
  levelOf,
  micProblem,
  micSupport,
  myStanding,
  newSession,
  peerKey,
  roomOf,
  roomsFromBoard,
  serverProblem,
  speakingNow,
  withRoom,
  type VoiceParticipant,
} from "@/lib/voice";

const p = (matricule: string, session: string, extra: Partial<VoiceParticipant> = {}): VoiceParticipant => ({
  matricule,
  session,
  name: matricule,
  initials: matricule.slice(0, 2).toUpperCase(),
  muted: false,
  joinedAt: "2026-12-15T08:00:00.000Z",
  ...extra,
});

describe("salles vocales — règles du poste", () => {
  it("tire une session de 16 caractères sûrs, et deux sessions différentes", () => {
    const s = newSession();
    expect(s).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(newSession()).not.toBe(s);
    expect(newSession((b) => b.fill(65))).toBe("B".repeat(16));
  });

  it("une clé de participant : le compte (sans casse) et l'onglet", () => {
    expect(peerKey({ matricule: "Y.Tazi", session: "abc" })).toBe("y.tazi|abc");
  });

  it("tient les salles : lecture du serveur, événement, salle où l'on est", () => {
    const rooms = roomsFromBoard({ rooms: [{ channelId: "v1", participants: [p("a", "s1")] }, { channelId: "v2", participants: [] }] });
    expect(Object.keys(rooms)).toEqual(["v1"]);
    const apres = withRoom(rooms, "v2", [p("b", "s2")]);
    expect(Object.keys(apres).sort()).toEqual(["v1", "v2"]);
    expect(withRoom(apres, "v1", [])).toEqual({ v2: [p("b", "s2")] });
    expect(roomOf(apres, "B")).toBe("v2");
    expect(roomOf(apres, "c")).toBeUndefined();
    expect(roomOf(apres, undefined)).toBeUndefined();
  });

  it("dit si je suis toujours là, remplacé par un autre onglet, ou sorti", () => {
    const me = { matricule: "a.alami", session: "s1" };
    expect(myStanding([p("A.Alami", "s1"), p("b", "s2")], me)).toBe("present");
    expect(myStanding([p("a.alami", "s9")], me)).toBe("elsewhere");
    expect(myStanding([p("b", "s2")], me)).toBe("dropped");
  });

  it("trouve les liaisons à fermer : partis, ou revenus sous une autre session", () => {
    const avant = [peerKey(p("b", "s2")), peerKey(p("c", "s3"))];
    expect(goneKeys(avant, [p("b", "s2"), p("c", "s4")])).toEqual(["c|s3"]);
    expect(goneKeys(avant, [])).toEqual(avant);
  });

  it("lit l'aptitude du navigateur et les refus du micro", () => {
    expect(micSupport({ isSecureContext: false, hasGetUserMedia: true, hasPeerConnection: true })).toBe("insecure");
    expect(micSupport({ isSecureContext: true, hasGetUserMedia: false, hasPeerConnection: true })).toBe("unsupported");
    expect(micSupport({ isSecureContext: true, hasGetUserMedia: true, hasPeerConnection: true })).toBe("ok");
    expect(micProblem({ name: "NotAllowedError" })).toBe("mic_denied");
    expect(micProblem({ name: "NotFoundError" })).toBe("mic_missing");
    expect(micProblem({ name: "NotReadableError" })).toBe("mic_busy");
    expect(micProblem(new Error("?"))).toBe("unsupported");
  });

  it("lit les refus du serveur", () => {
    expect(serverProblem(403)).toBe("forbidden");
    expect(serverProblem(404)).toBe("missing");
    expect(serverProblem(409)).toBe("full");
    expect(serverProblem(500)).toBe("network");
    expect(serverProblem(undefined)).toBe("network");
  });

  it("mesure le niveau sonore, et garde l'anneau allumé un instant après la dernière syllabe", () => {
    expect(levelOf([])).toBe(0);
    expect(levelOf(new Uint8Array(64).fill(128))).toBe(0);
    expect(levelOf([0, 255, 0, 255])).toBeGreaterThan(0.9);
    const fort = speakingNow(0.2, 0, 1000);
    expect(fort).toEqual({ speaking: true, lastLoudAt: 1000 });
    expect(speakingNow(0, fort.lastLoudAt, 1000 + SPEAKING_HOLD_MS - 1).speaking).toBe(true);
    expect(speakingNow(0, fort.lastLoudAt, 1000 + SPEAKING_HOLD_MS + 1).speaking).toBe(false);
  });
});
