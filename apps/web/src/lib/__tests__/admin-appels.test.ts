import { describe, expect, it } from "vitest";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";
import { estConnexion, filtrerJournal } from "@/app/administration/_parts/journal";
import { ADMIN_FR } from "@/lib/i18n/areas/admin.fr";
import { ADMIN_EN } from "@/lib/i18n/areas/admin.en";
import { ADMIN_AR } from "@/lib/i18n/areas/admin.ar";

// ============================================================================
// Administration — issue d'un appel au serveur, et tri du journal d'audit.
//
// Un réglage ne s'applique à l'écran qu'une fois son écriture confirmée : tout
// repose sur la lecture juste de ce que rend le client d'API, qui ne lève rien
// sur un refus.
// ============================================================================

describe("issueDe — comment un appel a fini", () => {
  it("une réponse sans erreur est une réussite, avec ses données", async () => {
    const issue = await issueDe(async () => ({ data: { seismic: true }, response: { status: 200 } }));
    expect(issue).toEqual({ ok: true, data: { seismic: true } });
  });

  it("un refus rapporté dans `error` est un échec, avec son code HTTP", async () => {
    const issue = await issueDe(async () => ({ error: { message: "Flag inconnu" }, response: { status: 404 } }));
    expect(issue).toEqual({ ok: false, code: 404 });
  });

  it("un refus au corps vide reste un échec", async () => {
    expect(await issueDe(async () => ({ error: "", response: { status: 403 } }))).toEqual({ ok: false, code: 403 });
    expect(await issueDe(async () => ({ response: { status: 500 } }))).toEqual({ ok: false, code: 500 });
  });

  it("une panne de liaison ne lève pas : échec, code 0", async () => {
    const issue = await issueDe(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(issue).toEqual({ ok: false, code: 0 });
  });
});

describe("messageEchec — la phrase d'une écriture échouée", () => {
  it.each([
    ["fr", ADMIN_FR],
    ["en", ADMIN_EN],
    ["ar", ADMIN_AR],
  ] as const)("un refus donne son code, un serveur muet invite à vérifier la liaison (%s)", (_langue, d) => {
    const refus = messageEchec(d, 404);
    expect(refus).toContain("404");
    expect(refus).not.toContain("{code}");
    expect(messageEchec(d, 0)).toBe(d.save_unreachable);
  });
});

describe("journal d'audit — mouvements de session et gestes", () => {
  const entree = (seq: number, path: string) => ({ seq, path });

  it("connexion, jeton de développement, choix du rôle et déconnexion sont des mouvements de session", () => {
    for (const path of ["/api/auth/login", "/api/auth/login?next=1", "/api/auth/login/", "/api/auth/dev-token", "/api/auth/select-role", "/api/auth/logout", "/auth/login"]) {
      expect(estConnexion({ path }), path).toBe(true);
    }
  });

  it("les autres écritures sont des gestes, y compris celles du compte lui-même", () => {
    for (const path of ["/api/auth/change-password", "/api/auth/password-reset-request", "/api/auth/profile", "/api/flags/seismic", "/api/iam/role-features/strategic", "/api/iam/users"]) {
      expect(estConnexion({ path }), path).toBe(false);
    }
  });

  it("chaque filtre garde l'ordre reçu, et les deux moitiés font le tout", () => {
    const journal = [entree(5, "/api/auth/login"), entree(4, "/api/flags/seismic"), entree(3, "/api/auth/select-role"), entree(2, "/api/iam/users"), entree(1, "/api/auth/login")];
    expect(filtrerJournal(journal, "actions").map((e) => e.seq)).toEqual([4, 2]);
    expect(filtrerJournal(journal, "connexions").map((e) => e.seq)).toEqual([5, 3, 1]);
    expect(filtrerJournal(journal, "tout")).toEqual(journal);
  });
});
