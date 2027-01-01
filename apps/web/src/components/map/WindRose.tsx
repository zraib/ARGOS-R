"use client";

import { useEffect, useState } from "react";
import { useArgos, useDict } from "@/lib/store";
import { CHAT_MOBILE_MAX, maxOpenWindows, windowOffset } from "@/lib/chat";
import { useViewportWidth } from "@/components/shell/chat/useViewportWidth";

import { MAP_SURFACE } from "@/lib/map/overlay";
import { LOW_WIND_KMH, cardinal } from "@/lib/map/wind";

// ============================================================================
// Rose des vents flottante (lot N-5)
//
// POURQUOI ELLE EXISTE. En relief ou pendant la lecture animée, le panneau NRBC
// est le plus souvent replié — on regarde la carte, pas les réglages. Or c'est
// exactement le moment où la direction du vent explique ce qu'on voit bouger :
// sans elle, la dérive de la fumée est un mouvement sans cause lisible.
//
// C'est un AFFICHEUR, pas un contrôle : `pointer-events-none` pour qu'il ne
// vole jamais un clic à la carte qu'il recouvre.
// ============================================================================

export function WindRose() {
  const t = useDict();
  const lang = useArgos((s) => s.lang);
  const plumeData = useArgos((s) => s.plumeData);
  const plumePlaying = useArgos((s) => s.plumePlaying);
  const plume3d = useArgos((s) => s.plume3d);
  const map3d = useArgos((s) => s.map3d);
  const plumeHour = useArgos((s) => s.plumeHour);
  const chatWindows = useArgos((s) => s.chatOpen.length);
  const largeur = useViewportWidth();

  // L'aiguille tourne par le PLUS COURT chemin. Sans accumulation d'angle, un
  // passage de 350° à 10° ferait faire un tour complet à l'envers — un vent qui
  // vire d'un cran donnerait à voir une saute de 340°.
  const [needle, setNeedle] = useState(0);
  const target = plumeData?.wind ? (plumeData.wind.fromDeg + 180) % 360 : 0;
  useEffect(() => {
    setNeedle((prev) => prev + (((target - prev) % 360) + 540) % 360 - 180);
  }, [target]);

  // Visible quand la vue est en relief — que ce soit le RELIEF DE LA CARTE
  // (bouton « 2D / 3D ») ou la NAPPE 3D du panache : ce sont deux commandes
  // distinctes et « la 3D » désigne indifféremment l'une ou l'autre — ou quand
  // la lecture animée tourne. Ce sont les trois moments où le panneau NRBC est
  // replié et où la dérive observée a besoin d'être expliquée.
  //
  // La condition exige aussi `plumeData.wind` : sans prévision de vent il n'y a
  // rien à afficher, et une rose à zéro se lirait comme un vent nul.
  if (!plumeData?.wind || !(map3d || plume3d || plumePlaying)) return null;

  const { speedKmh, fromDeg, isDay, time } = plumeData.wind;
  // Des bulles de conversation ouvertes montent depuis le même coin : la rose
  // passe à côté de la dernière (sur téléphone la bulle prend la largeur, la
  // rose reste où elle est).
  const ouvertes = Math.min(chatWindows, maxOpenWindows(largeur));
  // Au bureau, le coin bas de fin porte aussi les commandes natives de la
  // carte (42 px au bord) : au repos, la rose se range à côté d'elles.
  const repos = largeur >= 1024 ? 64 : 12;
  const bordFin = largeur >= CHAT_MOBILE_MAX && ouvertes > 0 ? windowOffset(ouvertes, largeur) : repos;
  const faible = speedKmh < LOW_WIND_KMH;
  const rose = cardinal(fromDeg, lang);

  return (
    <div
      // `pointer-events-none` : la rose ne prend jamais un clic destiné à la carte.
      // `bottom-[88px]` et non `bottom-3` : le bouton flottant du Copilot occupe
      // le coin bas de fin (56 px + 24 px de marge) sur toutes les pages, et il
      // recouvrait la mention « vent faible ». La rose passe AU-DESSUS de lui
      // plutôt qu'à côté — le décalage vertical vaut dans les deux sens
      // d'écriture, un décalage latéral non.
      className={`pointer-events-none absolute bottom-[88px] z-30 flex items-center gap-3 rounded-xl px-3 py-2.5 animate-fade-in motion-reduce:animate-none ${MAP_SURFACE}`}
      style={{ insetInlineEnd: bordFin }}
      // Un seul libellé pour tout le bloc : lu d'un trait, la phrase a un sens.
      // Sans `aria-live` — la valeur change à chaque échéance et une annonce
      // continue couvrirait tout le reste.
      role="img"
      aria-label={`${t.nrbc_wind} ${speedKmh} ${t.wind_kmh}, ${t.wind_from} ${rose} ${fromDeg}°`}
    >
      {/* --- la rose ------------------------------------------------------ */}
      <div className="relative h-12 w-12 shrink-0" aria-hidden="true">
        <svg viewBox="0 0 48 48" className="h-full w-full">
          <circle cx="24" cy="24" r="21" strokeWidth="1" className="fill-surface-2 stroke-line-strong" />
          {/* Graduations : les quatre points cardinaux marqués plus long. */}
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i * 22.5 * Math.PI) / 180;
            const majeur = i % 4 === 0;
            const r1 = majeur ? 15 : 18;
            return (
              <line
                key={i}
                x1={24 + r1 * Math.sin(a)}
                y1={24 - r1 * Math.cos(a)}
                x2={24 + 20 * Math.sin(a)}
                y2={24 - 20 * Math.cos(a)}
                className="stroke-fg-3"
                strokeWidth={majeur ? 1.4 : 0.8}
              />
            );
          })}
          {/* Le nord de la rose, repère fixe qui donne son sens à l'aiguille. */}
          <text x="24" y="11" textAnchor="middle" fontSize="7" fontWeight="700" className="fill-fg-2">
            N
          </text>
          {/* L'aiguille pointe VERS où va le vent — c'est le sens de la dérive
              observée à l'écran, pas la convention météo d'où il vient. */}
          <g
            style={{
              transform: `rotate(${needle}deg)`,
              transformOrigin: "24px 24px",
              // 400 ms, décélération : la rotation doit se lire comme une
              // conséquence du changement d'échéance, pas comme un saut.
              transition: "transform 400ms cubic-bezier(0.2, 0.7, 0.3, 1)",
            }}
            className="motion-reduce:!transition-none"
          >
            <path
              d="M24 8 L29 26 L24 22.5 L19 26 Z"
              className={faible ? "fill-fg-3" : "fill-accent-fill"}
            />
            <path d="M24 22.5 L24 38" strokeWidth="1.6" className="stroke-fg-3" />
          </g>
        </svg>
      </div>

      {/* --- la lecture chiffrée ------------------------------------------ */}
      <div className="min-w-0">
        <div className="flex items-baseline gap-1">
          {/* `tabular-nums` : le chiffre change à chaque échéance et la largeur
              doit rester constante, sinon tout le bloc tressaute. */}
          <span className="font-mono text-[22px] font-semibold leading-none tabular-nums text-fg">{speedKmh}</span>
          <span className="text-[11px] font-medium text-fg-3">{t.wind_kmh}</span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[11px] leading-none">
          <span className="font-bold text-accent">{rose}</span>
          <span className="font-mono tabular-nums text-fg-2">{fromDeg}°</span>
          <span className="text-fg-3">·</span>
          <span className="text-fg-2">{isDay ? t.nrbc_day : t.nrbc_night}</span>
        </div>
        {/* Le vent d'une prévision porte son heure ; celui d'une hypothèse n'en a pas (ADR 0105). */}
        {time && (
          <div className="mt-1 flex items-center gap-1.5 text-[11px] leading-none text-fg-3">
            <span className="font-mono tabular-nums">{time.slice(11, 16)} UTC</span>
            <span>·</span>
            <span>{t.nrbc_hour} +{plumeHour}h</span>
          </div>
        )}
      </div>

      {/* Régime de vent faible : la doctrine change (nappe élargie, pas de
          direction dominante). Un texte, pas seulement une teinte d'aiguille —
          la couleur seule ne porte jamais une information. */}
      {faible && (
        <span className="shrink-0 self-start rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-fg-2">
          {t.wind_low}
        </span>
      )}
    </div>
  );
}
