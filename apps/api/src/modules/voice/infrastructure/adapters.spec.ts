import { RealtimeService } from "@/modules/realtime/realtime.service";
import { CommsVoiceDirectory, RealtimeVoiceEvents, RealtimeVoicePresence, voiceConfigFromEnv } from "@/modules/voice/infrastructure/adapters";

describe("Salles vocales — adaptateurs", () => {
  it("nomme un participant comme le centre de communication le signe", () => {
    const dir = new CommsVoiceDirectory({ signatureOf: () => "Commissaire divisionnaire Nabil Chraibi", initialsOf: () => "NC" });
    expect(dir.identityOf("o.chraibi")).toEqual({ name: "Commissaire divisionnaire Nabil Chraibi", initials: "NC" });
  });

  it("ne montre qui parle dans un canal qu'à ceux qui le lisent", () => {
    const sent: unknown[] = [];
    const events = new RealtimeVoiceEvents({ readers: (id) => (id === "n-commandement" ? ["a.berrami"] : []) }, { emitTo: (to, e) => void sent.push([to, e]) });
    events.roomChanged("n-commandement", []);
    expect(sent).toEqual([[["a.berrami"], { kind: "voice", channelId: "n-commandement", participants: [] }]]);
  });

  it("lit les réglages de l'environnement et signale ce qui est illisible", () => {
    const warnings: string[] = [];
    expect(voiceConfigFromEnv({ VOICE_ICE_SERVERS: "stun:stun.local:3478", VOICE_MAX_PER_ROOM: "6" }, (m) => warnings.push(m))).toEqual({
      iceServers: [{ urls: "stun:stun.local:3478" }],
      maxPerRoom: 6,
    });
    expect(warnings).toEqual([]);
    expect(voiceConfigFromEnv({ VOICE_ICE_SERVERS: "http://x", VOICE_MAX_PER_ROOM: "99" }, (m) => warnings.push(m))).toEqual({ iceServers: [], maxPerRoom: 8 });
    expect(warnings).toHaveLength(2);
  });

  it("dit quand la dernière liaison d'un onglet se ferme, et seulement alors", () => {
    const realtime = new RealtimeService();
    const presence = new RealtimeVoicePresence(realtime);
    const closed: string[] = [];
    presence.onTabClosed((tab) => closed.push(tab));
    const first = realtime.open("a.alami", "pco_operations", "tabA0001");
    const second = realtime.open("a.alami", "pco_operations", "tabA0001");
    const other = realtime.open("a.alami", "pco_operations", "tabA0002");
    const untagged = realtime.open("a.alami", "pco_operations");
    expect(presence.isTabOpen("tabA0001")).toBe(true);
    first.close();
    expect(closed).toEqual([]);
    second.close();
    expect(closed).toEqual(["tabA0001"]);
    expect(presence.isTabOpen("tabA0001")).toBe(false);
    untagged.close();
    expect(closed).toEqual(["tabA0001"]);
    other.close();
    expect(closed).toEqual(["tabA0001", "tabA0002"]);
    realtime.onModuleDestroy();
  });
});
