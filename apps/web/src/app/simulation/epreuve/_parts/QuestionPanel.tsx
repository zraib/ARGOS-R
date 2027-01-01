"use client";

import { useModules } from "@/lib/store";
import { Panel } from "@/components/ui/Panel";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SelectField, TextField } from "@/components/console";
import { hasToll, type Scenario } from "@/lib/scenarios";
import { NO_TOLL, TOLL_KEYS, flawOf, sameQuestion, tollValue, type TrialQuestion } from "@/lib/trial";

/**
 * La question : une région, et le bilan qui s'y ajouterait. Les nombres sont
 * ceux de l'auteur, comme dans un scénario ; un bilan déjà inscrit au registre
 * se reprend d'un geste, avec sa région.
 */
export function QuestionPanel({
  question,
  regions,
  known,
  onAsk,
  onKeep,
  className,
}: {
  question: TrialQuestion;
  regions: readonly string[];
  /** Les scénarios du registre qui ont un bilan posé : ce qu'on peut reprendre. */
  known: readonly Scenario[];
  onAsk: (q: TrialQuestion) => void;
  /** Inscrire ce bilan comme scénario ; absent quand le compte n'inscrit pas. */
  onKeep?: () => void;
  className: string;
}) {
  const m = useModules();
  const d = m.simu.trial;
  const fields = m.simu.scen.toll_field;
  const flaw = flawOf(question.toll);
  const posed = hasToll(question.toll) || question.toll.urgent > 0;
  const taken = known.find((s) => sameQuestion({ region: s.place.region ?? null, toll: s.toll }, question))?.id ?? "";

  return (
    <Panel title={d.question} className={className}>
      <div className="flex flex-col gap-4">
        <SelectField
          label={d.region}
          value={question.region ?? ""}
          choose={d.region_choose}
          options={regions.map((r) => ({ value: r, label: r }))}
          onChange={(region) => onAsk({ ...question, region })}
        />

        <fieldset className="min-w-0">
          <legend className="sr-only">{d.toll}</legend>
          <div className="mb-2 flex min-h-[28px] flex-wrap items-center justify-between gap-x-3" aria-hidden={!posed}>
            <span aria-hidden className="text-xs font-medium text-fg-2">{d.toll}</span>
            {posed && (
              <button type="button" className="text-xs font-medium text-sec underline-offset-2 hover:underline max-lg:min-h-[44px]" onClick={() => onAsk({ ...question, toll: { ...NO_TOLL } })}>
                {d.clear}
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {TOLL_KEYS.map((k) => (
              <TextField
                key={k}
                code
                label={fields[k]}
                value={String(question.toll[k])}
                inputMode="numeric"
                error={k === "urgent" && flaw ? d.flaw_urgent : null}
                className={k === "units" ? "col-span-2 sm:col-span-1" : ""}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(v) => onAsk({ ...question, toll: { ...question.toll, [k]: tollValue(k, v) } })}
              />
            ))}
          </div>
          <p className="mt-2 text-xs leading-snug text-fg-3">{d.question_hint}</p>
        </fieldset>

        {known.length > 0 && (
          <SelectField
            label={d.from}
            hint={d.from_hint}
            value={taken}
            none={d.from_none}
            options={known.map((s) => ({ value: s.id, label: `${s.id} · ${s.name} (${s.place.region})` }))}
            onChange={(id) => {
              const s = known.find((x) => x.id === id);
              if (s) onAsk({ region: s.place.region ?? question.region, toll: { ...s.toll } });
            }}
          />
        )}

        {onKeep && (
          <div className="flex flex-col items-start gap-2 border-t border-line pt-3">
            <button type="button" className="btn-secondaire text-sm" disabled={!question.region || !posed || !!flaw} onClick={onKeep}>
              <Icon path={UI_ICONS.plus} size={14} />
              {d.keep}
            </button>
            <p className="text-xs leading-snug text-fg-3">{d.keep_hint}</p>
          </div>
        )}
      </div>
    </Panel>
  );
}
