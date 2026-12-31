"use client";

import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Badge } from "@/components/ui/Badge";
import { Pill } from "@/components/ui/Pill";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { hazardLabel, sevBadge, stBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { formatIncidentTime, formatIncidentWhen, getIncidentDate } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { awaitingFar, farActive } from "@/lib/command";
import { incidentHref } from "@/lib/nav";
import type { Incident } from "@/lib/types";
import { ageLabel } from "@/components/incidents/incidentView";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { TollFigures } from "@/components/incidents/TollFigures";
import { unitsOn } from "@/lib/engagements";

/** Un moyen engagé : pictogramme et nombre à l'écran, phrase entière pour qui ne voit pas le pictogramme. */
function Means({ icon, n, label }: { icon: string; n: number; label: string }) {
  return (
    <span title={label} className={`flex items-center gap-1 tabular-nums ${n === 0 ? "text-fg-3" : "text-fg-2"}`}>
      <Icon path={icon} size={13} className="text-fg-3" />
      <span aria-hidden>{n}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * Tuile d'un incident dans la mosaïque. Toute la tuile est le lien vers la
 * fiche de l'opération ; la fiche n'est chargée qu'au clic, pas pour chaque
 * tuile affichée.
 *
 * L'ordre de lecture est celui d'une prise de poste : quoi et à quel point
 * (type, gravité), où, combien de victimes, qui est engagé, depuis quand.
 * Un incident critique porte un trait rouge sur son bord ET son libellé : la
 * couleur seule ne dit rien à qui ne la distingue pas.
 */
export function IncidentTile({ incident: i, now }: { incident: Incident; now: number }) {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);

  const critical = i.sev === "high";
  const sev = sevBadge(i.sev, t);
  const st = stBadge(i.st, t);
  const at = getIncidentDate(i);
  const age = ageLabel(at, now, op.age);
  const engagements = useArgos((s) => s.engagements);
  const units = unitsOn(i, engagements).length;
  const hosps = i.responders?.hospitals.length ?? 0;
  const subs = i.subIncidents?.length ?? 0;

  return (
    <Link
      href={incidentHref(i.id)}
      prefetch={false}
      className="carte group relative flex h-full flex-col gap-2.5 overflow-hidden p-3.5 text-fg transition-colors duration-150 hover:border-line-strong"
    >
      {critical && <span aria-hidden className="absolute inset-y-0 start-0 w-[3px] bg-danger-500" />}

      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${critical ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}
        >
          <Icon path={typeIcon(i.type, incidentTypes)} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-fg-2">{typeLabel(i.type, incidentTypes, lang)}</span>
            {/* Le pictogramme réglementaire dit la nature du danger avant le titre. */}
            {i.nrbc && (
              <HazardIcon kind={FAMILY_PICTOGRAM[i.nrbc.family]} size={16} label={hazardLabel(FAMILY_PICTOGRAM[i.nrbc.family], t)} className="shrink-0" />
            )}
          </div>
          {/* La gravité partage la ligne de la référence : le type garde toute la largeur. */}
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] leading-tight text-fg-3">{i.id}</span>
            <Badge type={sev.type} label={sev.label} />
          </div>
        </div>
      </div>

      <div className="min-w-0">
        {/* Deux lignes réservées : d'une tuile à l'autre, le bilan reste aligné. */}
        <h2 dir="auto" className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 text-fg [text-align:match-parent]">{i.titre}</h2>
        <p dir="auto" className="mt-0.5 truncate text-xs text-fg-2 [text-align:match-parent]">
          {i.region}
          {i.adresse && <span className="text-fg-3"> · {i.adresse}</span>}
        </p>
      </div>

      <TollFigures incident={i} dense />
      <MilitaryLosses losses={i.militaryLosses} dense />

      <div className="mt-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
        <Badge type={st.type} label={st.label} />
        {i.nature === "mission" && <Pill tone="blue" label={m.dispositif.panel.mission} />}
        {farActive(i) && <Pill tone="green" label={m.dispositif.panel.state.active} />}
        {awaitingFar(i) && <Pill tone="amber" label={m.dispositif.panel.state.requested} />}
        {i.closure?.proposed && <Pill tone="amber" label={op.register.closure_proposed} />}
        <time
          dateTime={at?.toISOString()}
          title={tpl(op.age.declared, { date: formatIncidentTime(i) })}
          className="flex items-center gap-1 tabular-nums text-fg-2"
        >
          <Icon path={UI_ICONS.clock} size={12} className="text-fg-3" />
          <span className="sr-only">{op.age.elapsed}</span>
          {age ?? formatIncidentWhen(i)}
        </time>
        <span className="ms-auto flex items-center gap-2.5">
          <Means icon={NAV_ICONS.units} n={units} label={tpl(op.mosaic.units, { n: units })} />
          <Means icon={UI_ICONS.hospitals} n={hosps} label={tpl(op.mosaic.hospitals, { n: hosps })} />
          {subs > 0 && <Means icon={UI_ICONS.branch} n={subs} label={tpl(op.mosaic.subs, { n: subs })} />}
        </span>
      </div>
    </Link>
  );
}
