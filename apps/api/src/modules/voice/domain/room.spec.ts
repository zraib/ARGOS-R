import {
  VOICE_LIMITS,
  VoiceForbiddenError,
  VoiceNotFoundError,
  VoiceStateError,
  VoiceValidationError,
  assertJoinable,
  assertSignalRoute,
  joinRoom,
  leaveEverywhere,
  leaveRoom,
  parseIceServers,
  parseMaxPerRoom,
  pruneRooms,
  readSession,
  readSignal,
  setMuted,
  type VoiceRooms,
} from "@/modules/voice/domain/room";

const AT = "2026-12-15T08:00:00.000Z";
const A = { matricule: "a.alami", name: "Cdt. Alami", initials: "AL", session: "sessionA1" };
const B = { matricule: "b.bennani", name: "Cne. Bennani", initials: "BE", session: "sessionB1" };

describe("Salles vocales — domaine", () => {
  it("lit une session sûre et refuse le reste", () => {
    expect(readSession(" abcDEF12_- ")).toBe("abcDEF12_-");
    for (const bad of ["court", "a".repeat(VOICE_LIMITS.sessionMax + 1), "avec espace", "../../etc", 42, undefined]) {
      expect(() => readSession(bad)).toThrow(VoiceValidationError);
    }
  });

  it("n'admet que dans une salle vocale existante, non archivée, dont on est membre si elle est restreinte", () => {
    expect(() => assertJoinable(undefined, "a.alami")).toThrow(VoiceNotFoundError);
    expect(() => assertJoinable({ id: "c1", kind: "text" }, "a.alami")).toThrow(VoiceNotFoundError);
    expect(() => assertJoinable({ id: "v1", kind: "voice", archived: true }, "a.alami")).toThrow(VoiceStateError);
    expect(() => assertJoinable({ id: "v1", kind: "voice", members: ["b.bennani"] }, "a.alami")).toThrow(VoiceForbiddenError);
    expect(assertJoinable({ id: "v1", kind: "voice", members: ["A.Alami"] }, "a.alami").id).toBe("v1");
    expect(assertJoinable({ id: "v1", kind: "voice" }, "a.alami").id).toBe("v1");
  });

  it("fait entrer, refuse une salle pleine sans rien toucher, et ne compte pas deux fois la même session", () => {
    let rooms: VoiceRooms = {};
    ({ rooms } = joinRoom(rooms, "v1", A, AT, 2));
    const again = joinRoom(rooms, "v1", A, "2026-12-15T09:00:00.000Z", 2);
    expect(again.changed).toEqual([]);
    expect(again.rooms.v1).toEqual([{ ...A, muted: false, joinedAt: AT }]);
    ({ rooms } = joinRoom(rooms, "v1", B, AT, 2));
    expect(rooms.v1.map((p) => p.matricule)).toEqual(["a.alami", "b.bennani"]);
    const avant = rooms;
    expect(() => joinRoom(rooms, "v1", { matricule: "c.chraibi", name: "C", initials: "C", session: "sessionC1" }, AT, 2)).toThrow(VoiceStateError);
    expect(rooms).toBe(avant);
  });

  it("un compte n'est que dans une salle et d'un onglet : rejoindre ailleurs ou d'un autre onglet remplace", () => {
    let rooms: VoiceRooms = {};
    ({ rooms } = joinRoom(rooms, "v1", A, AT, 8));
    ({ rooms } = joinRoom(rooms, "v1", B, AT, 8));
    const ailleurs = joinRoom(rooms, "v2", A, AT, 8);
    expect(ailleurs.changed.sort()).toEqual(["v1", "v2"]);
    expect(ailleurs.rooms.v1.map((p) => p.matricule)).toEqual(["b.bennani"]);
    expect(ailleurs.rooms.v2.map((p) => p.matricule)).toEqual(["a.alami"]);
    // Autre onglet, même salle : la nouvelle session remplace l'ancienne.
    const onglet = joinRoom(ailleurs.rooms, "v2", { ...A, session: "sessionA2" }, AT, 8);
    expect(onglet.changed).toEqual(["v2"]);
    expect(onglet.rooms.v2.map((p) => p.session)).toEqual(["sessionA2"]);
    // L'ancien onglet qui sort ne fait pas sortir son remplaçant.
    expect(leaveRoom(onglet.rooms, "v2", "a.alami", "sessionA1").changed).toBe(false);
    const sorti = leaveRoom(onglet.rooms, "v2", "a.alami", "sessionA2");
    expect(sorti.changed).toBe(true);
    expect(sorti.rooms.v2).toBeUndefined();
  });

  it("coupe et rouvre le micro de sa seule session ; hors de la salle, 409", () => {
    let rooms: VoiceRooms = {};
    ({ rooms } = joinRoom(rooms, "v1", A, AT, 8));
    const coupe = setMuted(rooms, "v1", "a.alami", A.session, true);
    expect(coupe.changed).toBe(true);
    expect(coupe.rooms.v1[0].muted).toBe(true);
    expect(setMuted(coupe.rooms, "v1", "a.alami", A.session, true).changed).toBe(false);
    expect(() => setMuted(rooms, "v1", "a.alami", "autreSession", true)).toThrow(VoiceStateError);
    expect(() => setMuted(rooms, "v1", "b.bennani", B.session, true)).toThrow(VoiceStateError);
  });

  it("ne relaie qu'entre deux sessions présentes de la même salle, jamais à soi-même", () => {
    let rooms: VoiceRooms = {};
    ({ rooms } = joinRoom(rooms, "v1", A, AT, 8));
    ({ rooms } = joinRoom(rooms, "v1", B, AT, 8));
    const route = assertSignalRoute(rooms, "v1", { matricule: "a.alami", session: A.session }, { matricule: "B.Bennani", session: B.session });
    expect(route.to.matricule).toBe("b.bennani");
    expect(() => assertSignalRoute(rooms, "v1", A, { matricule: "a.alami", session: "sessionA9" })).toThrow(VoiceValidationError);
    expect(() => assertSignalRoute(rooms, "v1", { ...A, session: "sessionA9" }, B)).toThrow(VoiceStateError);
    expect(() => assertSignalRoute(rooms, "v1", A, { ...B, session: "sessionB9" })).toThrow(VoiceStateError);
    expect(() => assertSignalRoute(rooms, "v2", A, B)).toThrow(VoiceStateError);
  });

  it("vérifie la forme d'un message : une description OU un candidat, de taille plausible", () => {
    expect(readSignal({ description: { type: "offer", sdp: "v=0", extra: 1 } })).toEqual({ description: { type: "offer", sdp: "v=0" } });
    expect(readSignal({ candidate: { candidate: "candidate:1 1 udp 1 10.0.0.2 5000 typ host", sdpMid: "0", sdpMLineIndex: 0 } })).toEqual({
      candidate: { candidate: "candidate:1 1 udp 1 10.0.0.2 5000 typ host", sdpMid: "0", sdpMLineIndex: 0 },
    });
    expect(readSignal({ candidate: { candidate: "" } })).toEqual({ candidate: { candidate: "", sdpMid: null, sdpMLineIndex: null } });
    for (const bad of [
      {},
      { description: { type: "offer", sdp: "v=0" }, candidate: { candidate: "x" } },
      { description: { type: "pranswer", sdp: "v=0" } },
      { description: { type: "offer", sdp: "x".repeat(VOICE_LIMITS.sdp + 1) } },
      { candidate: { candidate: "x".repeat(VOICE_LIMITS.candidate + 1) } },
      { candidate: { candidate: "x", sdpMLineIndex: -1 } },
      { candidate: { candidate: "x", sdpMid: 3 } },
    ]) {
      expect(() => readSignal(bad)).toThrow(VoiceValidationError);
    }
  });

  it("sort un compte de partout, et oublie les salles dont le canal a disparu", () => {
    let rooms: VoiceRooms = {};
    ({ rooms } = joinRoom(rooms, "v1", A, AT, 8));
    ({ rooms } = joinRoom(rooms, "v2", B, AT, 8));
    const parti = leaveEverywhere(rooms, "A.ALAMI");
    expect(parti.changed).toEqual(["v1"]);
    expect(Object.keys(parti.rooms)).toEqual(["v2"]);
    const tri = pruneRooms(rooms, (id) => id === "v1");
    expect(tri.dropped).toEqual(["v2"]);
    expect(Object.keys(tri.rooms)).toEqual(["v1"]);
    expect(pruneRooms(rooms, () => true).rooms).toBe(rooms);
  });

  it("lit les serveurs STUN/TURN de l'environnement, en liste JSON ou en adresses séparées par des virgules", () => {
    expect(parseIceServers(undefined)).toEqual({ servers: [], invalid: false });
    expect(parseIceServers(" stun:stun.local:3478, turns:turn.local:5349 ")).toEqual({
      servers: [{ urls: "stun:stun.local:3478" }, { urls: "turns:turn.local:5349" }],
      invalid: false,
    });
    expect(parseIceServers('[{"urls":["turn:turn.local:3478"],"username":"iris","credential":"s3cret"}]')).toEqual({
      servers: [{ urls: ["turn:turn.local:3478"], username: "iris", credential: "s3cret" }],
      invalid: false,
    });
    for (const bad of ["http://stun.local", "[{]", '[{"urls":"ftp:x"}]', '{"urls":"stun:x"}']) {
      expect(parseIceServers(bad)).toEqual({ servers: [], invalid: true });
    }
  });

  it("borne la taille des salles", () => {
    expect(parseMaxPerRoom(undefined)).toEqual({ max: VOICE_LIMITS.maxPerRoom, invalid: false });
    expect(parseMaxPerRoom("4")).toEqual({ max: 4, invalid: false });
    for (const bad of ["1", "17", "huit", "4.5"]) expect(parseMaxPerRoom(bad)).toEqual({ max: VOICE_LIMITS.maxPerRoom, invalid: true });
  });
});
