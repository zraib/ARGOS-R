"use client";

import { SIGNAL_FILL } from "@/components/console/signal";
import { Icon } from "@/components/ui/Icon";
import type { NearUnit } from "@/lib/command";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { useModules } from "@/lib/store";

/** Les unités proposées, à cocher : nom, ville, distance et disponibilité opérationnelle. */
export function UnitTiles({ near, picked, onChange }: { near: readonly NearUnit[]; picked: readonly string[]; onChange: (ids: string[]) => void }) {
  const a = useModules().dispositif.activate;
  const f = useFormat();
  if (near.length === 0) return <p className="text-sm text-fg-2">{a.units_none}</p>;
  return (
    <div role="group" aria-label={a.units} className="grid gap-2 sm:grid-cols-2">
      {near.map((u) => {
        const on = picked.includes(u.id);
        return (
          <button
            key={u.id}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => onChange(on ? picked.filter((x) => x !== u.id) : [...picked, u.id])}
            className={`flex min-h-[44px] min-w-0 items-center gap-3 rounded-xl border px-3 py-2 text-start transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${
              on ? "border-sec bg-sec/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--sec))]" : "border-line bg-surface-2/50 hover:border-line-strong hover:bg-surface-2"
            }`}
          >
            <span aria-hidden className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${on ? "border-sec bg-sec text-surface" : "border-line-strong"}`}>
              {on && <Icon path={UI_ICONS.check} size={11} strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1">
              <span dir="auto" className="block truncate text-[13px] font-semibold text-fg">{u.nom}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-fg-3">
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${SIGNAL_FILL[u.dispo === "ready" ? "ok" : "warn"]}`} />
                <span className="truncate">{u.ville}</span>
                <span className="ms-auto shrink-0 font-mono tabular-nums">{tpl(a.unit_far, { km: f.n(Math.round(u.km)) })}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
