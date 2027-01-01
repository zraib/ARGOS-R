"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HazardComposer } from "@/components/incidents/hazard/HazardComposer";
import { HazardFacts } from "@/components/incidents/hazard/HazardFacts";
import { useIncidentSubstance } from "@/components/incidents/hazard/useIncidentSubstance";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { hazardLabel, nrbcFamilyLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";
import { newDraft } from "@/lib/tracings";
import type { Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";
import { useOpens } from "@/lib/useNavContext";

/**
 * Sur la fiche d'un incident NRBC : ce qu'est le danger, à quelle distance on
 * se tient, et les gestes qui en découlent (le dire, tracer l'isolement, lire
 * le panache).
 */
export function HazardPanel({ incident }: { incident: Incident }) {
  const t = useDict();
  const h = useModules().operations.hazard;
  const f = useFormat();
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const lang = useArgos((s) => s.lang);
  const board = useArgos((s) => s.tracingsBoard);
  const loadTracings = useArgos((s) => s.loadTracings);
  const setDraft = useArgos((s) => s.setTracingDraft);
  const openTool = useArgos((s) => s.openTracingTool);
  const showPlume = useArgos((s) => s.showPlume);
  const select = useArgos((s) => s.select);
  const open = incident.st !== "closed" && !incident.archived;
  const mayIdentify = useCan("nrbc:update") && open;
  const reads = useCan("nrbc:view");
  const [saying, setSaying] = useState(false);
  const nrbc = incident.nrbc;
  const reading = useIncidentSubstance(incident);
  useEffect(() => {
    void loadTracings();
  }, [loadTracings]);
  const isolationM = reading.state === "read" ? reading.distances?.isolationM : undefined;
  // Déjà bouclé à cette distance : le tracé est sous ce panneau, le bouton n'a plus rien à offrir.
  const drawn = board?.tracings.some((x) => x.incidentId === incident.id && x.kind === "perimeter" && x.state !== "lifted" && (x.radiusM ?? 0) >= (isolationM ?? 0));
  const draws = open && mapOpen && !!isolationM && !!board?.drawsFor.includes(incident.id) && !drawn;

  /** Le cercle d'isolement, déjà posé sur l'incident : il reste à le vérifier et à l'enregistrer. */
  const trace = () => {
    if (reading.state !== "read" || !isolationM) return;
    setDraft({ ...newDraft("perimeter", incident.id), pts: [[incident.ll[0], incident.ll[1]]], radiusM: isolationM, name: tpl(h.tracing_name, { name: reading.substance.labels[lang] }) });
    openTool(incident.id);
    router.push(HREF.map);
  };

  const button = "cible-tactile whitespace-nowrap text-sm";
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          {nrbc && <HazardIcon kind={FAMILY_PICTOGRAM[nrbc.family]} size={20} label={hazardLabel(FAMILY_PICTOGRAM[nrbc.family], t)} />}
          {nrbc ? tpl(h.title_family, { name: nrbcFamilyLabel(nrbc.family, t) }) : h.title}
        </span>
      }
      actions={
        <>
          {draws && (
            <button type="button" className={`btn-primaire ${button}`} onClick={trace}>
              <Icon path={UI_ICONS.outline} size={14} />
              {tpl(h.draw, { n: f.n(isolationM!) })}
            </button>
          )}
          {nrbc?.family === "C" && reads && mapOpen && (
            <button
              type="button"
              className={`btn-secondaire ${button}`}
              onClick={() => {
                showPlume(incident.id);
                select("inc", incident.id);
                router.push(HREF.map);
              }}
            >
              <Icon path={UI_ICONS.nrbc} size={14} />
              {t.nrbc_see_plume}
            </button>
          )}
          {mayIdentify && (
            <button type="button" className={`${nrbc ? "btn-discret" : "btn-primaire"} ${button}`} onClick={() => setSaying(true)}>
              <Icon path={nrbc ? UI_ICONS.edit : UI_ICONS.nrbc} size={14} />
              {nrbc ? h.correct : h.identify}
            </button>
          )}
        </>
      }
    >
      {nrbc ? nrbc.family === "C" ? <HazardFacts incidentId={incident.id} nrbc={nrbc} reading={reading} className="sm:grid-cols-3 xl:grid-cols-5" /> : <p className="text-sm text-fg-2">{h.other_family}</p> : <p className="text-sm text-fg-2">{h.unknown}</p>}
      {saying && <HazardComposer incident={incident} onClose={() => setSaying(false)} />}
    </Panel>
  );
}
