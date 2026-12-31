import { desc, notInArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { iamAccounts, iamSettings } from "@/db/schema";
import type { IamSnapshot, IamStore } from "@/modules/iam/iam.store";
import type { ManagedUser } from "@/modules/iam/users.service";
import type { Role } from "@/shared/permissions";

const ROLE_FEATURES_KEY = "roleFeatures";
const FEATURE_GRANTS_KEY = "featureGrants";

/**
 * Registre des comptes en PostgreSQL : une ligne par compte (`iam_accounts`),
 * la matrice des fonctions par rôle dans `iam_settings`.
 *
 * `online` n'est pas écrit : c'est l'état d'une session, pas du compte — un
 * redémarrage repart de « hors ligne ».
 */
export class DrizzleIamStore implements IamStore {
  constructor(private readonly db: Db) {}

  async load(): Promise<IamSnapshot | null> {
    // Le compte créé en dernier vient en tête, comme dans le registre ; sans ordre demandé, un compte modifié changerait de place à chaque redémarrage.
    const rows = await this.db.select({ data: iamAccounts.data }).from(iamAccounts).orderBy(desc(sql`coalesce(${iamAccounts.data}->>'createdAt', '')`), iamAccounts.id);
    if (rows.length === 0) return null;
    const settings = await this.db.select().from(iamSettings);
    const features = settings.find((s) => s.key === ROLE_FEATURES_KEY)?.value as Record<Role, Record<string, boolean>> | undefined;
    const grants = settings.find((s) => s.key === FEATURE_GRANTS_KEY)?.value;
    return {
      users: rows.map((r) => ({ ...(r.data as ManagedUser), online: false })),
      ...(features ? { roleFeatures: features } : {}),
      ...(Array.isArray(grants) ? { featureGrants: grants.filter((g): g is string => typeof g === "string") } : {}),
    };
  }

  async save(snapshot: IamSnapshot): Promise<void> {
    const now = new Date();
    // Une transaction : un registre à moitié écrit (comptes ajoutés, anciens
    // pas encore retirés) ne doit jamais être lu au prochain démarrage.
    await this.db.transaction(async (tx) => {
      const ids = snapshot.users.map((u) => u.id);
      if (ids.length > 0) await tx.delete(iamAccounts).where(notInArray(iamAccounts.id, ids));
      else await tx.delete(iamAccounts);
      for (const u of snapshot.users) {
        const { online: _session, ...data } = u;
        const row = { matricule: u.matricule, roles: u.roles, disabled: u.disabled, data, updatedAt: now };
        await tx.insert(iamAccounts).values({ id: u.id, ...row }).onConflictDoUpdate({ target: iamAccounts.id, set: row });
      }
      if (snapshot.roleFeatures) {
        const value = snapshot.roleFeatures;
        await tx
          .insert(iamSettings)
          .values({ key: ROLE_FEATURES_KEY, value, updatedAt: now })
          .onConflictDoUpdate({ target: iamSettings.key, set: { value, updatedAt: now } });
      }
      if (snapshot.featureGrants) {
        const value = snapshot.featureGrants;
        await tx
          .insert(iamSettings)
          .values({ key: FEATURE_GRANTS_KEY, value, updatedAt: now })
          .onConflictDoUpdate({ target: iamSettings.key, set: { value, updatedAt: now } });
      }
    });
  }
}
