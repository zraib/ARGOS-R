import type { IamSnapshot, IamStore } from "@/modules/iam/iam.store";
import { UsersService } from "@/modules/iam/users.service";
import { FEATURE_GRANTS, defaultRoleFeatures, roleHasPermission } from "@/shared/permissions";

// ============================================================================
// Un module ouvert à un rôle APRÈS la mise en service d'une station doit
// apparaître dans son menu, même si la station a enregistré sa matrice
// rôle → fonctionnalités avant. La case s'ouvre une fois ; si le Super
// Administrateur la referme ensuite, elle reste fermée.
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

/** La matrice telle qu'une station l'aurait enregistrée avant l'ouverture des modules de la liste. */
function matriceAncienne(): NonNullable<IamSnapshot["roleFeatures"]> {
  const m = defaultRoleFeatures();
  for (const g of FEATURE_GRANTS) m[g.role] = { ...m[g.role], [g.feature]: false };
  return m;
}

async function demarrer(store: MemoryIamStore): Promise<UsersService> {
  const svc = new UsersService(store);
  await svc.onModuleInit();
  await svc.flushed();
  return svc;
}

describe("Ouvertures de modules après la mise en service", () => {
  it("chaque ouverture listée correspond à un droit de lecture réel du rôle", () => {
    for (const g of FEATURE_GRANTS) expect([g.id, roleHasPermission(g.role, `${g.feature}:view` as never)]).toEqual([g.id, true]);
    expect(new Set(FEATURE_GRANTS.map((g) => g.id)).size).toBe(FEATURE_GRANTS.length);
  });

  it("une matrice enregistrée avant reçoit la case, une fois, et le note", async () => {
    const store = new MemoryIamStore();
    await demarrer(store);
    store.saved = { users: store.saved!.users, roleFeatures: matriceAncienne() };
    const svc = await demarrer(store);
    expect(svc.getRoleFeatures().resp_unit.damage).toBe(true);
    expect(store.saved?.featureGrants).toEqual(expect.arrayContaining(FEATURE_GRANTS.map((g) => g.id)));
    expect(store.saved?.roleFeatures?.resp_unit.damage).toBe(true);
  });

  it("une case refermée par le Super Administrateur après l'ouverture reste fermée", async () => {
    const store = new MemoryIamStore();
    await demarrer(store);
    store.saved = { users: store.saved!.users, roleFeatures: matriceAncienne() };
    const svc = await demarrer(store);
    svc.setRoleFeature("resp_unit", "damage", false);
    await svc.flushed();
    const relu = await demarrer(store);
    expect(relu.getRoleFeatures().resp_unit.damage).toBe(false);
  });

  it("une station neuve a déjà toutes les ouvertures", async () => {
    const store = new MemoryIamStore();
    const svc = await demarrer(store);
    expect(svc.getRoleFeatures().resp_unit.damage).toBe(true);
    expect(store.saved?.featureGrants ?? FEATURE_GRANTS.map((g) => g.id)).toEqual(FEATURE_GRANTS.map((g) => g.id));
  });
});
