"use client";

import Link from "next/link";
import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { HOME_HREF } from "@/lib/nav";

/**
 * Adresse inconnue : dit dans la langue de l'interface qu'aucun écran ne s'y
 * trouve, et ramène à l'accueil. Rendue dans la coquille, comme tout écran.
 */
export default function NotFound() {
  const sh = useModules().shell;
  return (
    <div className="flex flex-1 items-center justify-center p-4" style={{ minHeight: "60vh" }}>
      <div className="carte flex max-w-[420px] flex-col items-center gap-3 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-3 text-fg-3">
          <Icon path={UI_ICONS.search} size={22} />
        </div>
        <h2 className="text-base font-semibold text-fg">{sh.notfound_title}</h2>
        <p className="text-sm text-fg-2">{sh.notfound_body}</p>
        <Link href={HOME_HREF} className="btn-secondaire mt-1 text-sm">
          {sh.locked_back}
        </Link>
      </div>
    </div>
  );
}
