"use client";

// ============================================================================
// IRIS — l'état du jour : le niveau d'alerte national et le plan ORSEC
//
// Le niveau ouvre sa fenêtre : qui l'a fixé, pourquoi, et de quoi le changer
// pour ceux qui le peuvent. Le plan se déclenche et se lève à côté.
// ============================================================================

import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { OrsecBoardView } from "@/lib/orsec";
import { PlanControl } from "./PlanControl";

/** Le niveau est un ÉTAT : il garde les couleurs de la barre du haut, hors couleur de section. */
const LEVEL: Record<1 | 2 | 3 | 4, { chip: string; text: string; fill: string }> = {
  1: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", text: "text-emerald-700 dark:text-emerald-400", fill: "bg-emerald-500" },
  2: { chip: "bg-amber-500/15 text-amber-800 dark:text-amber-400", text: "text-amber-800 dark:text-amber-400", fill: "bg-amber-500" },
  3: { chip: "bg-orange-500/15 text-orange-800 dark:text-orange-400", text: "text-orange-800 dark:text-orange-400", fill: "bg-orange-500" },
  4: { chip: "bg-danger-500/15 text-red-700 dark:text-danger-400", text: "text-red-700 dark:text-danger-400", fill: "bg-danger-500" },
};

export function StateBar({ board, wall, onWall }: { board: OrsecBoardView | null; wall: boolean; onWall: () => void }) {
  const t = useDict();
  const a = useModules().anticipation.orsec;
  const level = useArgos((s) => s.alertLevel);
  const openCommand = useArgos((s) => s.openCommand);
  const label = { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 }[level];
  // « NIVEAU 3 · VIGILANCE RENFORCÉE » : le chiffre est déjà dans la pastille.
  const name = label.includes("·") ? label.slice(label.indexOf("·") + 1).trim() : label;
  const s = LEVEL[level];
  const body = (
    <>
      <span aria-hidden className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-[30px] font-semibold leading-none tabular-nums ${s.chip}`}>{level}</span>
      <span className="min-w-0">
        <span className="surtitre block">{a.level}</span>
        <span className={`mt-0.5 block text-lg font-semibold leading-snug lowercase first-letter:uppercase ${s.text}`}>{name}</span>
        <span role="img" aria-label={tpl(a.level_scale, { n: level })} className="mt-2 flex w-40 max-w-full gap-1">
          {([1, 2, 3, 4] as const).map((n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= level ? s.fill : "bg-surface-3"}`} />)}
        </span>
      </span>
    </>
  );
  const box = "flex min-w-[15rem] flex-1 items-center gap-4 text-start";
  return (
    // Le niveau garde une largeur plancher : en dessous, le plan et le bouton passent à la ligne.
    <section aria-label={a.level} className="carte flex flex-wrap items-center gap-x-6 gap-y-4 p-4 lg:col-span-12">
      {wall ? <div className={box}>{body}</div> : <button type="button" className={`${box} rounded-xl focus-visible:outline focus-visible:outline-2`} onClick={() => openCommand({ kind: "alert" })}>{body}</button>}
      {board && <PlanControl board={board} />}
      <button type="button" className="btn-secondaire ms-auto min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]" title={wall ? undefined : a.wall_hint} onClick={onWall}>
        <Icon path={wall ? UI_ICONS.close : UI_ICONS.expand} size={15} />
        {wall ? a.wall_exit : a.wall}
      </button>
    </section>
  );
}
