"use client";

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

/** « Signaler un événement », pour les comptes qui le peuvent ; en second quand le compte peut aussi déclarer. */
export function SignalButton({ className = "", quiet = false, onOpen }: { className?: string; quiet?: boolean; onOpen?: () => void }) {
  const c = useModules().dispositif.signals;
  const open = useArgos((s) => s.openCommand);
  const send = useCan("signals:create");
  const declares = useCan("incidents:create");
  if (!send) return null;
  return (
    <button type="button" className={`${declares || quiet ? "btn-secondaire" : "btn-primaire"} cible-tactile whitespace-nowrap text-sm ${className}`} onClick={() => {
        onOpen?.();
        open({ kind: "signal" });
      }}>
      <Icon path={UI_ICONS.flag} size={15} />
      {c.send}
    </button>
  );
}
