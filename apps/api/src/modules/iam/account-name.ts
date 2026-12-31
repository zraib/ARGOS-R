import type { UsersService } from "@/modules/iam/users.service";
import { leadLabel } from "@/shared/leads";

/** Nom affiché d'un compte : « grade nom », tel que le registre le tient, le grade une seule fois ; le matricule s'il n'y figure pas (jeton de développement). */
export function accountName(users: Pick<UsersService, "ownProfile">, username: string): string {
  try {
    const p = users.ownProfile(username);
    return leadLabel(p) || username;
  } catch {
    return username;
  }
}
