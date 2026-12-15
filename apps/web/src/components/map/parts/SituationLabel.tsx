"use client";

// ============================================================================
// components/map/parts/SituationLabel.tsx — l'étiquette de situation de l'accueil
//
// Vue de l'espace, la fenêtre des sections ouverte, le pays tient en quelques
// dizaines de pixels : son contour dit le niveau d'alerte par la couleur et
// l'épaisseur (`layers/situation.ts`), cette étiquette l'écrit. Le pays, le
// niveau d'alerte national, les incidents actifs et critiques, le dernier
// événement du fil quand le rôle le lit. Posée au-dessus de la pointe nord du
// pays, elle suit le globe quand on le fait tourner et disparaît quand le
// Maroc passe sur l'autre face.
//
// C'est un vrai bouton : le presser referme la fenêtre des sections, et la
// caméra descend sur le pays. Son nom accessible est son contenu entier, suivi
// de l'action. Elle ne vit qu'avant la première descente de la session.
// ============================================================================

import { useLayoutEffect, useMemo, useRef } from "react";
import maplibregl from "maplibre-gl";
import { useArgos, useDict, useModules } from "@/lib/store";
import { mayRead } from "@/lib/permissions";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SITUATION_ANCHOR, situationCounts, type AlertLevel } from "@/lib/map/situation";
import { EventTime } from "@/components/ui/EventTime";

/** Pastille du niveau : les teintes de celle de la barre du haut, sans pulsation. */
const PASTILLE: Record<AlertLevel, string> = {
  1: "bg-emerald-500",
  2: "bg-amber-500",
  3: "bg-orange-500",
  4: "bg-danger-500",
};

/** Écart entre la pointe du pays et le bas de l'étiquette, en pixels. */
const ECART = 14;
/** Distance minimale au bord de la carte, en pixels. */
const BORD = 8;

export function SituationLabel({ map }: { map: maplibregl.Map }) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const t = useDict();
  const { carte: c, shell: sh } = useModules();
  const f = useFormat();
  const alertLevel = useArgos((s) => s.alertLevel);
  const incidents = useArgos((s) => s.incidents);
  const dernier = useArgos((s) => s.feed[0]);
  const permissions = useArgos((s) => s.permissions);
  const closeLauncher = useArgos((s) => s.closeLauncher);
  const { active, critical } = useMemo(() => situationCounts(incidents), [incidents]);
  const niveau = { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 }[alertLevel];
  const voitLesIncidents = mayRead(permissions, "incidents:view");
  // Le fil n'est montré qu'à un rôle dont on SAIT qu'il le lit : tant que les
  // permissions ne sont pas arrivées, rien.
  const evenement = permissions !== null && mayRead(permissions, "dashboard:view") ? dernier : undefined;

  // L'étiquette suit la pointe nord du pays à chaque image de la caméra. Posée
  // avant la première peinture : elle n'apparaît jamais dans le coin.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ancre = new maplibregl.LngLat(SITUATION_ANCHOR[0], SITUATION_ANCHOR[1]);
    const placer = () => {
      // Le Maroc sur l'autre face : l'étiquette n'est plus ni visible ni
      // atteignable (souris, Tab, lecteur d'écran).
      if (map.transform.isLocationOccluded(ancre)) {
        el.style.visibility = "hidden";
        return;
      }
      const p = map.project(ancre);
      const hote = map.getContainer();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const x = Math.min(Math.max(p.x - w / 2, BORD), Math.max(BORD, hote.clientWidth - w - BORD));
      const y = Math.max(p.y - ECART - h, BORD);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      el.style.visibility = "";
    };
    placer();
    map.on("move", placer);
    map.on("resize", placer);
    // Le contenu change de taille (langue, compteurs) : on recentre.
    const ro = new ResizeObserver(placer);
    ro.observe(el);
    return () => {
      map.off("move", placer);
      map.off("resize", placer);
      ro.disconnect();
    };
  }, [map]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={closeLauncher}
      style={{ visibility: "hidden" }}
      className="absolute left-0 top-0 z-10 flex w-max max-w-[min(18rem,calc(100%-1rem))] flex-col items-start gap-1 rounded-xl border border-line bg-surface/95 px-3 py-2.5 text-start shadow-overlay backdrop-blur transition-colors hover:bg-surface"
    >
      <span className="text-[15px] font-semibold leading-tight text-fg">{c.situation_country}</span>
      <span className="flex items-center gap-1.5 text-[11.5px] font-bold leading-tight text-fg-2">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${PASTILLE[alertLevel]}`} />
        {niveau}
      </span>
      {voitLesIncidents && (
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[12.5px] leading-snug text-fg-2">
          <span>
            <span className="font-semibold tabular-nums text-fg">{f.n(active)}</span> {sh.m_active_incidents}
          </span>
          <span>
            <span className="font-semibold tabular-nums text-fg">{f.n(critical)}</span> {sh.m_critical}
          </span>
        </span>
      )}
      {evenement && (
        <span className="flex w-full min-w-0 items-baseline gap-1.5 border-t border-line pt-1.5 text-[12px] leading-snug">
          <span className="sr-only">{sh.hub_last_event}</span>
          <EventTime at={evenement.at} time={evenement.time} className="shrink-0 font-mono text-fg-3" />
          {/* Texte du journal : sa langue n'est pas forcément celle de l'écran. */}
          <span dir="auto" className="line-clamp-2 min-w-0 text-fg-2">
            {evenement.txt}
          </span>
        </span>
      )}
      <span className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-accent">
        {c.situation_open}
        <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.4} className="shrink-0 rtl:rotate-180" aria-hidden />
      </span>
    </button>
  );
}
