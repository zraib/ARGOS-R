"use client";

import { STAGE_TONE } from "@/components/releases/stages";
import { Pill } from "@/components/ui/Pill";
import { useFormat } from "@/lib/i18n/useFormat";
import { returnedFor, since, type ReleaseView } from "@/lib/releases";
import { useModules } from "@/lib/store";

/** Un communiqué dans une liste : son titre, son étape, et s'il attend ce compte. */
export function ReleaseRow({ release: r, on = false, onOpen }: { release: ReleaseView; /** `wide` : ouvert à côté de la liste, donc sur grand écran seulement. */ on?: boolean | "wide"; onOpen: () => void }) {
  const c = useModules().communiques;
  const { when } = useFormat();
  const returned = returnedFor(r);
  return (
    <button
      type="button"
      aria-current={on ? true : undefined}
      onClick={onOpen}
      className={`relative flex w-full flex-col gap-1.5 px-4 py-3 text-start transition-colors hover:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${on === "wide" ? "lg:bg-sec/[0.07]" : on ? "bg-sec/[0.07]" : ""}`}
    >
      {on && <span aria-hidden className={`absolute inset-y-0 start-0 w-0.5 bg-sec ${on === "wide" ? "max-lg:hidden" : ""}`} />}
      <span dir="auto" className="line-clamp-2 text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{r.title}</span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-3">
        <Pill tone={returned ? "amber" : STAGE_TONE[r.stage]} label={returned ? c.back_to_write : c.stages[r.stage]} size="sm" />
        {r.awaitsMe && <Pill tone="gold" label={c.yours} size="sm" />}
        <span dir="ltr" className="font-mono text-[11px]">{r.id}</span>
        <span>{when(since(r))}</span>
      </span>
    </button>
  );
}
