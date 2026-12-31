"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { SearchBox } from "@/components/ui/SearchBox";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { FLUX_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { getIncidentDate, isActiveIncident } from "@/lib/derive";
import { sevBadge, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF, incidentHref } from "@/lib/nav";
import { useCan } from "@/lib/usePermissions";
import type { Severity } from "@/lib/types";
import { fold, mosaicOrder } from "@/components/incidents/incidentView";
import { DecisionsStrip } from "@/components/command/DecisionsStrip";
import { SignalButton } from "@/components/command/SignalButton";
import { IncidentTile } from "@/components/incidents/mosaic/IncidentTile";
import { useNow } from "@/components/incidents/useNow";

type SevFilter = "all" | Severity;
const SEVERITIES: Severity[] = ["high", "medium", "low"];
const JOUR_MS = 24 * 60 * 60 * 1000;

/**
 * La mosaïque des incidents : une tuile par incident ACTIF, les critiques en
 * tête. C'est l'écran de prise de poste — le commandement doit y lire l'état
 * du pays d'un regard, puis entrer dans une opération d'un clic.
 *
 * Les incidents viennent du magasin, que le temps réel tient à jour : rien
 * n'est chargé ici.
 */
export function IncidentMosaic() {
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const mo = op.mosaic;
  const router = useRouter();
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const domainLoaded = useArgos((s) => s.domainLoaded);
  const lang = useArgos((s) => s.lang);
  const openWizard = useArgos((s) => s.openWizard);
  const now = useNow(60_000);

  const [q, setQ] = useState("");
  const [sev, setSev] = useState<SevFilter>("all");
  const [type, setType] = useState("");

  const active = useMemo(() => incidents.filter(isActiveIncident).sort(mosaicOrder), [incidents]);
  const n = useFormat().n;

  const figures = useMemo(() => {
    const recent = active.filter((i) => {
      const at = getIncidentDate(i)?.getTime();
      return at !== undefined && at <= now && now - at < JOUR_MS;
    }).length;
    return {
      critical: active.filter((i) => i.sev === "high").length,
      prog: active.filter((i) => i.st === "prog").length,
      waiting: active.filter((i) => i.st === "open").length,
      recent,
    };
  }, [active, now]);

  // Seuls les types réellement présents sont proposés : un filtre qui ne peut
  // rien rendre n'a pas sa place dans la barre.
  const types = useMemo(
    () =>
      [...new Set(active.map((i) => i.type))]
        .map((id) => ({ id, label: typeLabel(id, incidentTypes, lang) }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [active, incidentTypes, lang],
  );
  // Le type choisi a pu disparaître de la liste (incident clôturé entre-temps).
  const typeFilter = types.some((x) => x.id === type) ? type : "";

  const needle = fold(q.trim());
  const matches = useMemo(
    () =>
      active.filter((i) => {
        if (typeFilter && i.type !== typeFilter) return false;
        if (!needle) return true;
        return fold(`${i.titre} ${i.region} ${i.adresse ?? ""} ${i.id} ${typeLabel(i.type, incidentTypes, lang)}`).includes(needle);
      }),
    [active, typeFilter, needle, incidentTypes, lang],
  );
  const shown = sev === "all" ? matches : matches.filter((i) => i.sev === sev);

  const sevOptions: SegmentedOption<SevFilter>[] = [
    { value: "all", label: mo.sev_all, count: matches.length },
    ...SEVERITIES.map((s) => ({ value: s, label: sevBadge(s, t).label, count: matches.filter((i) => i.sev === s).length })),
  ];
  const filtered = sev !== "all" || typeFilter !== "" || needle !== "";
  const clear = () => {
    setQ("");
    setSev("all");
    setType("");
  };
  const canDeclare = useCan("incidents:create");

  return (
    <section aria-label={mo.label} className="flex flex-col gap-4">
      <DecisionsStrip />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t.kpi_inc} value={n(active.length)} icon={KPI_ICONS.incidents} tint="gray" />
        <StatTile label={mo.kpi_critical} value={n(figures.critical)} icon={UI_ICONS.alert} tint="danger" />
        <StatTile
          label={t.st_prog}
          value={n(figures.prog)}
          icon={FLUX_ICONS.activity}
          tint="blue"
          sub={figures.waiting > 0 ? tpl(mo.kpi_waiting, { n: n(figures.waiting) }) : undefined}
        />
        <StatTile label={mo.kpi_recent} value={n(figures.recent)} icon={UI_ICONS.clock} tint="gray" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={sevOptions} value={sev} onChange={setSev} label={mo.filter_sev} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 max-sm:basis-full">
          <SearchBox
            className="min-w-[9rem] flex-1 sm:min-w-[12rem] sm:max-w-xs"
            value={q}
            onChange={setQ}
            onPick={(s) => router.push(incidentHref(s.id))}
            suggestions={needle ? matches.slice(0, 6).map((i) => ({ id: i.id, label: i.titre, sub: `${i.id} · ${i.region}` })) : []}
            placeholder={t.search}
            hint={mo.search_hint}
            emptyLabel={mo.search_empty}
          />
          <select
            className="input-champ cible-tactile w-auto min-w-[9.5rem] max-w-full flex-1 text-base sm:flex-none md:text-sm"
            aria-label={mo.filter_type}
            value={typeFilter}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">{mo.all_types}</option>
            {types.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <SignalButton className="max-sm:w-full" />
          {canDeclare && (
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm max-sm:w-full" onClick={() => openWizard()}>
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {m.shell.hub_declare}
            </button>
          )}
        </div>
      </div>

      {/* Annoncé aux lecteurs d'écran à chaque changement de filtre. */}
      <p role="status" className="sr-only">
        {tpl(mo.shown, { n: n(shown.length), total: n(active.length) })}
      </p>

      {!domainLoaded && active.length === 0 ? (
        <EmptyState carte label={mo.loading} />
      ) : active.length === 0 ? (
        <EmptyState carte label={mo.empty_title}>
          <span className="mx-auto mt-1 block max-w-md text-fg-3">{mo.empty_hint}</span>
          <Link href={HREF.incidents} className="mt-3 inline-flex min-h-[32px] items-center font-medium text-accent hover:underline max-lg:min-h-[44px]">
            {mo.empty_register}
          </Link>
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState carte label={mo.no_match}>
          <span className="mt-3 block">
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={clear}>
              {mo.clear_filters}
            </button>
          </span>
        </EmptyState>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 min-[1400px]:grid-cols-4">
            {shown.map((i) => (
              <li key={i.id} className="min-w-0">
                <IncidentTile incident={i} now={now} />
              </li>
            ))}
          </ul>
          {filtered && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-3">
              <span className="tabular-nums">{tpl(mo.shown, { n: n(shown.length), total: n(active.length) })}</span>
              {/* La marge négative garde la ligne à sa hauteur : la cible tactile déborde sans la pousser. */}
              <button type="button" className="cible-tactile -my-3.5 inline-flex items-center font-medium text-accent hover:underline" onClick={clear}>
                {mo.clear_filters}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
}
