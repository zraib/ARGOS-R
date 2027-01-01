"use client";

import { ChromeButton } from "@/components/map/parts/chrome";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { MAP_ICON_BTN, MAP_SURFACE } from "@/lib/map/overlay";
import { mapControls } from "@/lib/map/vue";
import { useArgos, useDict, useModules } from "@/lib/store";

/** En haut, au bord de fin : ce que la carte montre, sous quel angle, sur quelle surface. */
export function ViewButtons({ layersOpen, onLayers, full, onFull }: { layersOpen: boolean; onLayers: () => void; full: boolean; onFull: () => void }) {
  const t = useDict();
  const c = useModules().carte;
  const map3d = useArgos((s) => s.map3d);
  const setMap3d = useArgos((s) => s.setMap3d);
  return (
    <div role="group" aria-label={c.controls} className="flex shrink-0 gap-2 lg:flex-col">
      <ChromeButton label={c.layers_see} icon={UI_ICONS.layers} expanded={layersOpen} onClick={onLayers} className="!h-12 !w-12 !rounded-2xl lg:!h-10 lg:!w-10 lg:!rounded-xl" />
      <button
        type="button"
        aria-pressed={map3d}
        title={map3d ? c.view_2d_hint : c.view_3d_hint}
        aria-label={c.view_3d_hint}
        onClick={() => setMap3d(!map3d)}
        className={`pointer-events-auto box-content rounded-xl text-[13px] font-bold max-lg:hidden ${MAP_SURFACE} ${MAP_ICON_BTN} ${map3d ? "!border-accent bg-accent-fill/20 text-accent" : ""}`}
      >
        {c.view_3d}
      </button>
      <ChromeButton label={full ? t.wz_exit_full : t.wz_fullscreen} icon={full ? UI_ICONS.shrink : UI_ICONS.expand} active={full} onClick={onFull} className="max-lg:hidden" />
    </div>
  );
}

/** En bas, au bord de fin, au-dessus des boutons flottants : le nord s'il a tourné, le pays, le zoom. */
export function ZoomButtons() {
  const c = useModules().carte;
  return (
    <div role="group" aria-label={c.controls} className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={() => mapControls()?.north()}
        aria-label={c.compass}
        title={c.compass}
        className={`carte-boussole pointer-events-auto box-content rounded-full ${MAP_SURFACE} ${MAP_ICON_BTN}`}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l4 9.5H8z" fill="#DC2626" />
          <path d="M12 21.5l4-9.5H8z" className="fill-fg-3" />
        </svg>
      </button>
      <ChromeButton label={c.recenter} icon={UI_ICONS.target} onClick={() => mapControls()?.recenter()} />
      <div className={`pointer-events-auto flex flex-col overflow-hidden rounded-xl max-lg:hidden ${MAP_SURFACE}`}>
        <button type="button" onClick={() => mapControls()?.zoomIn()} aria-label={c.zoom_in} title={c.zoom_in} className={MAP_ICON_BTN}>
          <Icon path={UI_ICONS.plus} size={18} strokeWidth={2.2} />
        </button>
        <button type="button" onClick={() => mapControls()?.zoomOut()} aria-label={c.zoom_out} title={c.zoom_out} className={`${MAP_ICON_BTN} border-t border-line`}>
          <Icon path="M5 12h14" size={18} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}
