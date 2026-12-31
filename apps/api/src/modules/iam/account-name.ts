import type { UsersService } from "@/modules/iam/users.service";

/** Nom affiché d'un compte : « grade nom », tel que le registre le tient ; le matricule s'il n'y figure pas (jeton de développement). */
export function accountName(users: Pick<UsersService, "ownProfile">, username: string): string {
  try {
    const p = users.ownProfile(username);
    return [p.grade, p.nom].filter(Boolean).join(" ") || username;
  } catch {
    return username;
  }
}
