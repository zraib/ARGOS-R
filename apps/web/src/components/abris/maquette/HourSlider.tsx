"use client";

// L'heure du jour : un curseur sur vingt-quatre heures, la plage de jour en
// clair dessous (lever et coucher vrais, à la date du jour et au lieu de l'abri).

import { type CSSProperties, useId } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { hourInMorocco } from "@/lib/maquette";

export const clock = (hour: number): string => {
  const m = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** L'heure qu'il est au Maroc, au quart d'heure. */
export const hourNow = (at: Date = new Date()): number => Math.min(23.75, Math.round(hourInMorocco(at) * 4) / 4);

/** La piste : la plage de jour à la couleur d'accent, la nuit en retrait. */
function track({ rise, set }: { rise: number; set: number }): string {
  const [a, b] = [`${((rise / 24) * 100).toFixed(1)}%`, `${((set / 24) * 100).toFixed(1)}%`];
  const night = "rgb(var(--fg-3) / 0.55)";
  return `linear-gradient(to right, ${night} ${a}, rgb(var(--accent-fill)) ${a} ${b}, ${night} ${b})`;
}

export function HourSlider({ hour, onChange, sun }: { hour: number; onChange: (h: number) => void; sun: { rise: number; set: number } | null }) {
  const q = useModules().maquette;
  const id = useId();
  const dayTime = !!sun && hour >= sun.rise && hour <= sun.set;
  return (
    <div className="flex min-w-[15rem] flex-1 items-center gap-2.5">
      <label htmlFor={id} title={q.hour} className="inline-flex shrink-0 items-center gap-1.5 text-xs text-fg-2">
        <Icon path={dayTime ? UI_ICONS.sun : UI_ICONS.moon} size={14} className={dayTime ? "text-amber-600 dark:text-amber-400" : "text-blue-700 dark:text-blue-400"} />
        <span className="sr-only">{q.hour}</span>
        <span dir="ltr" className="font-mono text-[13px] font-semibold tabular-nums text-fg">
          {clock(hour)}
        </span>
      </label>
      {/* Une journée se lit de gauche à droite dans les trois langues, comme une échelle chiffrée. */}
      <input
        id={id}
        dir="ltr"
        type="range"
        min={0}
        max={23.75}
        step={0.25}
        value={hour}
        aria-valuetext={clock(hour)}
        title={sun ? tpl(q.hour_sun, { rise: clock(sun.rise), set: clock(sun.set) }) : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        className="carte-range min-w-0 flex-1"
        style={sun ? ({ "--piste": track(sun) } as CSSProperties) : undefined}
      />
      <button type="button" className="btn-discret shrink-0 px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => onChange(hourNow())}>
        {q.hour_now}
      </button>
    </div>
  );
}
