"use client";

import dynamic from "next/dynamic";
import { useModules } from "@/lib/store";

/** Attente du moteur de carte : dite en clair, annoncée aux lecteurs d'écran. */
function MapLoading() {
  const c = useModules().carte;
  return (
    <div role="status" className="flex h-full w-full items-center justify-center text-[13px] text-fg-3">
      {c.loading}
    </div>
  );
}

export const MapCanvas = dynamic(() => import("@/components/map/MapCanvas").then((m) => m.MapCanvas), {
  ssr: false,
  loading: () => <MapLoading />,
});
