"use client";

// ============================================================================
// IRIS — rang d'une famille dans la console (un corps, une catégorie
// d'établissements, une commune)
//
// Un en-tête fin (insigne, nom, chiffres du rang, petit rail d'état), puis la
// grille de ses cartes. Un rang trop long montre ses premières cartes et
// propose le reste ; un rang se replie, et son état replié se lit à son
// bouton (`aria-expanded`).
// ============================================================================

import { useId, useState, type ReactNode } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { NODE_GRID } from "@/components/console/NodeCard";
import { SIGNAL_FILL, type Signal } from "@/components/console/signal";

export function NodeGroup({
  title,
  insignia,
  summary,
  rail,
  count,
  limit = 8,
  children,
  defaultOpen = true,
}: {
  title: string;
  insignia?: ReactNode;
  /** Les chiffres du rang, en une ligne (« 6 unités · 1 990 personnels · 2 prêtes »). */
  summary?: ReactNode;
  /** Répartition par état, en petit : rien n'est écrit, la ligne de résumé le dit. */
  rail?: { key: string; value: number; signal: Signal }[];
  count: number;
  /** Cartes montrées avant « Afficher les N autres ». */
  limit?: number;
  /** Les cartes (`NodeCard`), déjà triées. */
  children: ReactNode[];
  defaultOpen?: boolean;
}) {
  const c = useModules().console;
  const [open, setOpen] = useState(defaultOpen);
  const [all, setAll] = useState(false);
  const id = useId();
  const total = rail?.reduce((s, r) => s + r.value, 0) ?? 0;
  const visible = all ? children : children.slice(0, limit);
  const rest = children.length - visible.length;
  return (
    <section aria-labelledby={`${id}-t`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-2.5">
        {insignia}
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-t`} className="flex items-baseline gap-2 text-[15px] font-semibold tracking-tight text-fg">
            <span dir="auto">{title}</span>
            <span className="font-mono text-xs font-medium tabular-nums text-fg-3">{count}</span>
          </h2>
          {summary && <p className="mt-0.5 text-xs text-fg-2">{summary}</p>}
        </div>
        {rail && total > 0 && (
          <div aria-hidden className="flex h-1 w-28 overflow-hidden rounded-full bg-surface-3 max-sm:order-last max-sm:w-full">
            {rail.map((r) => (r.value > 0 ? <span key={r.key} className={`${SIGNAL_FILL[r.signal]} h-full`} style={{ width: `${(100 * r.value) / total}%` }} /> : null))}
          </div>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-g`}
          aria-label={tpl(open ? c.collapse : c.expand, { name: title })}
          onClick={() => setOpen((v) => !v)}
          className="cible-tactile inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <Icon path={UI_ICONS.chevronDown} size={16} className={`transition-transform duration-150 ${open ? "" : "-rotate-90 rtl:rotate-90"}`} />
        </button>
      </div>
      <div id={`${id}-g`} hidden={!open}>
        <ul className={NODE_GRID}>{visible}</ul>
        {(rest > 0 || (all && children.length > limit)) && (
          <button type="button" onClick={() => setAll((v) => !v)} className="btn-discret mt-2 text-[13px]">
            <Icon path={UI_ICONS.chevronDown} size={14} className={all ? "rotate-180" : ""} />
            {all ? c.show_less : rest === 1 ? c.show_more_one : tpl(c.show_more, { n: rest })}
          </button>
        )}
      </div>
    </section>
  );
}
