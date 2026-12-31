import type { IamSnapshot, IamStore } from "@/modules/iam/iam.store";
import { UsersService, type ManagedUser } from "@/modules/iam/users.service";
import { isSealedCode, openCode, sealCode } from "@/modules/iam/temp-code-seal";

// ============================================================================
// Un code provisoire ouvre un compte : il ne doit jamais être lisible dans la
// base ni dans une sauvegarde. Il est scellé avec le secret de la station, et
// l'administrateur peut toujours le relire pour le remettre.
// ============================================================================

class MemoryIamStore implements IamStore {
  saved: IamSnapshot | null = null;
  async load(): Promise<IamSnapshot | null> {
    return this.saved ? structuredClone(this.saved) : null;
  }
  async save(snapshot: IamSnapshot): Promise<void> {
    this.saved = structuredClone(snapshot);
  }
}

const enAttente = (over: Partial<ManagedUser> = {}): ManagedUser => ({
  id: "u-x",
  matricule: "x.ray",
  nom: "Ray",
  roles: ["pco_operations"],
  passwordChanged: false,
  tempPassword: "ABCD-EFGH",
  activatedByAdmin: true,
  disabled: false,
  online: false,
  createdBy: "système",
  createdAt: "2026-11-30T08:00:00Z",
  lastLogin: null,
  ...over,
});

describe("Codes provisoires scellés", () => {
  const secret = process.env.AUTH_DEV_SECRET;
  afterEach(() => {
    if (secret === undefined) delete process.env.AUTH_DEV_SECRET;
    else process.env.AUTH_DEV_SECRET = secret;
  });

  it("scellé, le code ne se lit plus, et s'ouvre avec le même secret", () => {
    const sealed = sealCode("ABCD-EFGH");
    expect(isSealedCode(sealed)).toBe(true);
    expect(sealed).not.toContain("ABCD");
    expect(openCode(sealed)).toBe("ABCD-EFGH");
    expect(sealCode("ABCD-EFGH")).not.toBe(sealed);
  });

  it("un autre secret ne l'ouvre pas : le compte n'est pas ouvert par erreur", () => {
    process.env.AUTH_DEV_SECRET = "secret-de-la-station-numero-un-assez-long";
    const sealed = sealCode("ABCD-EFGH");
    process.env.AUTH_DEV_SECRET = "secret-de-la-station-numero-deux-assez-long";
    expect(openCode(sealed)).toBeNull();
  });

  it("un code hérité en clair est scellé au chargement ; connexion et « Afficher le code » marchent", async () => {
    const store = new MemoryIamStore();
    store.saved = { users: [enAttente()], roleFeatures: undefined as unknown as IamSnapshot["roleFeatures"] };
    const svc = new UsersService(store);
    await svc.onModuleInit();
    await svc.flushed();

    const stocke = store.saved.users.find((u) => u.matricule === "x.ray")?.tempPassword;
    expect(isSealedCode(stocke)).toBe(true);
    expect(JSON.stringify(store.saved)).not.toContain("ABCD-EFGH");

    expect(svc.authenticate("x.ray", "ABCD-EFGH")).not.toBeNull();
    expect(svc.authenticate("x.ray", "WXYZ-0000")).toBeNull();
  });

  it("un code régénéré est rendu en clair une fois, et stocké scellé", async () => {
    const store = new MemoryIamStore();
    const svc = new UsersService(store);
    await svc.onModuleInit();
    const { user, tempPassword } = svc.create("superadmin", "m.zraib", { matricule: "n.test", nom: "Test", roles: ["pct_chef"] });
    await svc.flushed();

    expect(tempPassword).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(JSON.stringify(store.saved)).not.toContain(tempPassword);
    expect(svc.revealCode("superadmin", user.id).tempPassword).toBe(tempPassword);
  });
});
