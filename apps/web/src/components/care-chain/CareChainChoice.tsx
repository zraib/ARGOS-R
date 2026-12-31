"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";
import { CareChain } from "@/components/dashboards/CareChain";
import { SPAN } from "@/components/dashboards/DashPanel";
import type { ChainLink, LinkKey } from "@/lib/dashboards/synthese";
import { CareChainPanel } from "./CareChainPanel";

/** Paramètre d'adresse qui ouvre la chaîne d'une opération : `/capacite?incident=INC-2616`. */
const PARAM = "incident";

/**
 * L'accueil de Capacité montre la chaîne du réseau entier, ou celle d'une
 * opération, éclatée. Le choix reste dans l'adresse : il se partage.
 */
export function CareChainChoice({ chain, hrefOf }: { chain: readonly ChainLink[]; hrefOf: (key: LinkKey) => string | null }) {
  const c = useModules().chaine;
  const reads = useCan("dash_incident:view");
  const incidents = useArgos((s) => s.incidents);
  const open = incidents.filter((i) => !i.archived && i.st !== "closed");
  const asked = useSearchParams().get(PARAM);
  const [choice, setChoice] = useState(asked ?? "");
  const id = reads && open.some((i) => i.id === choice) ? choice : "";

  const choose = (next: string) => {
    setChoice(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(PARAM, next);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url);
  };

  const picker = reads && open.length > 0 && (
    <select value={id} onChange={(e) => choose(e.target.value)} aria-label={c.pick} className="input-champ h-9 w-[min(100%,20rem)] truncate py-0 text-base md:text-[13px] max-lg:h-11">
      <option value="">{c.whole}</option>
      {open.map((i) => (
        <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
      ))}
    </select>
  );
  return id ? <CareChainPanel incidentId={id} actions={picker} className={SPAN.full} /> : <CareChain chain={chain} hrefOf={hrefOf} actions={picker} />;
}
