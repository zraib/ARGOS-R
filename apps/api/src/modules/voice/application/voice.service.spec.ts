import { VoiceService } from "@/modules/voice/application/voice.service";
import { VOICE_LIMITS, VoiceNotFoundError, VoiceStateError, type VoiceChannelInfo, type VoiceParticipant } from "@/modules/voice/domain/room";
import type { VoiceChannels, VoiceClock, VoiceEvents, VoicePresence, VoiceSignalEvent } from "@/modules/voice/ports/voice.ports";

/** Le décor : deux salles, un canal texte, des onglets reliés et une horloge que le test conduit. */
function setup(opts: { max?: number } = {}) {
  const channels = new Map<string, VoiceChannelInfo>([
    ["c1", { id: "c1", kind: "text" }],
    ["v1", { id: "v1", kind: "voice" }],
    ["v2", { id: "v2", kind: "voice", members: ["a.alami"] }],
  ]);
  const channelsPort: VoiceChannels = {
    find: (id) => channels.get(id),
    voiceRoomIds: () => [...channels.values()].filter((c) => c.kind === "voice").map((c) => c.id),
  };
  const rooms: { channelId: string; participants: string[] }[] = [];
  const signals: { to: string; event: VoiceSignalEvent }[] = [];
  const events: VoiceEvents = {
    roomChanged: (channelId, participants: readonly VoiceParticipant[]) => rooms.push({ channelId, participants: participants.map((p) => p.matricule) }),
    signal: (to, event) => signals.push({ to, event }),
  };
  const tabs = new Set<string>();
  let closed: (tab: string) => void = () => undefined;
  const presence: VoicePresence = { isTabOpen: (t) => tabs.has(t), onTabClosed: (l) => (closed = l) };
  const timers: { ms: number; fn: () => void; cancelled: boolean }[] = [];
  const clock: VoiceClock = {
    now: () => new Date("2026-12-15T08:00:00.000Z"),
    after: (ms, fn) => {
      const t = { ms, fn, cancelled: false };
      timers.push(t);
      return () => (t.cancelled = true);
    },
  };
  const service = new VoiceService(
    channelsPort,
    { identityOf: (u) => ({ name: `Nom de ${u}`, initials: u.slice(0, 2).toUpperCase() }) },
    events,
    presence,
    clock,
    { iceServers: [{ urls: "stun:stun.local:3478" }], maxPerRoom: opts.max ?? 8 },
  );
  const fire = () => {
    for (const t of timers.splice(0)) if (!t.cancelled) t.fn();
  };
  return { service, channels, rooms, signals, tabs, closeTab: (t: string) => { tabs.delete(t); closed(t); }, timers, fire };
}

const a = { username: "a.alami" };
const b = { username: "b.bennani" };

describe("Salles vocales — cas d'usage", () => {
  it("sert chaque salle vocale avec ses participants et les réglages de la station", () => {
    const { service, tabs } = setup();
    tabs.add("tabA0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    const board = service.board();
    expect(board.rooms.map((r) => [r.channelId, r.participants.map((p) => p.name)])).toEqual([
      ["v1", ["Nom de a.alami"]],
      ["v2", []],
    ]);
    expect(board.iceServers).toEqual([{ urls: "stun:stun.local:3478" }]);
    expect(board.maxPerRoom).toBe(8);
  });

  it("l'entrée rend les présents et prévient tous les postes ; sortir de même", () => {
    const { service, rooms, tabs } = setup();
    tabs.add("tabA0001").add("tabB0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    const joined = service.join(b, "v1", "sessionB1", "tabB0001");
    expect(joined.session).toBe("sessionB1");
    expect(joined.participants.map((p) => p.matricule)).toEqual(["a.alami", "b.bennani"]);
    expect(joined.iceServers).toHaveLength(1);
    expect(rooms).toEqual([
      { channelId: "v1", participants: ["a.alami"] },
      { channelId: "v1", participants: ["a.alami", "b.bennani"] },
    ]);
    expect(service.leave(a, "v1", "sessionA1").participants.map((p) => p.matricule)).toEqual(["b.bennani"]);
    expect(rooms).toHaveLength(3);
    // Sortir une seconde fois ne prévient personne.
    service.leave(a, "v1", "sessionA1");
    expect(rooms).toHaveLength(3);
  });

  it("refuse un canal texte, une salle inconnue et une salle pleine", () => {
    const { service, tabs } = setup({ max: 1 });
    tabs.add("tabA0001").add("tabB0001");
    expect(() => service.join(a, "c1", "sessionA1", "tabA0001")).toThrow(VoiceNotFoundError);
    expect(() => service.join(a, "v9", "sessionA1", "tabA0001")).toThrow(VoiceNotFoundError);
    service.join(a, "v1", "sessionA1", "tabA0001");
    expect(() => service.join(b, "v1", "sessionB1", "tabB0001")).toThrow(VoiceStateError);
  });

  it("relaie un message à la seule session visée, avec le nom de l'expéditeur", () => {
    const { service, signals, tabs } = setup();
    tabs.add("tabA0001").add("tabB0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    service.join(b, "v1", "sessionB1", "tabB0001");
    service.signal(b, "v1", { session: "sessionB1", to: { matricule: "a.alami", session: "sessionA1" }, description: { type: "offer", sdp: "v=0" } });
    expect(signals).toEqual([
      {
        to: "a.alami",
        event: {
          channelId: "v1",
          from: { matricule: "b.bennani", session: "sessionB1", name: "Nom de b.bennani" },
          toSession: "sessionA1",
          description: { type: "offer", sdp: "v=0" },
        },
      },
    ]);
    expect(() =>
      service.signal(b, "v1", { session: "sessionB1", to: { matricule: "a.alami", session: "ancienne1" }, candidate: { candidate: "x" } }),
    ).toThrow(VoiceStateError);
  });

  it("un onglet dont la liaison tombe garde sa place pendant le sursis, puis sort s'il ne s'est pas relié", () => {
    const { service, tabs, closeTab, timers, fire } = setup();
    tabs.add("tabA0001").add("tabB0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    service.join(b, "v1", "sessionB1", "tabB0001");
    closeTab("tabA0001");
    expect(timers.map((t) => t.ms)).toEqual([VOICE_LIMITS.graceMs]);
    // Relié à temps : il reste.
    tabs.add("tabA0001");
    fire();
    expect(service.board().rooms[0].participants.map((p) => p.matricule)).toEqual(["a.alami", "b.bennani"]);
    // Tombé pour de bon : il sort, même si son compte reste ouvert dans un autre onglet.
    tabs.add("tabA0002");
    closeTab("tabA0001");
    fire();
    expect(service.board().rooms[0].participants.map((p) => p.matricule)).toEqual(["b.bennani"]);
    // Un onglet qui ne tient aucune place n'arme rien.
    closeTab("tabC0001");
    closeTab("tabA0002");
    expect(timers).toHaveLength(0);
  });

  it("rentré depuis un autre onglet pendant le sursis, il garde la nouvelle place", () => {
    const { service, tabs, closeTab, timers, fire } = setup();
    tabs.add("tabA0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    closeTab("tabA0001");
    tabs.add("tabA0002");
    service.join(a, "v1", "sessionA2", "tabA0002");
    expect(timers.filter((t) => !t.cancelled)).toHaveLength(0);
    fire();
    expect(service.board().rooms[0].participants.map((p) => p.session)).toEqual(["sessionA2"]);
  });

  it("sortir annule le sursis", () => {
    const { service, tabs, closeTab, timers } = setup();
    tabs.add("tabA0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    closeTab("tabA0001");
    service.leave(a, "v1", "sessionA1");
    expect(timers.filter((t) => !t.cancelled)).toHaveLength(0);
  });

  it("entré sans liaison temps réel, le compte ressort à la fin du sursis", () => {
    const { service, timers, fire } = setup();
    service.join(a, "v1", "sessionA1", "tabA0001");
    expect(timers).toHaveLength(1);
    fire();
    expect(service.board().rooms[0].participants).toEqual([]);
  });

  it("oublie la salle d'un canal supprimé", () => {
    const { service, channels, tabs, rooms } = setup();
    tabs.add("tabA0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    channels.delete("v1");
    expect(service.board().rooms.map((r) => r.channelId)).toEqual(["v2"]);
    expect(rooms.at(-1)).toEqual({ channelId: "v1", participants: [] });
    expect(() => service.join(a, "v1", "sessionA1", "tabA0001")).toThrow(VoiceNotFoundError);
  });

  it("micro coupé : la salle le voit ; un compte hors de la salle ne peut pas le dire", () => {
    const { service, tabs } = setup();
    tabs.add("tabA0001");
    service.join(a, "v1", "sessionA1", "tabA0001");
    expect(service.mute(a, "v1", "sessionA1", true).participants[0].muted).toBe(true);
    expect(() => service.mute(b, "v1", "sessionB1", true)).toThrow(VoiceStateError);
  });
});
