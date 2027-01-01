"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { TYPE_ICONS, UI_ICONS } from "@/lib/icons";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { HREF } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useOpens } from "@/lib/useNavContext";

/**
 * Ce qui, sur la carte, est CALCULÉ et non observé : un panache, un feu ou une
 * crue simulés restent affichés en quittant leur simulateur. Chacun le dit en
 * permanence, avec le chemin vers ses réglages et de quoi l'éteindre.
 */
export function SimNotes() {
  const t = useDict();
  const { carte: c, simu } = useModules();
  const opens = useOpens();
  const plume = useArgos((s) => s.plumeIncidentId !== null);
  const fire = useArgos((s) => s.fireSim !== null);
  const flood = useArgos((s) => s.floodSim !== null);
  const tsunami = useArgos((s) => s.tsunamiSim !== null);
  const hidePlume = useArgos((s) => s.hidePlume);
  const clearFire = useArgos((s) => s.clearFireSim);
  const clearFlood = useArgos((s) => s.clearFloodSim);
  const clearTsunami = useArgos((s) => s.clearTsunami);
  const notes = [
    ...(plume ? [{ key: "nrbc", icon: UI_ICONS.nrbc, text: t.nrbc_estimate, href: HREF.simNrbc, hide: hidePlume }] : []),
    ...(fire ? [{ key: "fire", icon: TYPE_ICONS.wildfire, text: c.sim_shown_fire, href: HREF.simFire, hide: clearFire }] : []),
    ...(flood ? [{ key: "flood", icon: TYPE_ICONS.flood, text: c.sim_shown_flood, href: HREF.simFlood, hide: clearFlood }] : []),
    ...(tsunami ? [{ key: "tsunami", icon: TYPE_ICONS.tsunami, text: simu.tsu.shown, href: HREF.simTsunami, hide: clearTsunami }] : []),
  ];
  const btn = "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-8 lg:w-8";
  return notes.map((n) => (
    <div key={n.key} className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-xl py-1 pe-1 ps-3 ${MAP_SURFACE}`}>
      <Icon path={n.icon} size={15} className="shrink-0 text-amber-800 dark:text-amber-400" />
      <span className="min-w-0 flex-1 truncate ps-1 text-[12px] font-semibold text-amber-800 dark:text-amber-400">{n.text}</span>
      {opens(n.href) && (
        <Link href={n.href} title={c.sim_open} aria-label={c.sim_open} className={btn}>
          <Icon path={UI_ICONS.sliders} size={15} strokeWidth={2} />
        </Link>
      )}
      <button type="button" onClick={n.hide} title={c.sim_hide} aria-label={c.sim_hide} className={btn}>
        <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
      </button>
    </div>
  ));
}
