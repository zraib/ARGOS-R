"use client";

import { useId } from "react";
import dynamic from "next/dynamic";
import { Icon } from "@/components/ui/Icon";
import { LocationCascade } from "@/components/org/LocationCascade";
import { UI_ICONS } from "@/lib/icons";
import { useDict } from "@/lib/store";
import { coordsText, locationLocks, type WizardForm } from "@/lib/incidents/wizard";
import type { City } from "@/lib/types";
import { fieldCls, hintCls, labelCls } from "./styles";
import type { useLocationFields } from "./useLocationFields";

// Aperçu carte réel chargé côté client uniquement (MapLibre accède à window).
const LocationPreviewMap = dynamic(
  () => import("@/components/incidents/LocationPreviewMap").then((m) => m.LocationPreviewMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[300px] items-center justify-center rounded-xl border border-line bg-surface-2 text-xs text-fg-3">
        …
      </div>
    ),
  },
);

/**
 * Étape 2 — localisation : tout en une vue, pilotée par l'aperçu carte réel.
 *
 * Trois façons de dire où : la cascade région → province → ville, les
 * coordonnées, ou un point sur la carte. Une seule tient à la fois — l'autre
 * côté se remplit tout seul et se verrouille ; le point posé sur la carte
 * remplit tout sans rien verrouiller. La ligne sous les champs dit qui tient
 * et comment reprendre la main.
 */
export function StepLocation({ form, cities, loc }: { form: WizardForm; cities: City[]; loc: ReturnType<typeof useLocationFields> }) {
  const t = useDict();
  const uid = useId();
  const locks = locationLocks(form);
  const hint =
    form.locMode === "admin" ? t.wz_loc_hint_admin : form.locMode === "coords" ? t.wz_loc_hint_coords : form.locMode === "point" ? t.wz_loc_hint_point : null;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(240px,300px)_1fr]">
      <div className="flex flex-col gap-3">
        <div>
          <label htmlFor={`${uid}-addr`} className={labelCls}>{t.f_addr}</label>
          <input id={`${uid}-addr`} list={`${uid}-places`} className={fieldCls} value={form.adresse} onChange={(e) => loc.onAddress(e.target.value)} />
          <datalist id={`${uid}-places`}>
            {cities.map((c) => (
              <option key={c.v} value={c.v} />
            ))}
          </datalist>
        </div>

        <LocationCascade
          value={{ region: form.region, province: form.prov, city: form.city }}
          onChange={loc.onPlace}
          disabled={locks.admin}
          layout="column"
        />

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${uid}-lat`} className={labelCls}>{t.wz_lat}</label>
            <input
              id={`${uid}-lat`}
              className={`${fieldCls} font-mono`}
              inputMode="decimal"
              placeholder="31.630"
              value={form.lat}
              disabled={locks.coords}
              onChange={(e) => loc.onLat(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-lng`} className={labelCls}>{t.wz_lng}</label>
            <input
              id={`${uid}-lng`}
              className={`${fieldCls} font-mono`}
              inputMode="decimal"
              placeholder="-8.010"
              value={form.lng}
              disabled={locks.coords}
              onChange={(e) => loc.onLng(e.target.value)}
            />
          </div>
        </div>

        {hint && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-fg-2">
            <span>{hint}</span>
            <button type="button" className="shrink-0 font-semibold text-accent underline-offset-2 hover:underline max-lg:min-h-[44px]" onClick={loc.clear}>
              {t.wz_loc_clear}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={loc.locate}>
            <Icon path={UI_ICONS.target} size={14} />
            {t.wz_geo_btn}
          </button>
          {loc.geoErr && <span role="alert" className="text-xs font-semibold text-danger-600 dark:text-danger-400">{t.wz_geo_err}</span>}
        </div>

        {/* Le point retenu : c'est lui qui sera enregistré, quelle que soit la façon de le dire. */}
        <dl className={`rounded-lg border px-3 py-2 ${form.pt ? "border-line bg-surface-2" : "border-dashed border-line-strong"}`}>
          <dt className={hintCls}>{t.f_coords}</dt>
          <dd className={`font-mono text-sm ${form.pt ? "text-fg" : "text-fg-3"}`}><bdi dir="ltr">{coordsText(form.pt)}</bdi></dd>
        </dl>
      </div>

      {/* Colonne carte : haut aligné sur le champ adresse (étiquette fantôme),
          bas sur la case coordonnées (la carte remplit la hauteur restante). */}
      <div className="flex flex-col">
        <span className={`${labelCls} invisible max-md:hidden`} aria-hidden="true">
          {t.f_addr}
        </span>
        <div className="min-h-[300px] flex-1">
          <LocationPreviewMap value={form.pt} onPick={loc.onPick} labels={{ hint: t.wz_map_hint, full: t.wz_fullscreen, exit: t.wz_exit_full }} />
        </div>
      </div>
    </div>
  );
}
