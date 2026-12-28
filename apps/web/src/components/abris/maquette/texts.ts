"use client";

// Les mots de la maquette : le nom d'un îlot, d'une salle, d'un service, et la
// phrase qui dit tout ce que l'image montre à qui ne la voit pas.

import { useMemo } from "react";
import { useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { FLUX_ICONS, UI_ICONS } from "@/lib/icons";
import { siteLabels, type Place, type ServiceKind, type SitePlan } from "@/lib/maquette";
import type { SceneView } from "./scene";
import type { StageLabel } from "./ShelterStage";

export const SERVICE_ICON: Record<ServiceKind, string> = {
  reception: UI_ICONS.flag,
  water: FLUX_ICONS.droplet,
  toilets: UI_ICONS.users,
  kitchen: UI_ICONS.package,
  store: UI_ICONS.layers,
  medical: UI_ICONS.medical,
  children: UI_ICONS.heart,
  lighting: UI_ICONS.sun,
  parking: UI_ICONS.truck,
};
const CELL_ICON = UI_ICONS.beds;

export interface MaquetteTexts {
  service: (kind: ServiceKind) => string;
  /** « Îlot A », « Aile B », « Salle H1 ». */
  group: (plan: SitePlan, code: string) => string;
  /** « Tente A-07 », « Salle 1.04 », « Box 12 ». */
  cell: (p: Pick<Place, "kind" | "code">) => string;
  floor: (level: number) => string;
  summary: (plan: SitePlan) => string;
  /** Les étiquettes de l'image, selon ce qu'on y lit. */
  labels: (plan: SitePlan, view: Pick<SceneView, "reading" | "cut">) => StageLabel[];
}

export function useMaquetteTexts(): MaquetteTexts {
  const q = useModules().maquette;
  const { n } = useFormat();
  return useMemo(() => {
    const service = (kind: ServiceKind) => q[`s_${kind}`];
    const group = (plan: SitePlan, code: string) =>
      tpl(plan.form === "camp" ? q.g_camp : plan.form === "school" ? q.g_school : plan.form === "residence" ? q.g_residence : q.g_hall, { code });
    return {
      service,
      group,
      cell: (p) => tpl(q[`k_${p.kind}`], { code: p.code }),
      floor: (level) => (level === 0 ? q.floor_ground : tpl(q.floor_n, { n: n(level) })),
      summary: (plan) =>
        tpl(plan.form === "camp" ? q.sum_camp : plan.halls.length > 0 ? (plan.halls.length > 1 ? q.sum_hall : q.sum_hall_one) : plan.levels > 1 ? q.sum_hard : q.sum_hard_one, {
          tents: n(plan.tents?.count ?? 0),
          cells: n(plan.places.length),
          halls: n(plan.halls.length),
          levels: n(plan.levels),
          o: n(plan.occupants),
          c: n(plan.capacity),
          toilets: n(plan.sizing.toilets.full),
          taps: n(plan.sizing.taps.full),
        }),
      labels: (plan, view) => {
        const occupancy = view.reading === "occupancy";
        const services = view.reading === "services";
        return siteLabels(plan, { groups: !services && plan.form !== "unknown", services: !occupancy, toilets: services, cut: view.cut }).map((l) => {
          const at = { id: l.id, x: l.x, y: l.y, z: l.z, weight: l.weight, missing: l.missing };
          if (l.group !== undefined) return { ...at, text: group(plan, l.group), icon: occupancy ? undefined : CELL_ICON, figure: occupancy ? `${n(l.used)}/${n(l.beds)}` : undefined };
          const kind = l.service as ServiceKind;
          const counted = services && (kind === "toilets" || kind === "water" || kind === "parking");
          return { ...at, text: service(kind), icon: SERVICE_ICON[kind], figure: counted ? n(l.count) : undefined };
        });
      },
    };
  }, [q, n]);
}
