"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

/** Ouvrir le bilan : « affiner » pour qui le tient, « voir » pour qui le lit, rien pour les autres. */
export function TollButton({ onClick, className = "btn-secondaire cible-tactile text-sm" }: { onClick: () => void; className?: string }) {
  const m = useModules();
  const reads = useCan("victims:view");
  const names = useCan("victims:create");
  const counts = useCan("incidents:update");
  if (!reads) return null;
  return (
    <button type="button" className={className} onClick={onClick}>
      <Icon path={UI_ICONS.users} size={14} />
      {names || counts ? m.victims.refine : m.pertes.toll.read}
    </button>
  );
}
