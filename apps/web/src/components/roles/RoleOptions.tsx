"use client";

import type { ReactNode } from "react";
import { useModules } from "@/lib/store";
import { groupRoles, ROLES, type Role } from "@/lib/roles";

/**
 * Les rôles d'une liste déroulante, rangés comme l'organigramme : vingt-cinq
 * noms à la suite ne se parcourent pas, six groupes si.
 */
export function RoleOptions({ roles = ROLES, suffix }: { roles?: readonly Role[]; suffix?: (r: Role) => ReactNode }) {
  const m = useModules();
  return (
    <>
      {groupRoles(roles).map((g) => (
        <optgroup key={g.key} label={m.organisation.groups[g.key]}>
          {g.roles.map((r) => (
            <option key={r} value={r}>
              {m.roles[r]}
              {suffix?.(r)}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}
