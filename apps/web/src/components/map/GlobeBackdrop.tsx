"use client";

// Le globe d'accueil des rôles sans accès à la carte (`parts/GlobeView.tsx`).
// MapLibre touche au DOM et au WebGL dès son import : il n'est chargé que
// dans le navigateur. En attendant, le vide de l'espace — la couleur sur
// laquelle le globe va se poser, pour qu'il n'y ait pas d'éclair entre les deux.

import dynamic from "next/dynamic";
import { GLOBE_SPACE } from "@/lib/map/globe";

function Vide() {
  return <div className="absolute inset-0" style={{ background: GLOBE_SPACE }} />;
}

export const GlobeBackdrop = dynamic(() => import("@/components/map/parts/GlobeView").then((m) => m.GlobeView), {
  ssr: false,
  loading: () => <Vide />,
});
