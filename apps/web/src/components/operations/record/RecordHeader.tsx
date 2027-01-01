"use client";

// ============================================================================
// IRIS — l'en-tête de la fiche d'une opération (ADR 0090)
//
// Ce qu'elle est, où elle en est, ce qu'elle attend et de qui : les trois se
// lisent sans ouvrir un onglet. Le geste attendu est au bout de la phrase qui
// le demande ; les autres restent en haut, discrets.
// ============================================================================

import { useRouter } from "next/navigation";
import { CommandButtons } from "@/components/command/CommandButtons";
import { ageLabel } from "@/components/incidents/incidentView";
import { useNow } from "@/components/incidents/useNow";
import { NextAction, NextLine } from "@/components/operations/NextAction";
import { StageLine } from "@/components/operations/StageBar";
import type { OperationState } from "@/components/operations/useOperation";
import { Badge } from "@/components/ui/Badge";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { formatIncidentTime, getIncidentDate } from "@/lib/derive";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { hazardLabel, sevBadge, stBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { briefingHref, HREF } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { useOpens } from "@/lib/useNavContext";
import { useCan } from "@/lib/usePermissions";

/** `incident` : la fiche lue avec l'agrégat ; `state` : ce que le poste en sait, absent si l'opération n'est pas dans son magasin. */
export function RecordHeader({ incident: i, state }: { incident: Incident; state: OperationState | null }) {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const follow = m.pilotage.follow;
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const select = useArgos((s) => s.select);
  const openWizardEdit = useArgos((s) => s.openWizardEdit);
  const setFollowed = useArgos((s) => s.follow);
  const followed = useArgos((s) => s.followedId === i.id);
  const canEdit = useCan("incidents:update");
  const now = useNow(60_000);
  const stored = state?.incident;
  const critical = i.sev === "high";
  const sev = sevBadge(i.sev, t);
  const st = stBadge(i.st, t);
  const at = getIncidentDate(i);
  const age = i.st === "closed" ? null : ageLabel(at, now, op.age);
  const waits = !!state?.next && state.next.key !== "conduct";

  return (
    <header className="carte relative overflow-hidden">
      {critical && <span aria-hidden className="absolute inset-y-0 start-0 w-1 bg-danger-500" />}
      <div className="flex flex-col gap-4 p-4 sm:p-5 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${critical ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}>
            <Icon path={typeIcon(i.type, incidentTypes)} size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-2">
              <span className="font-mono text-fg-3">{i.id}</span>
              <span aria-hidden className="text-fg-3">·</span>
              <span className="font-medium">{typeLabel(i.type, incidentTypes, lang)}</span>
              {/* La nature du danger décide des distances d'isolement et de la tenue : elle appartient à l'en-tête. */}
              {i.nrbc && <HazardIcon kind={FAMILY_PICTOGRAM[i.nrbc.family]} size={24} label={hazardLabel(FAMILY_PICTOGRAM[i.nrbc.family], t)} />}
            </div>
            <h2 dir="auto" className="mt-1 break-words text-xl font-semibold leading-tight tracking-tight text-fg [text-align:match-parent] sm:text-2xl">{i.titre}</h2>
            <p className="mt-1 break-words text-sm text-fg-2">
              {i.region}
              {i.adresse && <span className="text-fg-3"> · {i.adresse}</span>}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Badge type={sev.type} label={sev.label} />
              <Badge type={st.type} label={st.label} />
              {i.nature === "mission" && <Pill tone="blue" label={m.dispositif.panel.mission} />}
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-2">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Icon path={UI_ICONS.clock} size={13} className="text-fg-3" />
                  <time dateTime={at?.toISOString()}>{tpl(op.age.declared, { date: formatIncidentTime(i) })}</time>
                </span>
                {age && <span className="whitespace-nowrap font-semibold tabular-nums text-fg">{tpl(op.age.since, { age })}</span>}
              </span>
            </div>
          </div>
        </div>

        {/* Téléphone : deux gestes par ligne. */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center xl:max-w-[30rem] xl:justify-end">
          {mapOpen && (
            <button
              type="button"
              className="btn-secondaire cible-tactile whitespace-nowrap text-sm"
              onClick={() => {
                select("inc", i.id);
                router.push(HREF.map);
              }}
            >
              <Icon path={NAV_ICONS.map} size={15} />
              {op.incident.open_map}
            </button>
          )}
          {stored && (
            <ScreenLink href={briefingHref(i.id)} className="btn-secondaire cible-tactile whitespace-nowrap text-sm">
              <Icon path={UI_ICONS.easel} size={15} />
              {m.briefing.title}
            </ScreenLink>
          )}
          {stored && (
            <button type="button" aria-pressed={followed} title={follow.hint} className={`${followed ? "border-sec/40 bg-sec/10 text-fg" : ""} btn-secondaire cible-tactile whitespace-nowrap text-sm`} onClick={() => setFollowed(followed ? null : i.id)}>
              <Icon path={followed ? UI_ICONS.check : UI_ICONS.target} size={15} className={followed ? "text-sec" : ""} />
              {followed ? follow.followed : follow.follow}
            </button>
          )}
          {stored && <CommandButtons incident={stored} quiet without={state?.next?.gesture} />}
          {stored && canEdit && (
            <button type="button" className="btn-discret cible-tactile whitespace-nowrap text-sm" onClick={() => openWizardEdit(stored)}>
              <Icon path={UI_ICONS.edit} size={15} />
              {t.act_edit}
            </button>
          )}
        </div>
      </div>

      {state && (
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2.5 sm:px-5 ${waits && state.next?.pressing ? "bg-amber-500/10" : "bg-surface-2/60"}`}>
          <StageLine marks={state.marks} stage={state.stage} />
          <span className="min-w-0 flex-1 basis-56"><NextLine state={state} /></span>
          <NextAction state={state} primary />
        </div>
      )}
    </header>
  );
}
