"use client";

// ============================================================================
// IRIS — « Ce que montre la maquette »
//
// Chaque chiffre dessiné, avec sa source : la fiche, un repère humanitaire, ou
// l'implantation type. Une image convainc ; ce tableau dit ce qu'on peut en
// croire. Le nom d'un service est un bouton : la caméra va le montrer.
// ============================================================================

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_TEXT } from "@/components/console";
import { SUPPLY_SIGNAL } from "@/components/abris/signals";
import { inventory, SITE_NORMS, type InventoryKey, type InventoryRow, type ServiceKind, type SitePlan } from "@/lib/maquette";
import { SERVICE_ICON, useMaquetteTexts } from "./texts";

const UNIT: Partial<Record<InventoryKey, "m2" | "m3">> = { water: "m3", covered: "m2", land: "m2" };

export function SiteInventory({
  plan,
  reference,
  onSee,
}: {
  plan: SitePlan;
  /** Le plan de la fiche, quand on essaie une autre configuration. */
  reference: SitePlan | null;
  /** Montre un service ; absent quand il n'y a que le plan à plat. */
  onSee?: (kind: ServiceKind) => void;
}) {
  const mo = useModules();
  const q = mo.maquette;
  const { n } = useFormat();
  const text = useMaquetteTexts();
  const rows = inventory(plan);
  const before = new Map((reference ? inventory(reference) : []).map((r) => [r.key, r]));
  const missing = Object.entries(plan.missing) as [ServiceKind, NonNullable<SitePlan["missing"][ServiceKind]>][];

  const show = (key: InventoryKey, v: number | null) => (v === null ? "—" : UNIT[key] ? tpl(q[UNIT[key]], { n: n(v) }) : n(v));
  const note = (r: InventoryRow): string | null => {
    switch (r.key) {
      case "tents":
        // Un plan composé peut mêler plusieurs gabarits : une ligne chacun serait de trop, on ne dit alors que le nombre.
        return plan.tentModels.length === 1 ? tpl(q.n_tent, { form: q[`tent_${plan.tentModels[0].form}`], n: n(plan.places.find((p) => p.kind === "tent")?.beds ?? 0) }) : null;
      case "rooms":
        return plan.levels > 1 ? tpl(q.n_levels, { n: n(plan.levels) }) : q.n_levels_one;
      case "toilets":
        return tpl(q.n_toilets, { n: n(SITE_NORMS.peoplePerToilet) });
      case "taps":
        return tpl(q.n_taps, { n: n(SITE_NORMS.peoplePerTap) });
      case "water":
        return tpl(q.n_water, { n: n(SITE_NORMS.waterLitresPerPersonDay) });
      case "covered":
        return tpl(q.n_covered, { n: n(SITE_NORMS.coveredM2PerPerson) });
      case "land":
        return tpl(q.n_land, { n: n(SITE_NORMS.landM2PerPerson) });
      default:
        return null;
    }
  };
  const supply = { ok: mo.shelters.sup_ok, low: mo.shelters.sup_low, critical: mo.shelters.sup_critical }[plan.supplies];
  const cell = (r: InventoryRow, side: "full" | "now") => {
    const was = before.get(r.key)?.[side];
    const changed = reference !== null && was !== undefined && was !== r[side];
    return (
      <>
        <span className="font-mono text-[13px] font-semibold tabular-nums text-fg">{show(r.key, r[side])}</span>
        {side === "full" && r.placed !== undefined && (
          <span className={`block text-[11px] tabular-nums ${r.placed < (r.full ?? 0) ? SIGNAL_TEXT.warn : "text-fg-3"}`}>{tpl(q.inv_placed, { n: show(r.key, r.placed) })}</span>
        )}
        {changed && <span className="block text-[11px] tabular-nums text-fg-3">{tpl(q.inv_was, { n: show(r.key, was ?? null) })}</span>}
      </>
    );
  };
  const source = { record: q.src_record, norm: q.src_norm, layout: q.src_layout, plan: q.src_plan };

  return (
    <section aria-labelledby="maquette-inventaire" className="carte overflow-hidden">
      <h3 id="maquette-inventaire" className="px-4 pb-2 pt-3 text-[13px] font-semibold tracking-tight text-fg sm:px-5">
        {q.inv_title}
      </h3>
      {missing.length > 0 && (
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <p className={`text-xs font-semibold ${SIGNAL_TEXT.warn}`}>{q.missing_title}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {missing.map(([kind, needs]) => {
              const inside = (
                <>
                  <Icon path={SERVICE_ICON[kind]} size={13} className={SIGNAL_TEXT.warn} />
                  <span className="font-semibold text-fg">{text.service(kind)}</span>
                  <span className="text-fg-2">{needs.map((v) => mo.console.needs.items[v]).join(", ")}</span>
                </>
              );
              const cls = "inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 px-2.5 py-1 text-xs";
              return (
                <li key={kind}>
                  {onSee ? (
                    <button type="button" className={`${cls} text-start transition-colors hover:bg-surface-2 max-lg:min-h-[44px]`} onClick={() => onSee(kind)} title={tpl(q.inv_see, { name: text.service(kind) })}>
                      {inside}
                    </button>
                  ) : (
                    <span className={cls}>{inside}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <table className="w-full border-t border-line text-xs">
        <thead>
          <tr className="border-b border-line text-fg-3">
            <th scope="col" className="px-4 py-2 text-start font-medium sm:ps-5">{q.inv_item}</th>
            <th scope="col" className="px-2 py-2 text-end font-medium">{q.inv_full}</th>
            <th scope="col" className="px-2 py-2 pe-4 text-end font-medium sm:pe-2">{q.inv_now}</th>
            <th scope="col" className="hidden px-4 py-2 pe-5 text-start font-medium sm:table-cell">{q.inv_source}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const name = q[`i_${r.key}`];
            const hint = note(r);
            const seen = r.service;
            return (
              <tr key={r.key} className="border-b border-line/60 align-middle last:border-b-0">
                <th scope="row" className="px-4 py-2 text-start font-normal sm:ps-5">
                  {onSee && seen ? (
                    <button type="button" className="group -mx-1 inline-flex items-center gap-1.5 rounded px-1 text-[13px] text-fg hover:text-sec max-lg:min-h-[44px]" onClick={() => onSee(seen)} title={tpl(q.inv_see, { name })}>
                      {name}
                      <Icon path={UI_ICONS.target} size={12} className="text-fg-3 group-hover:text-sec" />
                    </button>
                  ) : (
                    <span className="text-[13px] text-fg">{name}</span>
                  )}
                  {hint && <span className="block text-[11px] text-fg-3">{hint}</span>}
                  <span className="block text-[11px] text-fg-3 sm:hidden">{source[r.source]}</span>
                </th>
                {r.key === "supplies" ? (
                  <td colSpan={2} className={`px-2 py-2 pe-4 text-end text-[13px] font-semibold sm:pe-2 ${SIGNAL_TEXT[SUPPLY_SIGNAL[plan.supplies]]}`}>
                    {supply}
                  </td>
                ) : (
                  <>
                    <td className="px-2 py-2 text-end">{cell(r, "full")}</td>
                    <td className="px-2 py-2 pe-4 text-end sm:pe-2">{cell(r, "now")}</td>
                  </>
                )}
                <td className="hidden px-4 py-2 pe-5 text-fg-2 sm:table-cell">{source[r.source]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-3 text-xs leading-relaxed text-fg-2 sm:px-5">{plan.composed ? q.honesty_composed : q.honesty}</p>
    </section>
  );
}
