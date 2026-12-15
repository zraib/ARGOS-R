"use client";

import { useDict, useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident } from "@/lib/types";
import { tollOf } from "@/lib/casualties";
import { tollFigures } from "@/components/incidents/incidentView";

/**
 * Bilan humain en trois chiffres : décès, blessés (ou infectés, contaminés
 * selon la nature de l'incident), disparus ; un quatrième quand un incident
 * chimique ou une épidémie compte aussi des blessés. Le chiffre est au-dessus de son
 * libellé à l'écran ; dans le balisage le libellé vient d'abord, comme le veut
 * une liste de définitions.
 *
 * Tant qu'aucun bilan n'a été déclaré on affiche des tirets : un zéro
 * affirmerait « aucune victime », ce que personne n'a dit.
 */
export function TollFigures({
  incident,
  dense = false,
  className = "",
}: {
  incident: Pick<Incident, "type" | "casualties">;
  /** Corps réduit, pour une tuile ou une carte de liste. */
  dense?: boolean;
  className?: string;
}) {
  const t = useDict();
  const m = useModules();
  const f = useFormat();
  // Faux tant qu'aucun bilan n'a été déclaré.
  const declared = incident.casualties != null;
  const figures = tollFigures(incident.type, tollOf(incident.type, incident.casualties), m.wizard);
  return (
    <dl aria-label={t.wz_casualties} className={`grid auto-cols-fr grid-flow-col gap-2 rounded-xl bg-surface-2 ${dense ? "px-2.5 py-2" : "px-3 py-2.5"} ${className}`}>
      {figures.map(({ key, label, value }) => (
        <div key={key} className="flex min-w-0 flex-col-reverse">
          <dt className={`truncate leading-tight text-fg-3 ${dense ? "text-[11px]" : "text-xs"}`}>{label}</dt>
          <dd className={`font-semibold leading-tight tabular-nums ${dense ? "text-base" : "text-xl"} ${declared && value > 0 ? "text-fg" : "text-fg-3"}`}>
            {declared ? f.n(value) : "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
