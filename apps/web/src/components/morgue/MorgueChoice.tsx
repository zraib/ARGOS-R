"use client";

import { useState } from "react";
import { ChoiceTiles } from "@/components/console";
import { MORGUE_LEVEL_ICONS } from "@/components/morgue/morgueConsole";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { levelOf, type SiteChoice } from "@/lib/morgue";
import { useModules } from "@/lib/store";

/** Morgues proposées d'emblée : au-delà, on les demande. */
const FIRST = 4;

/**
 * Vers quelle morgue conduire un corps : celles qui ont de la place, les plus
 * indiquées d'abord. La même liste partout où un corps part (victime d'un
 * incident, décès à l'hôpital, transfert).
 */
export function MorgueChoice({ choices, value, onChange }: { choices: readonly SiteChoice[]; value: string; onChange: (mid: string) => void }) {
  const p = useModules().pertes.morgue;
  const f = useFormat();
  const [all, setAll] = useState(false);
  if (choices.length === 0) {
    return (
      <p role="alert" className="rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] leading-snug text-red-700 dark:text-danger-400">
        {p.none}
      </p>
    );
  }
  const shown = all ? choices : choices.filter((c, i) => i < FIRST || c.site.id === value);
  const facts = (c: SiteChoice) => {
    const base = c.km === null ? tpl(p.facts_no_km, { n: f.n(c.free) }) : tpl(p.facts, { km: `${f.n(Math.round(c.km))}\u00a0km`, n: f.n(c.free) });
    return c.attached ? `${p.attached} · ${base}` : base;
  };
  return (
    <div className="flex flex-col gap-2">
      <ChoiceTiles
        label={p.step_where}
        hideLabel
        columns="grid-cols-1 sm:grid-cols-2"
        value={value}
        onChange={onChange}
        tiles={shown.map((c) => ({ value: c.site.id, icon: MORGUE_LEVEL_ICONS[levelOf(c.site)], title: c.site.nom, sub: facts(c) }))}
      />
      {shown.length < choices.length && (
        <button type="button" className="btn-discret cible-tactile self-start text-xs" onClick={() => setAll(true)}>
          {tpl(p.more, { n: f.n(choices.length - shown.length) })}
        </button>
      )}
    </div>
  );
}
