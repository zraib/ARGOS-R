"use client";

// ============================================================================
// IRIS — le point sur la carte, dans les fenêtres de création (ADR 0034)
//
// La même carte que la déclaration d'un incident, ouverte par-dessus la
// fenêtre de création : on y clique pour poser le point, la province et la
// commune les plus proches se lisent dessous, et « Retenir ce point » le
// rend à la fenêtre — qui remplit alors la région, la province et la
// commune d'après lui (rien n'est verrouillé : on peut encore les changer).
//
// Sans point posé, la fiche part de la position de son lieu (la commune, le
// chef-lieu de la province, l'établissement de rattachement…) : la ligne le
// dit, pour qu'on sache ce qui sera enregistré.
// ============================================================================

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS, NAV_ICONS } from "@/lib/icons";
import { distKmExact, resolvePoint, type ResolvedPlace } from "@/lib/geo";
import type { MapContext } from "@/components/incidents/LocationPreviewMap";

// La carte (MapLibre) a besoin de `window` : chargée côté client seulement, comme au wizard.
const LocationPreviewMap = dynamic(() => import("@/components/incidents/LocationPreviewMap").then((x) => x.LocationPreviewMap), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-xl border border-line bg-surface-2" />,
});

/** Un point [longitude, latitude] écrit « 31,2234 · −8,1022 » (latitude d'abord, comme on le dit). */
export function coordsLabel(ll: readonly [number, number]): string {
  return `${ll[1].toFixed(4)}, ${ll[0].toFixed(4)}`;
}

/**
 * La ligne « Position sur la carte » d'une fenêtre de création, et sa carte.
 *
 * `value` : le point posé (ou `null`) ; `fallback` : la position qu'aura la
 * fiche sans point posé. `onPick` rend le point retenu ET ce qu'il dit de
 * lui-même (région, province, commune), pour remplir la cascade.
 */
export function PointPicker({
  value,
  fallback,
  onPick,
  onClear,
  title,
  context,
  note,
}: {
  value: [number, number] | null;
  fallback: [number, number] | null;
  onPick: (ll: [number, number], place: ResolvedPlace) => void;
  onClear: () => void;
  /** Le nom de la fiche, pour le titre de la carte (« Poser le point · HMC Ighil »). */
  title?: string;
  /** Un repère autour duquel poser le point (l'incident qu'une morgue mobile appuie, ADR 0035). */
  context?: MapContext | null;
  /** Ce que la ligne dit du point, à la place du texte ordinaire (« Proposé à 2,5 km de l'incident »). */
  note?: string;
}) {
  const k = useModules().console.compose;
  const [open, setOpen] = useState(false);
  const shown = value ?? fallback;
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${value ? "border-sec/50 bg-sec/[0.05]" : "border-line bg-surface-2/40"}`}>
      <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${value ? "bg-sec/15 text-sec" : "bg-surface-3 text-fg-2"}`}>
        <Icon path={NAV_ICONS.map} size={17} />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-xs font-medium text-fg-2">{k.point_label}</p>
        <p className={`font-mono text-[13px] tabular-nums ${shown ? "text-fg" : "text-fg-3"}`}>
          <bdi dir="ltr">{shown ? coordsLabel(shown) : "—"}</bdi>
        </p>
        <p className="text-[11px] leading-snug text-fg-3">{note ?? (value ? k.point_pinned : fallback ? k.point_derived : k.point_none)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        {value && (
          <button type="button" className="btn-discret cible-tactile text-xs max-sm:flex-1" onClick={onClear}>
            {k.point_clear}
          </button>
        )}
        <button type="button" className="btn-secondaire cible-tactile text-xs max-sm:flex-1" onClick={() => setOpen(true)}>
          <Icon path={UI_ICONS.target} size={14} />
          {value ? k.point_move : k.point_open}
        </button>
      </div>
      {open && (
        <PointPickerDialog
          initial={shown}
          context={context}
          title={title ? `${k.point_title} · ${title}` : k.point_title}
          onClose={() => setOpen(false)}
          onKeep={(ll, place) => {
            onPick(ll, place);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** La carte en grand, par-dessus la fenêtre de création. */
function PointPickerDialog({
  initial,
  context,
  title,
  onClose,
  onKeep,
}: {
  initial: [number, number] | null;
  context?: MapContext | null;
  title: string;
  onClose: () => void;
  onKeep: (ll: [number, number], place: ResolvedPlace) => void;
}) {
  const k = useModules().console.compose;
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const [geoErr, setGeoErr] = useState(false);
  const point = draft ?? initial;
  const place = useMemo(() => (draft ? resolvePoint(draft, { provinces, cities }) : null), [draft, provinces, cities]);

  const locate = () => {
    setGeoErr(false);
    if (!navigator.geolocation) {
      setGeoErr(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setDraft([pos.coords.longitude, pos.coords.latitude]),
      () => setGeoErr(true),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const { n } = useFormat();
  // Avec un repère : la distance du point au repère, au dixième de kilomètre.
  const ecart = context && point ? tpl(k.point_from_context, { km: n(Math.round(distKmExact(context.ll, point) * 10) / 10), label: context.label }) : null;
  const lieu = place
    ? place.city && place.province
      ? tpl(k.point_near, { city: place.city, province: place.province })
      : place.province
        ? tpl(k.point_province, { province: place.province })
        : k.point_outside
    : null;

  return (
    <Modal open title={title} onClose={onClose} size="2xl">
      <div className="flex flex-col gap-3">
        <p className="text-xs leading-snug text-fg-2">{k.point_hint}</p>
        <div className="h-[min(62dvh,560px)] min-h-[320px]">
          <LocationPreviewMap value={point} onPick={setDraft} context={context} labels={{ hint: k.point_map_hint, full: k.point_full, exit: k.point_exit }} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-56" aria-live="polite">
            <p className="font-mono text-sm tabular-nums text-fg">
              <bdi dir="ltr">{point ? coordsLabel(point) : "—"}</bdi>
            </p>
            {lieu && <p className="text-xs text-fg-2">{lieu}</p>}
            {ecart && <p className="text-xs font-medium text-sec">{ecart}</p>}
            {geoErr && (
              <p role="alert" className="text-xs font-semibold text-red-700 dark:text-danger-400">
                {k.point_locate_err}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <button type="button" className="btn-discret cible-tactile text-sm max-sm:flex-1" onClick={locate}>
              <Icon path={UI_ICONS.target} size={14} />
              {k.point_locate}
            </button>
            <button type="button" className="btn-secondaire cible-tactile text-sm max-sm:flex-1" onClick={onClose}>
              {k.point_cancel}
            </button>
            <button
              type="button"
              className="btn-primaire cible-tactile text-sm max-sm:w-full"
              disabled={!draft || !place}
              onClick={() => draft && place && onKeep(draft, place)}
            >
              <Icon path={UI_ICONS.check} size={14} />
              {k.point_keep}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

