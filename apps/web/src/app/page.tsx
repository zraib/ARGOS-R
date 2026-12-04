"use client";

// Accueil de la plateforme : le globe.
//
// On arrive sur la carte, vue de l'espace, avec la fenêtre des quatre
// sections posée dessus. La refermer fait descendre la caméra sur le Maroc :
// la carte opérationnelle est alors là, en plein écran, avec ses couches. Un
// rôle qui n'a pas accès à la carte voit le même globe, sans donnée dessus.

import { useModules } from "@/lib/store";
import { MapWorkspace } from "@/components/map/MapWorkspace";
import { GlobeBackdrop } from "@/components/map/GlobeBackdrop";
import { SectionLauncher } from "@/components/home/SectionLauncher";
import { itemVisible, navItem } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";

export default function Home() {
  const sh = useModules().shell;
  const ctx = useNavContext();
  const carte = navItem("map");
  const voitLaCarte = carte !== null && itemVisible(carte, ctx);

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 flex-col">
      <h1 className="sr-only">{sh.launcher_globe}</h1>
      {voitLaCarte ? <MapWorkspace home /> : <GlobeBackdrop />}
      <SectionLauncher />
    </div>
  );
}
