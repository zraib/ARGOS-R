"use client";

// Le site qui va s'ouvrir, sous les champs de capacité de la fenêtre de
// création (ADR 0038) : on règle vingt ou deux cents tentes et l'on voit
// l'emprise, les latrines et l'eau que cela demande, avant d'enregistrer.

import { useMemo, useState } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { ShelterConfig } from "@/lib/maquette";
import type { SceneView } from "./scene";
import { ShelterStage, type StageLabel } from "./ShelterStage";
import { useMaquetteTexts } from "./texts";
import { useSitePlan } from "./useSitePlan";

const VIEW: SceneView = { reading: "model", cut: null, hour: 10.5, people: true };
const NO_LABELS: StageLabel[] = [];
const ignore = () => {};

export function ShelterPreview({ config, ll }: { config: Omit<ShelterConfig, "id" | "occupants" | "adults" | "children" | "elderly">; ll: readonly [number, number] | null }) {
  const q = useModules().maquette;
  const { n } = useFormat();
  const text = useMaquetteTexts();
  const [day] = useState(() => new Date());
  // Un abri qui s'ouvre n'héberge encore personne : la maquette le montre vide, services en place.
  const plan = useSitePlan({ ...config, id: "", occupants: 0, adults: 0, children: 0, elderly: 0 }, 250);
  const labels = useMemo(() => (plan.capacity > 0 ? text.labels(plan, VIEW).filter((l) => l.id.startsWith("s:")) : NO_LABELS), [plan, text]);
  const { toilets, taps, waterM3, coveredM2, landM2 } = plan.sizing;
  return (
    <figure className="overflow-hidden rounded-xl border border-line">
      <ShelterStage
        plan={plan}
        view={VIEW}
        ll={ll}
        day={day}
        labels={labels}
        selected={null}
        onPick={ignore}
        description={tpl(q.aria, { name: config.nom || q.preview, summary: text.summary(plan) })}
        loadingText={q.loading}
        className="aspect-[4/3] border-b border-line sm:aspect-[16/9]"
      />
      <figcaption className="flex flex-col gap-1 px-3 py-2.5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-[13px] font-semibold text-fg">{q.preview}</span>
          <span className="text-[11px] text-fg-3">{q.preview_hint}</span>
        </p>
        <p className="text-xs leading-snug text-fg-2">
          {tpl(q.preview_needs, { toilets: n(toilets.full), taps: n(taps.full), water: n(waterM3.full), covered: n(coveredM2) })}
          {landM2 !== null && <> {tpl(q.preview_land, { land: n(landM2) })}</>}
        </p>
      </figcaption>
    </figure>
  );
}
