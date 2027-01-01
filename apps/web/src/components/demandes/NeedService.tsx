"use client";

// ============================================================================
// IRIS — ce qui sert une demande, et où il en est (ADR 0094)
//
// La même lecture pour celui qui attend et pour ceux qui ont répondu : quatre
// temps, demandée, répondue, en chemin, arrivée, puis une phrase qui dit quel
// moyen vient et quand. Une demande n'est finie qu'une fois son moyen arrivé.
// ============================================================================

import { ScreenLink } from "@/components/ui/ScreenLink";
import { Icon } from "@/components/ui/Icon";
import { stageOf, type DispatchNeed } from "@/lib/data/dispatch";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { movementHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";

const STEPS = ["asked", "answered", "moving", "arrived"] as const;
type Step = (typeof STEPS)[number];
const ICON: Record<Step, string> = { asked: UI_ICONS.megaphone, answered: UI_ICONS.check, moving: UI_ICONS.truck, arrived: UI_ICONS.pin };

/** La phrase : quel moyen vient, et s'il est parti. */
export function useServiceText(): (need: DispatchNeed) => string {
  const m = useModules();
  const w = m.demandes.service;
  const units = useArgos((s) => s.units);
  const f = useFormat();
  return (need) => {
    const by = need.served;
    if (!by) return "";
    if (!by.convoy) {
      const unit = (units.find((u) => u.id === by.unitId)?.nom ?? by.unitName) || m.moyens.hidden_unit;
      if (by.step === "arrived") return tpl(w.unit_arrived, { unit });
      return [tpl(w.unit_moving, { unit }), by.etaAt && tpl(w.eta, { time: f.when(by.etaAt) })].filter(Boolean).join(" ");
    }
    const convoy = by.convoy.label ? tpl(w.convoy, { label: by.convoy.label }) : w.hidden_convoy;
    const said = tpl({ waiting: w.convoy_waiting, moving: w.convoy_moving, arrived: w.convoy_arrived }[by.step], { convoy });
    return by.step === "moving" && by.etaAt ? `${said} ${tpl(w.eta, { time: f.when(by.etaAt) })}` : said;
  };
}

export function NeedService({ need }: { need: DispatchNeed }) {
  const w = useModules().demandes.service;
  const f = useFormat();
  const text = useServiceText();
  const by = need.served;
  if (need.status !== "served" || !by) return null;
  const stage = stageOf(need);
  // Le temps où l'on en est : un convoi qui se prépare a sa réponse, pas encore son départ.
  const at = stage === "arrived" ? 3 : stage === "moving" ? 2 : 1;
  const when: Record<Step, string | null> = { asked: need.createdAt, answered: by.at, moving: null, arrived: by.arrivedAt };
  return (
    <div className="flex flex-col gap-3">
      <ol aria-label={w.path} className="grid grid-cols-4">
        {STEPS.map((step, i) => {
          const done = i < at || stage === "arrived";
          const now = i === at && !done;
          return (
            <li key={step} className="relative flex min-w-0 flex-col items-center gap-1.5 px-1 text-center" {...(now ? { "aria-current": "step" as const } : {})}>
              {i > 0 && <span aria-hidden className={`absolute end-1/2 top-[15px] h-0.5 w-full ${i <= at ? "bg-sec/60" : "bg-line"}`} />}
              <span
                aria-hidden
                className={`relative z-[1] flex h-8 w-8 items-center justify-center rounded-full border ${
                  done ? "border-sec bg-sec text-surface" : now ? "border-2 border-sec bg-surface text-sec" : "border-line-strong bg-surface text-fg-3"
                }`}
              >
                <Icon path={ICON[step]} size={15} />
              </span>
              <span className={`text-xs leading-tight ${i > at ? "text-fg-3" : "font-semibold text-fg"}`}>{w.steps[step]}</span>
              {when[step] && <span className="text-[11px] tabular-nums text-fg-3">{f.when(when[step])}</span>}
            </li>
          );
        })}
      </ol>
      <p dir="auto" className="text-[13px] leading-snug text-fg [text-align:match-parent]">
        {text(need)}{" "}
        {by.convoy && (
          <ScreenLink href={movementHref(by.convoy.id)} className="whitespace-nowrap font-medium text-accent underline-offset-2 hover:underline">
            {w.follow}
          </ScreenLink>
        )}
      </p>
    </div>
  );
}
