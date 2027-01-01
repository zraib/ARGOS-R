"use client";

import { PinIcon } from "@/components/map/PinIcon";
import { useSketchWords } from "@/components/sketches/useSketchWords";
import { tpl } from "@/lib/i18n/format";
import { sketchIcon } from "@/lib/map/markers";
import type { SketchView } from "@/lib/sketches";
import { useModules } from "@/lib/store";

/** Un croquis dans une liste : son signe, son nom, qui l'a dessiné et qui le voit. */
export function SketchRow({ sketch: s, onOpen }: { sketch: SketchView; onOpen: () => void }) {
  const c = useModules().croquis;
  const w = useSketchWords();
  return (
    <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-start gap-2.5 px-2.5 py-2 text-start transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2">
      <PinIcon spec={sketchIcon(s)} size={22} />
      <span className="min-w-0 flex-1">
        <span dir="auto" className="block break-words text-[13px] font-semibold leading-snug text-fg [text-align:match-parent]">{w.name(s)}</span>
        <span className="block text-xs text-fg-3">{[...(s.mine ? [] : [tpl(c.by, { name: s.byName })]), w.audience(s.audience, s.side)].join(" · ")}</span>
      </span>
    </button>
  );
}
