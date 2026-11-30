import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ============================================================================
// Les canaux et les messages vivaient seulement en mémoire : un redémarrage de
// la station effaçait la conversation des opérations. Ils passent désormais
// par l'instantané `comms` et survivent au redémarrage.
// ============================================================================

describe("Comms — canaux et messages survivent au redémarrage", () => {
  const saved = { ...process.env };

  beforeAll(() => {
    process.env.STATE_SNAPSHOT = "on";
    process.env.DEV_DATA_DIR = mkdtempSync(join(tmpdir(), "argos-comms-"));
  });

  afterAll(() => {
    process.env = { ...saved };
  });

  it("un message, un canal créé et une conversation directe sont relus après redémarrage", () => {
    jest.isolateModules(() => {
      // Chargés APRÈS avoir posé DEV_DATA_DIR : dev-store lit le dossier à l'import.
      const { flushDevState } = require("@/common/dev-store") as typeof import("@/common/dev-store");
      const { CommsService } = require("@/modules/domain/comms.service") as typeof import("@/modules/domain/comms.service");

      const avant = new CommsService();
      const sent = avant.addMessage("c1", { who: "Cdt. H. Alami", author: "h.alami", initials: "HA", av: "", txt: "Point de 08h00 maintenu." });
      const canal = avant.addChannel("g1", "Relève de nuit");
      const { channel: direct } = avant.channelForDirect({ matricule: "h.alami", nom: "Cdt. H. Alami" }, { matricule: "y.tazi", nom: "Cne. Y. Tazi" });
      avant.addMessage(direct.id, { who: "Cdt. H. Alami", author: "h.alami", initials: "HA", av: "", txt: "Message privé." });
      flushDevState();

      // « Redémarrage » : une nouvelle instance relit l'instantané.
      const apres = new CommsService();
      const vue = apres.all("h.alami");
      expect(vue.messages.c1.map((m) => m.txt)).toContain("Point de 08h00 maintenu.");
      expect(apres.findChannel(canal.id)?.name).toBe("relève-de-nuit");
      expect(vue.messages[direct.id].map((m) => m.txt)).toEqual(["Message privé."]);
      // La conversation directe reste invisible pour un tiers après relecture.
      expect(apres.all("n.fassi").messages[direct.id]).toBeUndefined();

      // Les identifiants continuent de croître après le redémarrage.
      const suivant = apres.addMessage("c1", { who: "Cne. Y. Tazi", author: "y.tazi", initials: "YT", av: "", txt: "Reçu." });
      expect(suivant.id).toBeGreaterThan(sent.id);
    });
  });
});
