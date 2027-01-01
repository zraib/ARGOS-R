"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { PLACE_PIN, mapHits } from "@/components/map/ops/hits";
import { PinIcon } from "@/components/map/PinIcon";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { sevDigit } from "@/lib/map/markers";
import { MAP_SURFACE } from "@/lib/map/overlay";
import { readCoords, searchHits, type MapHit } from "@/lib/map/search";
import { useArgos, useModules } from "@/lib/store";
import type { LayerState } from "@/lib/store";
import type { MarkerKind } from "@/lib/types";

/** La couche qui montre un genre de repère : le choisir l'allume, sinon on arriverait sur une carte vide. */
const LAYER_OF: Partial<Record<MarkerKind, keyof LayerState>> = { unit: "units", post: "posts", veh: "vehicles", track: "trackers", field: "field", shelter: "shelters", morgue: "morgues", trace: "tracings", sketch: "sketches", damage: "damage" };

/**
 * Le champ de recherche de la carte : une opération, un moyen, une commune ou
 * des coordonnées. Vide, il propose les opérations en cours. Choisir un
 * résultat y amène la carte et ouvre sa fiche.
 */
export function MapSearch({ onPicked }: { onPicked?: () => void }) {
  const c = useModules().carte;
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const select = useArgos((s) => s.select);
  const setLayers = useArgos((s) => s.setLayers);
  const setMapPoint = useArgos((s) => s.setMapPoint);
  const setMapCenter = useArgos((s) => s.setMapCenter);

  // La liste n'est bâtie que pendant qu'on cherche, sur ce que le poste connaît à cet instant.
  const all = useMemo(() => (open ? mapHits(useArgos.getState()) : []), [open]);
  const hits = useMemo((): MapHit[] => {
    if (!open) return [];
    const ll = readCoords(q);
    if (ll) return [{ key: "coords", label: `${ll[1].toFixed(4)}, ${ll[0].toFixed(4)}`, sub: c.hit_coords, ll, pin: PLACE_PIN, zoom: 13, weight: 0 }];
    if (q.trim()) return searchHits(q, all);
    const ongoing = useArgos.getState().incidents.filter(isActiveIncident).sort((a, b) => sevDigit(b.sev) - sevDigit(a.sev));
    return ongoing.slice(0, 5).flatMap((i) => all.find((h) => h.marker?.kind === "inc" && h.marker.id === i.id) ?? []);
  }, [open, q, all, c]);
  useEffect(() => setAt(0), [q]);

  const pick = (h: MapHit) => {
    setOpen(false);
    setQ("");
    inputRef.current?.blur();
    if (h.marker) {
      const { kind, id } = h.marker;
      const layers = kind === "hosp" ? (["hospitals", "hospitalsCiv"] as const) : LAYER_OF[kind] ? [LAYER_OF[kind]!] : [];
      if (layers.length > 0) setLayers(layers, true);
      select(kind, id);
    } else {
      setMapPoint({ ll: h.ll, ...(h.key === "coords" ? {} : { label: h.label }) });
    }
    setMapCenter(h.ll, h.zoom ?? 11);
    onPicked?.();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (hits.length === 0) return;
      e.preventDefault();
      setAt((i) => (i + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
    } else if (e.key === "Enter" && hits[at]) {
      e.preventDefault();
      pick(hits[at]);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      if (q) setQ("");
      else {
        setOpen(false);
        inputRef.current?.blur();
      }
    }
  };

  const nothing = open && q.trim() !== "" && hits.length === 0;
  const shown = open && (hits.length > 0 || nothing);
  return (
    <div
      ref={rootRef}
      className={`pointer-events-auto relative min-w-0 flex-1 lg:w-[392px] lg:flex-none ${shown ? "z-10" : ""}`}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className={`flex h-12 items-center gap-2 rounded-2xl ps-3.5 pe-1.5 ${MAP_SURFACE} ${shown ? "rounded-b-none border-b-transparent" : "focus-within:ring-2 focus-within:ring-focus"}`}>
        <Icon path={UI_ICONS.search} size={18} strokeWidth={2} className="shrink-0 text-fg-3" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={c.search_label}
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown && hits[at] ? `${listId}-${at}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={c.search}
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          // 16 px au doigt : en deçà, iOS zoome sur le champ.
          className="carte-recherche h-full min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-ellipsis placeholder:text-fg-3 lg:text-[14px]"
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              inputRef.current?.focus();
            }}
            aria-label={c.search_clear}
            title={c.search_clear}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:w-9"
          >
            <Icon path={UI_ICONS.close} size={15} strokeWidth={2.2} />
          </button>
        )}
      </div>

      {shown && (
        <div className={`absolute inset-x-0 top-full overflow-hidden rounded-b-2xl !border-t-line ${MAP_SURFACE} shadow-overlay`}>
          {!q.trim() && hits.length > 0 && <p className="surtitre px-3.5 pb-1 pt-2.5">{c.search_ongoing}</p>}
          <p role="status" className={nothing ? "px-3.5 py-3 text-[13px] text-fg-2" : "sr-only"}>
            {nothing ? tpl(c.search_none, { q: q.trim() }) : tpl(c.search_found, { n: hits.length })}
          </p>
          <ul id={listId} role="listbox" aria-label={c.search_label} className="max-h-[min(56dvh,440px)] overflow-y-auto overscroll-contain pb-1.5">
            {hits.map((h, i) => (
              <li
                key={h.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === at}
                // `mousedown` : le choix part avant que le champ ne perde le focus et ne ferme la liste.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(h);
                }}
                onMouseMove={() => setAt(i)}
                className={`flex min-h-[52px] cursor-pointer items-center gap-3 px-3.5 py-1.5 ${i === at ? "bg-surface-3" : ""}`}
              >
                <span className="flex w-8 shrink-0 justify-center">
                  <PinIcon spec={h.pin} size={26} />
                </span>
                <span className="min-w-0 flex-1">
                  <bdi className="block truncate text-[13.5px] font-medium text-fg">{h.label}</bdi>
                  <bdi className="block truncate text-[12px] text-fg-3">{h.sub}</bdi>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
