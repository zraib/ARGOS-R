"use client";

import { Icon } from "@/components/ui/Icon";
import { useGestures } from "@/components/command/useGestures";
import { pressingGesture } from "@/lib/command";
import { UI_ICONS, NAV_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

/** Les gestes de dispositif et de clôture que ce compte peut faire sur l'incident ; celui qu'on attend de lui vient en tête et ressort. */
export function CommandButtons({ incident }: { incident: Incident }) {
  const d = useModules().dispositif;
  const open = useArgos((s) => s.openCommand);
  const possible = useGestures(incident);
  const pressing = pressingGesture(incident, possible);
  const gestures = pressing ? [pressing, ...possible.filter((g) => g !== pressing)] : possible;
  const label = (g: (typeof gestures)[number]) => {
    if (g === "activate" || g === "tactical") return d.acts[g];
    return g === "closure" && incident.closure?.proposed ? d.acts.closure.validate : d.acts[g].button;
  };
  const icon = (g: (typeof gestures)[number]) =>
    g === "activate" ? UI_ICONS.shield : g === "tactical" ? NAV_ICONS.map : g === "end" ? UI_ICONS.flag : g === "closure" ? UI_ICONS.check : g === "reopening" ? UI_ICONS.alert : UI_ICONS.send;
  return (
    <>
      {gestures.map((g) => (
        <button
          key={g}
          type="button"
          className={`${g === pressing ? "btn-primaire" : "btn-secondaire"} cible-tactile whitespace-nowrap text-sm max-sm:col-span-2`}
          onClick={() => open({ kind: g, incidentId: incident.id })}
        >
          <Icon path={icon(g)} size={15} />
          {label(g)}
        </button>
      ))}
    </>
  );
}
