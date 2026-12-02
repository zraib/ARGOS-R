"use client";

import { useMemo } from "react";
import { useArgos, useDict } from "@/lib/store";
import { citiesOf, provinceLL, provincesOf, regionsOf } from "@/lib/geo";
import type { City, Province } from "@/lib/types";

// ============================================================================
// Cascade Région → Province → Ville — LE sélecteur de lieu de l'application.
//
// Chaque modale à localisation (unité, hôpital, abri, rattachement d'un compte)
// l'emploie ; aucune ne refait ses listes. Changer la région vide la province
// si elle n'en est plus, changer la province vide la ville si elle n'en est
// plus : on ne peut pas afficher Safi sous Chichaoua.
// ============================================================================

export interface LocationValue {
  region: string;
  province: string;
  city: string;
}

export const EMPTY_LOCATION: LocationValue = { region: "", province: "", city: "" };

const labelCls = "mb-1 block text-xs font-medium text-fg-2";
// 16 px sur téléphone : sous cette taille, iOS zoome à la mise au point.
const inputCls = "input-champ text-base md:text-sm";

export function LocationCascade({
  value,
  onChange,
  withCity = true,
  disabled = false,
  layout = "row",
}: {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  /** Sans ville : région et province seulement (rattachement d'un compte, par exemple). */
  withCity?: boolean;
  disabled?: boolean;
  /** `column` empile les trois listes — pour un volet étroit comme celui du wizard. */
  layout?: "row" | "column";
}) {
  const t = useDict();
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const regions = useMemo(() => regionsOf(provinces), [provinces]);
  const provs = useMemo(() => provincesOf(provinces, value.region || undefined), [provinces, value.region]);
  const villes = useMemo(
    () => citiesOf(cities, value.province || undefined, value.region || undefined),
    [cities, value.province, value.region],
  );

  const setRegion = (region: string) => {
    const p = provinces.find((x) => x.v === value.province);
    const province = p && p.region === region ? value.province : "";
    const c = cities.find((x) => x.v === value.city);
    const city = c && c.region === region && (!province || c.province === province) ? value.city : "";
    onChange({ region, province, city });
  };
  const setProvince = (province: string) => {
    const p = provinces.find((x) => x.v === province);
    const c = cities.find((x) => x.v === value.city);
    onChange({
      region: p?.region ?? value.region,
      province,
      city: c && (!province || c.province === province) ? value.city : "",
    });
  };
  const setCity = (city: string) => {
    const c = cities.find((x) => x.v === city);
    onChange({ region: c?.region ?? value.region, province: c?.province ?? value.province, city });
  };

  // Chaque liste est ENGLOBÉE par son libellé : elle est nommée pour un lecteur
  // d'écran sans identifiant à apparier, et le libellé devient cliquable.
  return (
    <div className={`grid grid-cols-1 gap-3 ${layout === "column" ? "" : withCity ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      <label className="block min-w-0">
        <span className={labelCls}>{t.f_region}</span>
        <select className={inputCls} value={value.region} onChange={(e) => setRegion(e.target.value)} disabled={disabled}>
          <option value="">—</option>
          {regions.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="block min-w-0">
        <span className={labelCls}>{t.f_prov}</span>
        <select className={inputCls} value={value.province} onChange={(e) => setProvince(e.target.value)} disabled={disabled}>
          <option value="">—</option>
          {provs.map((p) => (
            <option key={p.v} value={p.v}>{p.v}</option>
          ))}
        </select>
      </label>
      {withCity && (
        <label className="block min-w-0">
          <span className={labelCls}>{t.f_city}</span>
          <select className={inputCls} value={value.city} onChange={(e) => setCity(e.target.value)} disabled={disabled}>
            <option value="">—</option>
            {villes.map((c) => (
              <option key={c.v} value={c.v}>{c.v}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** La province choisie, résolue dans le référentiel. */
export function locationProvince(value: LocationValue, provinces: readonly Province[]): Province | undefined {
  return provinces.find((p) => p.v === value.province);
}

/** Coordonnées du lieu : la ville si elle est nommée, sinon le chef-lieu de la province. */
export function locationLL(value: LocationValue, provinces: readonly Province[], cities: readonly City[]): [number, number] | undefined {
  const c = value.city ? cities.find((x) => x.v === value.city) : undefined;
  if (c) return c.ll;
  const p = locationProvince(value, provinces);
  return p ? provinceLL(p) : undefined;
}
