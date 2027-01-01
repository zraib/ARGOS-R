"use client";

import { useMemo } from "react";
import type { Side } from "@/lib/sides";
import type { SketchAudience, SketchView } from "@/lib/sketches";
import { useModules } from "@/lib/store";

/** Ce qu'on dit d'un croquis, partout pareil : son nom, et qui le voit. */
export function useSketchWords() {
  const c = useModules().croquis;
  return useMemo(
    () => ({
      /** Sans nom, un croquis se dit par sa sorte. */
      name: (s: Pick<SketchView, "label" | "kind">) => s.label || c.tools[s.kind],
      audience: (a: SketchAudience, side: Side) => c.audience[a === "side" ? side : a],
    }),
    [c],
  );
}
