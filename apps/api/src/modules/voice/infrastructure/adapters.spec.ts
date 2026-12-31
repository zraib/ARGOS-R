import { RealtimeService } from "@/modules/realtime/realtime.service";
import { CommsDirectory, RealtimeVoicePresence, initialsOf, voiceConfigFromEnv } from "@/modules/voice/infrastructure/adapters";

describe("Salles vocales — adaptateurs", () => {
  it("signe un participant de ses initiales, sans le grade", () => {
    expect(initialsOf("Cne. Y. Tazi")).toBe("YT");
    expect(initialsOf("Chraibi Nabil")).toBe("CN");
    expect(initialsOf("Lt-Col. Amrani Salma")).toBe("AS");
    expect(initialsOf("Bennani")).toBe("B");
    expect(initialsOf("...")).toBe("?");
  });

  it("nomme un compte comme le centre de communication : le grade devant l'identité", () => {
    const users = {
      list: () =>
        [
          { matricule: "o.chraibi", nom: "Chraibi", prenom: "Nabil", grade: "Colonel" },
          { matricule: "w.casa", nom: "Bennani", prenom: "Karim" },
        ] as never,
    };
    const dir = new CommsDirectory(users);
    expect(dir.identityOf("o.chraibi")).toEqual({ name: "Colonel Chraibi Nabil", initials: "CN" });
    expect(dir.identityOf("w.casa")).toEqual({ name: "Bennani Karim", initials: "BK" });
    expect(dir.identityOf("t-poste")).toEqual({ name: "t-poste", initials: "TP" });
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
