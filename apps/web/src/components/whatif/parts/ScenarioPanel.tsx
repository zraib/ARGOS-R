"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { DEFAULT_DELTAS, type WhatIfDeltas, type WhatIfPreset } from "@/lib/ai/whatif/types";
import { WHAT_IF_PRESETS } from "@/lib/ai/whatif/presets";
import { LEVER_GROUPS, SLIDERS, changedLevers } from "@/components/whatif/parts/shared";
import { SliderRow } from "@/components/whatif/parts/SliderRow";
import { StepTitle } from "@/components/whatif/parts/StepNav";

/**
 * Un scénario prédéfini est « en place » quand les leviers sont exactement les
 * siens : dès qu'on en retouche un, le scénario n'est plus celui du préréglage.
 */
function presetActive(p: WhatIfPreset, deltas: WhatIfDeltas): boolean {
  return (Object.keys(DEFAULT_DELTAS) as (keyof WhatIfDeltas)[]).every((k) => deltas[k] === (p.deltas[k] ?? DEFAULT_DELTAS[k]));
}

/** Étape 2 : composer le scénario — un préréglage, puis les leviers par famille. */
export function ScenarioPanel({
  deltas,
  onLever,
  onPreset,
  onReset,
}: {
  deltas: WhatIfDeltas;
  onLever: (key: keyof WhatIfDeltas, value: number) => void;
  onPreset: (p: WhatIfPreset) => void;
  onReset: () => void;
}) {
  const md = useModules();
  const w = md.whatif;
  const m = md.simu.whatif;
  const changed = changedLevers(deltas);
  const groups = {
    response: { label: m.group_response, hint: m.group_response_hint },
    hazard: { label: m.group_hazard, hint: m.group_hazard_hint },
    toll: { label: m.group_toll, hint: m.group_toll_hint },
  };

  return (
    <Panel title={<StepTitle n={2}>{m.step_scenario}</StepTitle>} subtitle={m.scenario_sub}>
      <div className="flex flex-col gap-5">
        <section aria-labelledby="whatif-presets">
          <h3 id="whatif-presets" className="surtitre">
            {w.presets}
          </h3>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {WHAT_IF_PRESETS.map((p) => {
              const active = presetActive(p, deltas);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onPreset(p)}
                    aria-pressed={active}
                    className={`flex h-full min-h-[52px] w-full items-center gap-2 rounded-xl border px-3 py-2 text-start transition-colors ${
                      active ? "border-sec/60 bg-sec/10" : "border-line hover:border-line-strong hover:bg-surface-2"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      {/* `dir="auto"` : le moteur rédige en français ; ses chiffres signés
                          gardent leur ordre dans l'interface en arabe. */}
                      <span dir="auto" className="block text-[13px] font-semibold leading-snug text-fg rtl:text-right">
                        {p.name}
                      </span>
                      <span dir="auto" className="mt-0.5 block text-xs leading-snug text-fg-2 rtl:text-right">
                        {p.description}
                      </span>
                    </span>
                    {active && <Icon path={UI_ICONS.check} size={15} strokeWidth={2.4} className="shrink-0 text-sec" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="whatif-leviers">
          <div className="flex min-h-[32px] items-center justify-between gap-3">
            <h3 id="whatif-leviers" className="surtitre">
              {w.levers}
            </h3>
            <button type="button" onClick={onReset} disabled={changed === 0} className="btn-discret -me-1.5 px-2.5 py-1.5 text-[13px] max-lg:min-h-[44px]">
              <Icon path={UI_ICONS.refresh} size={14} />
              {m.reset_all}
            </button>
          </div>
          <div className="mt-1 flex flex-col gap-3">
            {LEVER_GROUPS.map((g) => (
              <fieldset key={g} className="min-w-0 rounded-xl border border-line px-3 pb-3 pt-1">
                <legend className="px-1.5 text-[13px] font-semibold text-fg">
                  {groups[g].label}
                  <span className="ms-2 text-xs font-normal text-fg-2">{groups[g].hint}</span>
                </legend>
                <div className="mt-2 flex flex-col gap-4">
                  {SLIDERS.filter((s) => s.group === g).map((s) => (
                    <SliderRow key={s.key} cfg={s} value={deltas[s.key]} onChange={(v) => onLever(s.key, v)} />
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        </section>
      </div>
    </Panel>
  );
}
