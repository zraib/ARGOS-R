"use client";

import { EmptyState } from "@/components/ui/EmptyState";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useModules } from "@/lib/store";
import { useFollowed } from "./useFollowed";

/** L'écran n'a rien pour l'opération suivie : le dire, et rendre les autres d'un geste. */
export function ScopeEmpty() {
  const p = useModules().pilotage.follow;
  const follow = useArgos((s) => s.follow);
  const followed = useFollowed();
  if (!followed) return null;
  return (
    <EmptyState carte label={tpl(p.nothing, { name: followed.titre })}>
      <button type="button" className="btn-secondaire cible-tactile mx-auto mt-3 text-sm" onClick={() => follow(null)}>
        {p.clear}
      </button>
    </EmptyState>
  );
}
