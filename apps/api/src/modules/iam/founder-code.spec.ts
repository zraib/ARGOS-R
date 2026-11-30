import { Logger } from "@nestjs/common";
import { UsersService } from "@/modules/iam/users.service";

// ============================================================================
// Le code initial du fondateur en production : jamais le code de
// développement, et le registre ne sème aucun compte de démonstration.
// ============================================================================

describe("IAM — amorçage d'une station de production", () => {
  const saved = { ...process.env };

  afterEach(() => {
    process.env = { ...saved };
    jest.restoreAllMocks();
  });

  it("sans FOUNDER_INITIAL_CODE : un code tiré au hasard, donné dans le journal", () => {
    process.env.NODE_ENV = "production";
    delete process.env.FOUNDER_INITIAL_CODE;
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const users = new UsersService();

    expect(users.authenticate("m.zraib", "ARGOS-2026")).toBeNull();
    const logged = warn.mock.calls.map((c) => String(c[0])).join("\n");
    const code = /m\.zraib = ([A-Z0-9]{4}-[A-Z0-9]{4})/.exec(logged)?.[1];
    expect(code).toBeDefined();
    expect(users.authenticate("m.zraib", code!)?.mustChangePassword).toBe(true);
  });

  it("un code configuré trop court ou publié est refusé au profit d'un code aléatoire", () => {
    process.env.NODE_ENV = "production";
    process.env.FOUNDER_INITIAL_CODE = "ARGOS-2026";
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    expect(new UsersService().authenticate("m.zraib", "ARGOS-2026")).toBeNull();
  });

  it("SEED_DEMO_ACCOUNTS=on rouvre les comptes de démonstration (station de démonstration)", () => {
    process.env.NODE_ENV = "production";
    process.env.FOUNDER_INITIAL_CODE = "K7QP-3XMV";
    process.env.SEED_DEMO_ACCOUNTS = "on";
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    expect(new UsersService().authenticate("h.alami", "argos")).not.toBeNull();
  });

  it("en développement, rien ne change : code ARGOS-2026 et comptes de démonstration", () => {
    process.env.NODE_ENV = "development";
    const users = new UsersService();
    expect(users.authenticate("m.zraib", "ARGOS-2026")?.mustChangePassword).toBe(true);
    expect(users.authenticate("h.alami", "argos")).not.toBeNull();
  });
});
