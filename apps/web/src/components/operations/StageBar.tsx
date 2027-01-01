"use client";

// ============================================================================
// IRIS — les cinq étapes d'une opération, en une ligne ou en schéma (ADR 0089)
//
// Plein : fait ; cerclé : en cours ; vide : à faire. L'étape courante est écrite
// en toutes lettres, la couleur ne la porte pas seule. En pointillé : ce que ce
// compte ne voit pas, ni fait ni à faire (ADR 0099).
// ============================================================================

import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { STAGES, type Stage, type StageMark } from "@/lib/operations/stages";
import { useModules } from "@/lib/store";

/** En une ligne, sur la ligne d'une liste. */
export function StageLine({ marks, stage }: { marks: Record<Stage, StageMark>; stage: Stage }) {
  const p = useModules().pilotage;
  const at = STAGES.indexOf(stage);
  const unseen = marks.conduct === "unseen";
  const said = tpl(p.stage_at, { n: at + 1, total: STAGES.length, stage: p.stages[stage] });
  return (
    <span className="flex items-center gap-2" title={unseen ? tpl(p.stage_unseen, { stage: said }) : said}>
      <span aria-hidden className="flex items-center gap-[3px]">
        {STAGES.map((s) => (
          <span key={s} className={`h-1.5 w-4 rounded-full ${s === stage ? "bg-sec" : marks[s] === "done" ? "bg-sec/45" : marks[s] === "now" ? "bg-sec/25" : marks[s] === "unseen" ? "border border-dashed border-line-strong" : "bg-surface-3"}`} />
        ))}
      </span>
      <span className="text-xs font-semibold text-fg">
        {p.stages[stage]}
        {unseen && <span className="font-normal text-fg-3">{tpl(p.stage_unseen, { stage: "" })}</span>}
      </span>
    </span>
  );
}

/** En schéma, en tête de la fiche : chaque étape et ce qu'on en sait. */
export function StageTrack({ marks, stage, notes }: { marks: Record<Stage, StageMark>; stage: Stage; notes: Partial<Record<Stage, string>> }) {
  const p = useModules().pilotage;
  return (
    <ol className="grid grid-cols-5 max-sm:grid-cols-1 max-sm:gap-1.5">
      {STAGES.map((s, k) => {
        const mark = marks[s];
        const here = s === stage;
        return (
          <li key={s} aria-current={here ? "step" : undefined} className="relative flex min-w-0 flex-col gap-2 max-sm:flex-row max-sm:items-center sm:pe-3">
            {k < STAGES.length - 1 && <span aria-hidden className={`absolute start-[26px] end-0 top-[11px] h-0.5 max-sm:hidden ${mark === "done" ? "bg-sec/60" : "bg-line"}`} />}
            <span
              aria-hidden
              className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                mark === "done" ? "border-sec bg-sec text-white" : mark === "now" ? "border-sec bg-surface text-sec" : `border-line-strong bg-surface text-fg-3 ${mark === "unseen" ? "border-dashed" : ""}`
              } ${here ? "ring-4 ring-sec/15" : ""}`}
            >
              {mark === "done" ? <Icon path={UI_ICONS.check} size={12} strokeWidth={3} /> : mark === "now" ? <span className="h-2 w-2 rounded-full bg-sec" /> : null}
            </span>
            <span className="min-w-0">
              <span className={`block text-[13px] leading-tight ${here ? "font-semibold text-fg" : mark === "todo" || mark === "unseen" ? "text-fg-3" : "font-medium text-fg-2"}`}>{p.stages[s]}</span>
              {notes[s] && <span className="mt-0.5 block break-words text-xs leading-snug text-fg-3">{notes[s]}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
