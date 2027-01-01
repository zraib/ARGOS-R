"use client";

// ============================================================================
// IRIS — les familles d'un abri (réponse 73, ADR 0051)
//
// Combien de personnes sont inscrites parmi celles qu'on héberge, les familles
// qui arrivent d'un autre abri, puis le registre : une carte par famille, le
// nombre de personnes en grand, ce dont elle a besoin. Qui ne lit pas les noms
// voit le reste.
// ============================================================================

import { useState } from "react";
import { FilterChips, TickMeter } from "@/components/console";
import { DepartureModal } from "@/components/families/DepartureModal";
import { FamilyModal, type FamilyWindow } from "@/components/families/FamilyModal";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import type { Shelter } from "@/lib/data/modules";
import { api } from "@/lib/api";
import { familiesShown, familyCounts, type FamilyFilter, type Household, type HouseholdsView } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";
import type { Reading } from "@/lib/useReading";

/** Un abri de cent familles se parcourt ; il ne se déroule pas d'un bloc. */
const PAGE = 12;

export function FamiliesPanel({ shelter, reading }: { shelter: Shelter; reading: Reading<HouseholdsView> }) {
  const m = useModules();
  const f = m.familles;
  const r = f.register;
  const { n, pct, when } = useFormat();
  const [filter, setFilter] = useState<FamilyFilter>("here");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<FamilyWindow | null>(null);
  const [leaving, setLeaving] = useState<Household | null>(null);
  const ending = useFamilyGesture();
  const view = reading.data;

  if (!view) {
    if (reading.status === "loading") return <EmptyState carte label={m.conduite.triage.loading} />;
    return (
      <EmptyState carte label={m.conduite.triage.load_error}>
        <button type="button" className="btn-secondaire mx-auto mt-3 text-sm" onClick={reading.retry}>
          <Icon path={UI_ICONS.refresh} size={14} />
          {m.conduite.retry}
        </button>
      </EmptyState>
    );
  }

  const counts = familyCounts(view);
  const rest = Math.max(0, view.occupants - view.registered);
  const share = view.occupants > 0 ? Math.min(100, Math.round((view.registered / view.occupants) * 100)) : null;
  const rows = familiesShown(view.families, filter, q);
  const hidden = [...view.families, ...view.announced].some((h) => h.namesHidden);
  const crowd = (p: number) => (p === 1 ? f.people.one : tpl(f.people.many, { n: n(p) }));
  const nameOf = (h: Household) => h.head ?? `${f.reserved} · ${h.id}`;
  const saved = (next: HouseholdsView) => {
    reading.put(next);
    setOpen(null);
    setLeaving(null);
  };
  /** Ceux qui manquent ne viennent plus : les places se libèrent. */
  const end = async (id: string) => {
    if (await ending.play(() => api.closeArrival(id), r.ended)) reading.retry();
  };
  const turn = (v: FamilyFilter) => {
    setFilter(v);
    setShown(PAGE);
  };

  return (
    <>
      <section className="carte trame-console flex flex-col overflow-hidden gap-4 p-4 sm:p-5" aria-labelledby="familles-registre">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <h3 id="familles-registre" className="text-[15px] font-semibold text-fg">{r.title}</h3>
            <p className="mt-0.5 text-[13px] leading-snug text-fg-2">{view.occupants === 0 ? r.empty : rest === 0 ? r.done : tpl(r.rest, { n: n(rest) })}</p>
          </div>
          {view.canKeep && (
            <button type="button" className="btn-primaire cible-tactile text-sm max-sm:w-full max-sm:justify-center" onClick={() => setOpen({ mode: "add" })}>
              <Icon path={UI_ICONS.plus} size={14} />
              {r.add}
            </button>
          )}
        </div>
        <div>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="surtitre">{r.registered}</span>
            <span className="text-xl font-semibold tabular-nums leading-none text-fg">{n(view.registered)}</span>
            <span className="text-xs tabular-nums text-fg-3">{tpl(r.of, { n: n(view.occupants) })}</span>
          </p>
          <TickMeter className="mt-2" value={share} signal={share === null ? "idle" : share >= 90 ? "ok" : share >= 60 ? "warn" : "high"} label={r.registered} display={share === null ? undefined : pct(share)} ticks={40} />
        </div>
      </section>

      {view.expected.length > 0 && (
        <section className="carte overflow-hidden border-amber-500/50" aria-labelledby="familles-terrain">
          <header className="border-b border-line px-4 py-3">
            <h3 id="familles-terrain" className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <span aria-hidden className="h-2 w-2 rounded-full bg-amber-500 ring-[3px] ring-amber-500/25" />
              {r.expected}
              <span className="rounded-full bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg-2">{crowd(view.expected.reduce((a, x) => a + x.awaited, 0))}</span>
            </h3>
            <p className="mt-0.5 text-xs text-fg-3">{r.expected_hint}</p>
          </header>
          <ul className="divide-y divide-line">
            {view.expected.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="text-[13px] font-semibold text-fg"><bdi>{x.from}</bdi></p>
                  <p className="text-xs text-fg-2">
                    {[crowd(x.awaited), x.people > x.awaited && tpl(r.expected_in, { r: n(x.people - x.awaited), n: n(x.people) })].filter(Boolean).join(" · ")}
                  </p>
                  <p className="text-xs text-fg-3"><bdi>{tpl(r.expected_by, { name: x.byName, when: when(x.at) })}</bdi></p>
                </div>
                {view.canKeep && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={ending.busy} className="btn-discret cible-tactile text-sm" aria-label={tpl(r.act, { what: r.expected_end, name: x.from })} onClick={() => void end(x.id)}>
                      {r.expected_end}
                    </button>
                    <button type="button" className="btn-primaire cible-tactile text-sm" aria-label={tpl(r.act, { what: r.add, name: x.from })} onClick={() => setOpen({ mode: "arrival", arrival: x })}>
                      {r.add}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {ending.error && <p role="alert" className="border-t border-line px-4 py-2.5 text-xs font-medium text-red-700 dark:text-danger-400">{ending.error}</p>}
        </section>
      )}

      {view.announced.length > 0 && (
        <section className="carte overflow-hidden border-amber-500/50" aria-labelledby="familles-attendues">
          <header className="border-b border-line px-4 py-3">
            <h3 id="familles-attendues" className="flex items-center gap-2 text-[13px] font-semibold text-fg">
              <span aria-hidden className="h-2 w-2 rounded-full bg-amber-500 ring-[3px] ring-amber-500/25" />
              {r.waiting}
              <span className="rounded-full bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg-2">{n(view.announced.length)}</span>
            </h3>
            <p className="mt-0.5 text-xs text-fg-3">{r.waiting_hint}</p>
          </header>
          <ul className="divide-y divide-line">
            {view.announced.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p dir="auto" className="text-[13px] font-semibold text-fg [text-align:match-parent]">{nameOf(h)}</p>
                  <p className="text-xs text-fg-2">
                    {crowd(h.people)} · {tpl(r.from, { name: h.from, when: when(h.left?.at ?? h.updatedAt) })}
                  </p>
                </div>
                {view.canKeep && (
                  <button type="button" className="btn-primaire cible-tactile text-sm" aria-label={tpl(r.act, { what: r.receive, name: nameOf(h) })} onClick={() => setOpen({ mode: "receive", family: h })}>
                    {r.receive}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {view.families.length === 0 ? (
        <EmptyState carte label={r.none} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <FilterChips<FamilyFilter>
              label={r.title}
              value={filter}
              onChange={turn}
              format={n}
              options={[
                { value: "here", label: r.here, count: counts.here },
                { value: "needs", label: r.needs, count: counts.needs },
                { value: "gone", label: r.gone, count: counts.gone },
              ]}
            />
            {!hidden && (
              <label className="relative min-w-0 flex-1 basis-52 sm:max-w-xs sm:ms-auto">
                <span className="sr-only">{r.search}</span>
                <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
                <input
                  type="search"
                  dir="auto"
                  className="input-champ h-10 ps-9 text-base md:text-sm"
                  value={q}
                  placeholder={r.search}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setShown(PAGE);
                  }}
                />
              </label>
            )}
          </div>
          {hidden && <p className="text-xs text-fg-3">{r.hidden}</p>}
          {rows.length === 0 ? (
            <EmptyState carte label={r.none_match} />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {rows.slice(0, shown).map((h) => (
                <li key={h.id} className="carte flex flex-col gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-lg border font-mono text-lg font-semibold tabular-nums ${h.left ? "border-line bg-surface-2 text-fg-3" : "border-sec/40 bg-sec/10 text-sec"}`}>
                      {n(h.people)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p dir="auto" className={`break-words text-sm font-semibold leading-snug [text-align:match-parent] ${h.head ? "text-fg" : "text-fg-2"}`}>{h.head ?? f.reserved}</p>
                      <p className="text-xs text-fg-3">
                        <span dir="ltr" className="font-mono">{h.id}</span> · <span className="sr-only">{crowd(h.people)} · </span>
                        {h.left ? tpl(r.left_on, { when: when(h.left.at) }) : tpl(r.arrived, { when: when(h.arrivedAt) })}
                      </p>
                    </div>
                  </div>
                  {h.left && (
                    <p className="flex items-start gap-1.5 text-[13px] leading-snug text-fg-2">
                      <Icon path={UI_ICONS.map} size={14} className="mt-0.5 shrink-0 text-fg-3" />
                      <span>
                        {f.to[h.left.to]}
                        {(h.left.shelterName ?? h.left.place) && (
                          <>
                            {" · "}
                            <bdi>{h.left.shelterName ?? h.left.place}</bdi>
                          </>
                        )}
                      </span>
                    </p>
                  )}
                  {h.needs.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {h.needs.map((x) => (
                        <li key={x} className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-400">{f.needs[x]}</li>
                      ))}
                    </ul>
                  )}
                  {h.note && <p dir="auto" className="text-xs leading-relaxed text-fg-2 [text-align:match-parent]">{h.note}</p>}
                  {view.canKeep && !h.left && (
                    <div className="mt-auto flex gap-2 border-t border-line pt-3">
                      <button type="button" className="btn-secondaire cible-tactile flex-1 justify-center text-xs" aria-label={tpl(r.act, { what: r.edit, name: nameOf(h) })} onClick={() => setOpen({ mode: "edit", family: h })}>
                        <Icon path={UI_ICONS.edit} size={13} />
                        {r.edit}
                      </button>
                      <button type="button" className="btn-secondaire cible-tactile flex-1 justify-center text-xs" aria-label={tpl(r.act, { what: r.depart, name: nameOf(h) })} onClick={() => setLeaving(h)}>
                        <Icon path={UI_ICONS.logout} size={13} className="rtl:-scale-x-100" />
                        {r.depart}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {rows.length > shown && (
            <button type="button" className="btn-discret cible-tactile self-center text-sm" onClick={() => setShown((x) => x + PAGE)}>
              {tpl(r.more, { n: n(Math.min(PAGE, rows.length - shown)) })}
            </button>
          )}
        </>
      )}

      {open && <FamilyModal shelter={shelter} view={view} window={open} onClose={() => setOpen(null)} onSaved={saved} />}
      {leaving && <DepartureModal shelter={shelter} family={leaving} onClose={() => setLeaving(null)} onSaved={saved} />}
    </>
  );
}
