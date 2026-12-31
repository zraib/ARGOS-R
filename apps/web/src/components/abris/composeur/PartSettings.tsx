"use client";

// Régler ce qu'on a choisi : le nombre et la taille des tentes, les salles et
// les places d'un bâtiment, les cabines, l'eau. Sans choix, le terrain
// lui-même. Les mêmes tuiles et les mêmes compteurs que partout ailleurs.

import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { ChoiceTiles, Stepper } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { LAYOUT_LIMITS, PART_PARAMS, boxOf, param, partRect, standardBeds, type LayoutDraft, type PartParam, type ShelterPart } from "@/lib/maquette";

/** Des valeurs rapides là où l'on hésite. */
const PRESETS: Partial<Record<string, readonly number[]>> = { "tents.count": [8, 16, 24, 40], "tents.perTent": [5, 6, 10, 50], "toilets.count": [4, 8, 12, 20], "hall.beds": [80, 120, 240, 480] };

export function PartSettings({ part, onParam }: { part: ShelterPart; onParam: (key: PartParam, value: number) => void }) {
  const q = useModules().composeur;
  const mq = useModules().maquette;
  const { n } = useFormat();
  const names: Partial<Record<PartParam, string>> = {
    count: part.type === "tents" ? q.tents_count : part.type === "toilets" ? q.cabins : q.vehicles,
    perTent: q.tents_per,
    rooms: part.type === "dorm" ? q.rooms_dorm : q.rooms_wing,
    levels: q.levels,
    beds: q.beds,
    tanks: q.tanks,
    taps: q.taps,
    w: q.length,
    d: q.width,
  };
  const params = PART_PARAMS[part.type];
  const shown = (Object.keys(params) as PartParam[]).filter((k) => names[k]);
  const standard = part.type === "wing" || part.type === "dorm" ? standardBeds(part) : null;
  const e = boxOf(partRect(part));
  return (
    <div className="flex flex-col gap-3">
      {shown.length > 0 && (
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-3.5">
          {shown.map((key) => {
            const [min, max] = params[key] as readonly [number, number, number];
            return (
              <Stepper key={key} label={names[key] as string} value={param(part, key)} onChange={(v) => onParam(key, v)} min={min} max={max} step={key === "beds" ? 8 : 1} presets={PRESETS[`${part.type}.${key}`]} />
            );
          })}
        </div>
      )}
      {standard !== null && standard !== param(part, "beds") && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-2">
          {tpl(q.beds_standard, { n: n(standard) })}
          <button type="button" className="btn-discret px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => onParam("beds", standard)}>
            {q.beds_apply}
          </button>
        </p>
      )}
      {part.type === "tents" && (
        <ChoiceTiles
          label={q.tents_rows}
          compact
          columns="grid-cols-2"
          tiles={[
            { value: "2", title: q.rows_2 },
            { value: "1", title: q.rows_1 },
          ]}
          value={param(part, "rows") === 1 ? "1" : "2"}
          onChange={(v) => onParam("rows", Number(v))}
        />
      )}
      {part.type === "water" && param(part, "tanks") > 0 && (
        <ChoiceTiles
          label={q.tank_size}
          compact
          columns="grid-cols-2"
          tiles={[5, 45].map((v) => ({ value: String(v), title: tpl(mq.m3, { n: n(v) }) }))}
          value={String(param(part, "tankM3"))}
          onChange={(v) => onParam("tankM3", Number(v))}
        />
      )}
      <p className="text-[11px] tabular-nums text-fg-3">{tpl(q.footprint, { w: n(Math.round((e.x1 - e.x0) * 10) / 10), d: n(Math.round((e.z1 - e.z0) * 10) / 10) })}</p>
    </div>
  );
}

export function SiteSettings({ layout, onChange, onFit }: { layout: LayoutDraft; onChange: (patch: Partial<Pick<LayoutDraft, "w" | "d" | "gateX">>) => void; onFit: () => void }) {
  const q = useModules().composeur;
  const half = Math.floor(layout.w / 2 - 3);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3.5">
        <Stepper label={q.site_w} value={Math.round(layout.w)} onChange={(w) => onChange({ w })} min={LAYOUT_LIMITS.siteMin} max={LAYOUT_LIMITS.siteMax} step={5} />
        <Stepper label={q.site_d} value={Math.round(layout.d)} onChange={(d) => onChange({ d })} min={LAYOUT_LIMITS.siteMin} max={LAYOUT_LIMITS.siteMax} step={5} />
        <div className="col-span-2">
          <Stepper label={q.site_gate} value={Math.round(layout.gateX)} onChange={(gateX) => onChange({ gateX })} min={-half} max={half} step={2} />
        </div>
      </div>
      <button type="button" className="btn-secondaire justify-center px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={onFit} disabled={layout.parts.length === 0}>
        <Icon path={UI_ICONS.shrink} size={14} />
        {q.site_fit}
      </button>
    </div>
  );
}
