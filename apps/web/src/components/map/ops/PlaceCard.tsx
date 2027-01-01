"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { WeatherPopup } from "@/components/flux/WeatherPopup";
import { SideMark } from "@/components/console/SideMark";
import { PLACE_PIN, hitKey, mapHits } from "@/components/map/ops/hits";
import { PinIcon } from "@/components/map/PinIcon";
import { PanelBody, PanelFooter } from "@/components/map/parts/Panel";
import type { SelInfo } from "@/components/map/parts/shared";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { SketchGestures, hasSketchActs } from "@/components/sketches/SketchCard";
import { TracingCard, TracingGestures } from "@/components/tracings/TracingCard";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import { isActiveIncident } from "@/lib/derive";
import { freeBeds } from "@/lib/hospitals";
import { FLUX } from "@/lib/i18n/flux";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { aroundPoint } from "@/lib/map/around";
import { healthPin, shelterPin, unitPin } from "@/lib/map/markers";
import { hospKind } from "@/lib/hospitals";
import { MAP_WELL } from "@/lib/map/overlay";
import { placeOf } from "@/lib/map/place";
import type { PinSpec } from "@/lib/map/pins";
import { mayRead } from "@/lib/permissions";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { MarkerKind } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

/** Un geste rond, son nom dessous : ce qu'on peut faire de ce qu'on a choisi. */
function RoundAction({ icon, label, onClick, main = false }: { icon: string; label: string; onClick: () => void; main?: boolean }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-[69px] flex-col items-center gap-1.5 rounded-lg py-1 text-center">
      <span className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${main ? "bg-accent-fill text-accent-on group-hover:opacity-90" : "border border-line-strong bg-surface text-accent group-hover:bg-surface-3"}`}>
        <Icon path={icon} size={18} strokeWidth={2} />
      </span>
      <span className="text-[11.5px] font-medium leading-tight text-fg-2 group-hover:text-fg">{label}</span>
    </button>
  );
}

/** Le plus proche de chaque espèce : prêt, avec des lits, avec des places. Un clic y mène. */
function Nearest({ from }: { from: [number, number] }) {
  const c = useModules().carte;
  const f = useFormat();
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const select = useArgos((s) => s.select);
  const near = useMemo(() => aroundPoint(from, { units, hospitals, shelters }), [from, units, hospitals, shelters]);
  const beds = near.hospital ? freeBeds(near.hospital.item) : null;
  const rows: { kind: MarkerKind; id: string; pin: PinSpec; what: string; name: string; km: number }[] = [
    ...(near.unit ? [{ kind: "unit" as const, id: near.unit.item.id, pin: unitPin(near.unit.item), what: c.around_unit, name: near.unit.item.nom, km: near.unit.km }] : []),
    ...(near.hospital
      ? [{ kind: "hosp" as const, id: near.hospital.item.id, pin: healthPin(hospKind(near.hospital.item)), what: [c.around_hospital, ...(beds === null ? [] : [tpl(c.around_beds, { n: f.n(beds) })])].join(" · "), name: near.hospital.item.nom, km: near.hospital.km }]
      : []),
    ...(near.shelter
      ? [{ kind: "shelter" as const, id: near.shelter.item.id, pin: shelterPin(near.shelter.item), what: `${c.around_shelter} · ${tpl(c.around_places, { n: f.n(near.shelter.item.capacity - near.shelter.item.occupants) })}`, name: near.shelter.item.nom, km: near.shelter.km }]
      : []),
  ];
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="surtitre">{c.around}</span>
        <span className="text-[11.5px] text-fg-3">{c.around_hint}</span>
      </h3>
      <ul className={`divide-y divide-line overflow-hidden ${MAP_WELL}`}>
        {rows.map((r) => (
          <li key={r.kind}>
            <button type="button" onClick={() => select(r.kind, r.id)} className="flex min-h-[48px] w-full items-center gap-2.5 px-2.5 py-1.5 text-start transition-colors hover:bg-surface-3 focus-visible:-outline-offset-2">
              <PinIcon spec={r.pin} size={22} />
              <span className="min-w-0 flex-1">
                <bdi className="block truncate font-medium text-fg">{r.name}</bdi>
                <span className="block truncate text-[12px] text-fg-3">{r.what}</span>
              </span>
              <span className="shrink-0 text-[12.5px] font-semibold tabular-nums text-fg-2">{tpl(c.val_km, { v: f.n(r.km, { maximumFractionDigits: r.km < 10 ? 1 : 0 }) })}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le repère de ce qui est choisi, tel que la carte le pose. */
export function usePlacePin(): PinSpec {
  const sel = useArgos((s) => s.selMarker);
  return useMemo(() => (sel ? mapHits(useArgos.getState()).find((h) => h.key === hitKey(sel.kind, sel.id))?.pin : undefined) ?? PLACE_PIN, [sel]);
}

/**
 * La fiche de ce qui est choisi sur la carte : ce que c'est, ce qu'on peut en
 * faire, ce qui s'y trouve au plus près. Pour un lieu quelconque (commune,
 * coordonnées, clic droit), les mêmes gestes partent de ce lieu.
 */
export function PlaceCard({ sel, onDraw }: { sel: SelInfo | null; /** Dessiner autour de cette opération, si ce compte trace. */ onDraw?: (incidentId: string) => void }) {
  const t = useDict();
  const c = useModules().carte;
  const lang = useArgos((s) => s.lang);
  const permissions = useArgos((s) => s.permissions);
  const marker = useArgos((s) => s.selMarker);
  const point = useArgos((s) => s.mapPoint);
  const clear = useArgos((s) => s.clearSelection);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const setMeasure = useArgos((s) => s.setMeasure);
  const openWizard = useArgos((s) => s.openWizard);
  const showToast = useArgos((s) => s.showToast);
  const canRecordDamage = useArgos((s) => (s.damageBoard?.canRecord ?? false) && s.incidents.some(isActiveIncident));
  const damageWord = useModules().conduite.damage.at_map;
  const canDeclare = useCan("incidents:create");
  const canLog = useCan("logbook:create");
  const log = useModules().journal.log.write;
  const openCommand = useArgos((s) => s.openCommand);
  const canBrief = useCan("logbook:view");
  const brief = useModules().briefing.title;
  const openBriefing = useArgos((s) => s.openBriefing);
  const ll = useArgos((s) => s.mapPoint?.ll ?? placeOf(s.selMarker, s));
  const operation = useArgos((s) => marker?.kind === "inc" && s.incidents.some((i) => i.id === marker.id && isActiveIncident(i)));
  const traceActs = useArgos((s) => Boolean(sel?.trace && s.tracingsBoard?.tracings.some((x) => x.id === sel.trace && x.may.length > 0)));
  const sketchActs = useArgos((s) => hasSketchActs(s, sel?.sketch));
  const [weather, setWeather] = useState(false);

  const gestures = (
    <div className="flex flex-wrap gap-x-1 gap-y-2">
      {sel?.action && <RoundAction main icon={UI_ICONS.file} label={c.place_open} onClick={sel.action} />}
      {point && canDeclare && <RoundAction main icon={UI_ICONS.plus} label={c.place_declare} onClick={() => openWizard(point.ll)} />}
      {(point || operation) && canRecordDamage && <RoundAction icon={NAV_ICONS.damage} label={damageWord} onClick={() => openCommand(point ? { kind: "damage", ll: point.ll } : { kind: "damage", incidentId: marker?.id })} />}
      {operation && marker && canBrief && <RoundAction icon={UI_ICONS.easel} label={brief} onClick={() => openBriefing(marker.id)} />}
      {operation && marker && onDraw && <RoundAction icon={UI_ICONS.pencil} label={c.place_draw} onClick={() => onDraw(marker.id)} />}
      {operation && marker && canLog && <RoundAction icon={UI_ICONS.edit} label={log} onClick={() => openCommand({ kind: "log", incidentId: marker.id })} />}
      {ll && (
        <RoundAction
          icon={UI_ICONS.ruler}
          label={c.place_measure}
          onClick={() => {
            setMeasure(() => ({ on: true, pts: [ll], route: null }));
            clear();
          }}
        />
      )}
      {ll && mayRead(permissions, "seismic:view") && <RoundAction icon={NAV_ICONS.weather} label={FLUX[lang].wx_here} onClick={() => setWeather(true)} />}
      {ll && <RoundAction icon={UI_ICONS.zoomIn} label={c.place_zoom} onClick={() => setMapCenter(ll, 14)} />}
    </div>
  );

  const coords = ll && (
    <div className="flex items-center justify-between gap-2 text-[12.5px] text-fg-2">
      <span dir="ltr" className="font-mono tabular-nums">
        {ll[1].toFixed(5)}, {ll[0].toFixed(5)}
      </span>
      <button
        type="button"
        onClick={() => void navigator.clipboard?.writeText(`${ll[1].toFixed(5)}, ${ll[0].toFixed(5)}`).then(() => showToast(c.place_copied))}
        className="btn-discret min-h-11 !px-2 !py-1 text-[12.5px] lg:min-h-8"
      >
        <Icon path={UI_ICONS.copy} size={14} />
        {c.place_copy}
      </button>
    </div>
  );

  return (
    <>
      <PanelBody>
        {sel && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge type={sel.badgeType} label={sel.badgeLabel} />
            {sel.side && <SideMark side={sel.side} />}
            {/* Ville, région, intitulé d'opération : du texte de données, qui garde son sens de lecture. */}
            <bdi className="min-w-0 text-fg-2">{sel.sub}</bdi>
          </div>
        )}
        {ll && gestures}
        {sel && sel.lines.length > 0 && (
          <dl className={`divide-y divide-line ${MAP_WELL}`}>
            {sel.lines.map((ln, i) => (
              <div key={`${i}-${ln.k}`} className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
                <dt className="min-w-0 text-fg-2">{ln.k}</dt>
                <dd className="min-w-0 text-end font-semibold text-fg">
                  {ln.href ? (
                    <Link href={ln.href} onClick={clear} className="underline decoration-line underline-offset-4 hover:decoration-current">
                      <bdi>{ln.v}</bdi>
                    </Link>
                  ) : (
                    <bdi>{ln.v}</bdi>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {sel?.trace && <TracingCard id={sel.trace} />}
        {sel?.responsible && <ResponsibleCard {...sel.responsible} hideIfNone={sel.responsible.kind === "hospital"} />}
        {ll && (operation || point) && <Nearest from={ll} />}
        {coords}
      </PanelBody>
      {(sel?.remove || traceActs || sketchActs || (sel?.action && !ll)) && (
        <PanelFooter>
          {sel?.trace && <TracingGestures key={sel.trace} id={sel.trace} />}
          {sel?.sketch && <SketchGestures key={sel.sketch} id={sel.sketch} />}
          {sel?.action && !ll && (
            <button type="button" className="btn-secondaire min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={sel.action}>
              {c.place_open}
            </button>
          )}
          {sel?.remove && (
            <button type="button" className="btn-danger min-h-11 flex-1 text-[13px] lg:min-h-9" onClick={sel.remove}>
              {t.post_remove}
            </button>
          )}
        </PanelFooter>
      )}
      {weather && ll && <WeatherPopup ll={ll} place={point?.label ?? sel?.titre ?? null} onClose={() => setWeather(false)} />}
    </>
  );
}
