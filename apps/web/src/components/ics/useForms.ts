"use client";

import { useEffect, useMemo } from "react";
import type { IcsForm } from "@/lib/ics";
import { useArgos } from "@/lib/store";

const NONE: IcsForm[] = [];

/** Les formulaires, relus à l'ouverture et quand les droits changent ; les autres postes les font relire par le flux temps réel. */
export function useForms(incidentId?: string) {
  const board = useArgos((s) => s.icsBoard);
  const status = useArgos((s) => s.icsStatus);
  const load = useArgos((s) => s.loadIcs);
  const permissions = useArgos((s) => s.permissions);
  useEffect(() => {
    void load();
  }, [load, permissions]);
  const all = board?.forms ?? NONE;
  const forms = useMemo(() => (incidentId ? all.filter((f) => f.incidentId === incidentId) : all), [all, incidentId]);
  return { board, status, load, forms };
}
