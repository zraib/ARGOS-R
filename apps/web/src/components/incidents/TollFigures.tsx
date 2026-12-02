"use client";

import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { tollOf } from "@/components/incidents/incidentView";

/**
 * Bilan humain en trois chiffres : décès, blessés (ou infectés, contaminés
 * selon la nature de l'incident), disparus. Le chiffre est au-dessus de son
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
  const lang = useArgos((s) => s.lang);
  const toll = tollOf(incident, m.wizard);
  const count = (n: number) => (toll.declared ? n.toLocaleString(lang === "ar" ? "ar-MA" : lang) : "—");
  const figures: [string, number][] = [
    [m.wizard.dead, toll.dead],
    [toll.secondLabel, toll.second],
    [m.wizard.missing, toll.missing],
  ];
  return (
    <dl aria-label={t.wz_casualties} className={`grid grid-cols-3 gap-2 rounded-xl bg-surface-2 ${dense ? "px-2.5 py-2" : "px-3 py-2.5"} ${className}`}>
      {figures.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col-reverse">
          <dt className={`truncate leading-tight text-fg-3 ${dense ? "text-[11px]" : "text-xs"}`}>{label}</dt>
          <dd className={`font-semibold leading-tight tabular-nums ${dense ? "text-base" : "text-xl"} ${toll.declared && value > 0 ? "text-fg" : "text-fg-3"}`}>
            {count(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
