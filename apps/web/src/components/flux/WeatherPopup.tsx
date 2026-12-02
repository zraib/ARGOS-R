"use client";

// ============================================================================
// IRIS — pop-up de prévisions météo d'un point de la carte
// Ouverte depuis le menu contextuel (Maj + clic droit). Reprend les détails de
// l'ancienne page Météo : conditions actuelles + 7 jours, sans défilement.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { FLUX, wmoText } from "@/lib/i18n/flux";
import { localeOf } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Lang, WeatherForecast } from "@/lib/types";

/** Jour court dans la langue de l'interface (mer. 6). */
function fmtDay(dateISO: string, lang: Lang): string {
  const d = new Date(dateISO);
  if (Number.isNaN(d.getTime())) return dateISO;
  return d.toLocaleDateString(localeOf(lang), { weekday: "short", day: "numeric" });
}
const hm = (iso: string) => (iso && iso.length >= 16 ? iso.slice(11, 16) : "—");
/** Nombre suivi de son unité (symbole international), séparés d'une espace insécable. */
const unite = (v: number | string, u: string) => `${v}\u00a0${u}`;

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre truncate">{label}</dt>
      {/* Isolé du sens d'écriture : en arabe, « 12 km/h » garde le nombre devant son unité. */}
      <dd className="mt-0.5 text-sm font-semibold tabular-nums text-fg"><bdi>{value}</bdi></dd>
    </div>
  );
}

/**
 * Prévisions complètes pour un point [lng, lat] cliqué sur la carte.
 * `place` : nom de la ville la plus proche du clic (≤ 35 km) — le titre
 * l'affiche à la place des coordonnées brutes quand il est connu.
 */
export function WeatherPopup({ ll, place, onClose }: { ll: [number, number]; place?: string | null; onClose: () => void }) {
  const lang = useArgos((s) => s.lang);
  const f = FLUX[lang];
  const a = useModules().anticipation;
  const fmt = useFormat();
  const [fc, setFc] = useState<WeatherForecast | null>(null);
  const [loading, setLoading] = useState(true);
  // « Réessayer » relance la lecture sans fermer la fiche.
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void api.getWeatherForecast(ll[1], ll[0]).then((res) => {
      if (!alive) return;
      setFc(res.data ?? null);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [ll, essai]);

  const now = fc?.current;
  const w = now ? wmoText(now.code, lang) : null;
  const today = fc?.daily[0];

  return (
    <Modal open title={`${f.wx_title} — ${place ?? `${ll[1].toFixed(3)}, ${ll[0].toFixed(3)}`}`} onClose={onClose} size="xl">
      {loading ? (
        <div role="status" className="py-16 text-center text-sm text-fg-3">{a.loading}</div>
      ) : !fc || !now || !w ? (
        <EmptyState label={a.weather.unavailable}>
          <div className="mt-3">
            <button type="button" className="btn-discret cible-tactile text-[13px]" onClick={() => setEssai((n) => n + 1)}>
              {a.retry}
            </button>
          </div>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Conditions actuelles */}
          <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
            <div className="flex items-center gap-4">
              <span aria-hidden className="text-6xl leading-none">{w.icon}</span>
              <div>
                <div className="text-4xl font-semibold tabular-nums tracking-tight text-fg">{unite(now.temp, "°C")}</div>
                <div className="mt-1 text-sm text-fg-2">{w.label} · {f.wx_feels_short} {now.feels}°</div>
              </div>
            </div>
            <dl className="grid flex-1 grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
              <Metric label={f.wx_humidity} value={fmt.pct(now.humidity)} />
              <Metric label={f.wx_wind} value={unite(fmt.n(now.wind), "km/h")} />
              <Metric label={f.wx_gust} value={unite(fmt.n(now.gust), "km/h")} />
              <Metric label={f.wx_pressure} value={unite(fmt.n(now.pressure), "hPa")} />
              <Metric label={f.wx_cloud} value={fmt.pct(now.cloud)} />
              <Metric label={f.wx_precip} value={unite(fmt.n(now.precip), "mm")} />
            </dl>
          </div>

          {/* Prévisions 7 jours. Sept colonnes ne tiennent pas à 390 px : la
              rangée défile dans sa boîte plutôt que d'écraser les chiffres. */}
          <section aria-labelledby="meteo-previsions">
            <h3 id="meteo-previsions" className="surtitre mb-2">{f.wx_forecast}</h3>
            <ol className="grid grid-flow-col auto-cols-[minmax(68px,1fr)] gap-2 overflow-x-auto pb-1">
              {fc.daily.map((d, i) => {
                const wd = wmoText(d.code, lang);
                return (
                  <li
                    key={d.date}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-center ${
                      i === 0 ? "border-accent-fill/50 bg-accent-fill/10" : "border-line bg-surface-2"
                    }`}
                  >
                    <div className={`text-xs font-medium ${i === 0 ? "text-fg" : "text-fg-2"}`}>{i === 0 ? f.wx_today : fmtDay(d.date, lang)}</div>
                    <div aria-hidden className="text-2xl leading-none">{wd.icon}</div>
                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span className="text-sm font-semibold text-fg">{d.tmax}°</span>
                      <span className="text-xs text-fg-3">{d.tmin}°</span>
                    </div>
                    <div className="min-h-[14px] text-[11px] font-medium tabular-nums text-blue-700 dark:text-blue-400">{d.precip > 0 ? unite(fmt.n(d.precip), "mm") : ""}</div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Repères du jour */}
          {today && (
            <dl className="grid grid-cols-3 gap-4 border-t border-line pt-3">
              <Metric label={f.wx_sunrise} value={hm(today.sunrise)} />
              <Metric label={f.wx_sunset} value={hm(today.sunset)} />
              <Metric label={f.wx_uv} value={`${today.uvMax}`} />
            </dl>
          )}
        </div>
      )}
    </Modal>
  );
}
