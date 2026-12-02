"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { ROLE_ICONS, type Role } from "@/lib/roles";

// ---------------------------------------------------------------------------
// Fragments partagés par la ligne de tableau (≥ md) et la carte (< md) : ils
// garantissent que la version mobile ne perd ni donnée ni action.
// ---------------------------------------------------------------------------

/** Étiquettes des rôles d'un compte. Neutres : un rôle n'est pas un état. */
export function RoleChips({ roles }: { roles: Role[] }) {
  const m = useModules();
  return (
    <ul className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <li key={r} className="inline-flex max-w-full items-center gap-1 rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-fg-2">
          <Icon path={ROLE_ICONS[r]} size={11} className="shrink-0 text-fg-3" />
          <span className="min-w-0 truncate">{m.roles[r]}</span>
        </li>
      ))}
    </ul>
  );
}
