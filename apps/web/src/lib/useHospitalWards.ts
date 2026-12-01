"use client";

import { useEffect, useMemo } from "react";
import { useArgos } from "@/lib/store";
import type { WardsByHospital } from "@/lib/wards";

/**
 * Services déclarés de chaque établissement du magasin, relus quand la liste
 * des établissements ou leurs lits changent (une modification d'un service
 * change l'occupation de son établissement).
 */
export function useHospitalWards(): WardsByHospital {
  const hospitals = useArgos((s) => s.hospitals);
  const wards = useArgos((s) => s.wardsByHosp);
  const loadWards = useArgos((s) => s.loadWards);
  const signature = useMemo(() => hospitals.map((h) => `${h.id}:${h.lits}:${h.occ}:${h.rea}:${h.reaOcc}`).join("|"), [hospitals]);
  useEffect(() => {
    if (signature) void loadWards();
  }, [signature, loadWards]);
  return wards;
}
