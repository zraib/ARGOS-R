"use client";

import { useMemo, type ReactNode } from "react";
import { useArgos, useModules, useDict } from "@/lib/store";
import { EMPTY_ANALYTICS } from "@/lib/data/modules";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ChartCard, type ChartDatum } from "@/components/charts/ChartCard";
import { DonutChart } from "@/components/charts/DonutChart";
import { SERIE, SERIE_ETAPES, SERIE_TRIAGE } from "@/components/charts/palette";
import { LivePill, StatTile } from "@/components/flux/FluxUI";
import { KPI_ICONS, NAV_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { loadState } from "@/app/anticipation/_parts/load";

// ============================================================================
// Analytique — la synthèse chiffrée de la station
//
// Gabarit du design system : les indicateurs, la synthèse et ses chiffres,
// puis les graphiques et les notes de situation, chacun dans un panneau. Ce
// qui se lit est le chiffre : il reste dans l'encre du texte, la couleur ne
// sert qu'à signaler un état (pastille, gravité haute).
// ============================================================================

/** Pastille d'icône d'un indicateur : une couleur d'état, ou le neutre. */
const TEINTE = {
  info: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  neutre: "bg-surface-3 text-fg-2",
  nominal: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  tendu: "bg-amber-500/15 text-amber-800 dark:text-amber-400",
} as const;

/**
 * Un petit chiffre libellé — le même gabarit que les chiffres de l'accueil : le
 * libellé précède la valeur dans le document, la colonne inversée pose le
 * chiffre au-dessus.
 */
function Chiffre({ label, value, unit, alert }: { label: string; value: string | number; unit?: string; alert?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end rounded-xl border border-line bg-surface-2 px-3 py-2.5">
      <dt className="mt-1.5 truncate text-xs text-fg-2">{label}</dt>
      <dd className={`text-xl font-semibold leading-none tabular-nums ${alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>
        {value}
        {unit && <span className="ms-1 text-xs font-medium text-fg-3">{unit}</span>}
      </dd>
    </div>
  );
}

/** Groupe de panneaux sous un surtitre. */
function Bloc({ id, titre, children }: { id: string; titre: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <p id={id} className="surtitre">{titre}</p>
      {children}
    </section>
  );
}

export default function AnalytiquePage() {
  // Calculée par le serveur (`GET /analytics`), relue avec le domaine et à
  // chaque changement du triage ; vide tant qu'elle n'est pas arrivée.
  const a = useArgos((s) => s.analytics) ?? EMPTY_ANALYTICS;
  const m = useModules();
  const t = useDict();
  const incidents = useArgos((s) => s.incidents);
  const ma = m.analytics;
  const an = m.anticipation.analytics;
  const fmt = useFormat();

  const severityDist: ChartDatum[] = useMemo(
    () => [
      { label: t.sev_high, value: incidents.filter((i) => i.sev === "high").length, couleur: SERIE.critique },
      { label: t.sev_med, value: incidents.filter((i) => i.sev === "medium").length, couleur: SERIE.tendu },
      { label: t.sev_low, value: incidents.filter((i) => i.sev === "low").length, couleur: SERIE.neutre },
    ],
    [incidents, t.sev_high, t.sev_med, t.sev_low],
  );

  const closedCount = useMemo(() => incidents.filter((i) => i.st === "closed").length, [incidents]);
  const progCount = useMemo(() => incidents.filter((i) => i.st === "prog").length, [incidents]);
  const openCount = incidents.length - closedCount;
  const highCount = severityDist[0].value;

  /** « [HC037] Nom · Ville… » → « Nom · Ville » : l'indicatif et les points de suspension ne se lisent pas. */
  const cleanLabel = (s: string) => s.replace(/^\[[^\]]+\]\s*/g, "").replace(/…\s*$/g, "").replace(/\.{3,}\s*$/g, "").trim();
  // La saturation ne porte que sur les établissements qui ont DÉCLARÉ leur
  // occupation (l'API écarte les autres) : sans déclaration, pas de pic.
  const hospitalSat = a.hospitalSat ?? [];
  const hasSat = hospitalSat.length > 0;
  const hotHosps = useMemo(() => hospitalSat.filter((h) => h.value >= 85).map((h) => cleanLabel(h.label)), [hospitalSat]);
  const peakSat = useMemo(() => Math.max(0, ...hospitalSat.map((h) => h.value)), [hospitalSat]);
  const lastTrend = a.incidentTrend?.[a.incidentTrend.length - 1]?.value ?? 0;
  const prevTrend = a.incidentTrend?.[a.incidentTrend.length - 2]?.value ?? lastTrend;
  /** État du réseau au pic d'occupation, aux paliers et aux mots d'Hospinet. */
  const etatPic = loadState(peakSat);
  /** Un indicateur sans source vaut `null` : on écrit « — », jamais un chiffre. */
  // Les jours portent leur date dans la langue de l'écran, à la place des
  // « J-6 … Auj. » de l'API, qui restaient en français.
  const tendance = (a.incidentTrend ?? []).map((b, i, tous) => {
    const recul = tous.length - 1 - i;
    const jour = new Date();
    jour.setDate(jour.getDate() - recul);
    return { ...b, label: recul === 0 ? ma.ch_day_today : fmt.dayShort(jour) };
  });
  const num = (v: number | null | undefined) => (v === null || v === undefined ? "—" : fmt.n(v));

  const date = fmt.date(new Date());
  const posture: { tone: Tone; label: string; texte: string } =
    peakSat >= 90 || highCount > 0
      ? {
          tone: "red",
          label: ma.st_attention,
          texte: peakSat >= 90 ? tpl(ma.synth_tension, { p: peakSat }) : tpl(ma.synth_critical, { n: highCount }),
        }
      : { tone: "green", label: ma.st_nominal, texte: tpl(ma.synth_nominal, { p: num(a.kpis.closedRate) }) };

  // Délais : moyennes du serveur sur la fenêtre (30 jours), avec le nombre de
  // mesures ; sans mesure, la tuile le dit au lieu d'afficher un chiffre.
  // L'utilisation globale n'a pas de source : « Non suivi pour l'instant ».
  const minutes = (v: number | null) => (v === null ? "—" : `${fmt.n(v)}\u00a0${ma.minutes}`);
  const mesures = (n: number, gabarit: string) =>
    n > 0 ? tpl(gabarit, { n: fmt.n(n), d: a.windowDays }) : tpl(ma.kpi_no_measure, { d: a.windowDays });
  const pourcent = (v: number | null) => (v === null ? "—" : fmt.pct(v));
  // La sous-ligne se pose SOUS la valeur (tuile de `FluxUI`) : à côté du
  // chiffre, « Non suivi pour l'instant » se brisait en trois lignes au téléphone.
  const kpis: { label: string; value: string; icon: string; teinte: string; sub: string }[] = [
    { label: ma.kpi_response, value: minutes(a.kpis.avgResponse), icon: KPI_ICONS.incidents, teinte: TEINTE.info, sub: mesures(a.samples.avgResponse, ma.kpi_response_sub) },
    { label: ma.kpi_evac_admit, value: minutes(a.kpis.evacAdmit), icon: KPI_ICONS.beds, teinte: TEINTE.neutre, sub: mesures(a.samples.evacAdmit, ma.kpi_evac_sub) },
    {
      label: ma.kpi_closed, value: pourcent(a.kpis.closedRate), icon: KPI_ICONS.units,
      teinte: (a.kpis.closedRate ?? 0) >= 50 ? TEINTE.nominal : TEINTE.tendu, sub: tpl(ma.kpi_remaining, { n: openCount }),
    },
    { label: ma.kpi_util, value: pourcent(a.kpis.util), icon: NAV_ICONS.res, teinte: TEINTE.info, sub: ma.not_tracked },
  ];

  // Seuls les graphiques qui ont une source : délais par étape et issues du
  // triage n'apparaissent qu'avec une mesure ou une fiche (`null` sinon) ;
  // l'utilisation et la saturation disparaissent tant qu'aucune donnée ne les
  // alimente. Les étapes et les issues sont nommées et teintées ici, par leur
  // clé (la couleur du serveur ne suit pas le thème clair ou sombre).
  const etapes: ChartDatum[] = (a.responseTimes ?? []).map((b) => ({
    ...b,
    label: ma.steps[b.key as keyof typeof ma.steps] ?? b.label,
    couleur: SERIE_ETAPES[b.key ?? ""] ?? b.couleur,
    subtitle: b.samples ? tpl(ma.step_samples, { n: fmt.n(b.samples) }) : undefined,
  }));
  const issues: ChartDatum[] = (a.triageOutcomes ?? []).map((b) => ({
    ...b,
    label: ma.outcomes[b.key as keyof typeof ma.outcomes] ?? b.label,
    couleur: SERIE_TRIAGE[b.key ?? ""] ?? b.couleur,
  }));
  const fiches = issues.reduce((n, b) => n + b.value, 0);
  const graphiques: { titre: string; eyebrow: string; pill?: string; tone: Tone; node: ReactNode }[] = [
    ...(etapes.length > 0 ? [{
      titre: ma.response_times, eyebrow: tpl(ma.ch_steps, { d: a.windowDays }), tone: "gray" as Tone,
      node: <ChartCard titre={ma.response_times} type="bars" data={etapes} unite={ma.minutes} bare />,
    }] : []),
    {
      titre: ma.incident_trend, eyebrow: tpl(ma.ch_today, { n: fmt.n(lastTrend) }),
      // Deux comptes, pas un pourcentage : la journée n'est pas finie, et « −100 % »
      // au petit matin ne voulait rien dire.
      pill: tpl(ma.ch_yesterday, { n: fmt.n(prevTrend) }),
      tone: lastTrend > prevTrend ? "amber" : "gray",
      node: <ChartCard titre={ma.incident_trend} type="columns" data={tendance} bare />,
    },
    ...(issues.length > 0 ? [{
      titre: ma.triage_outcomes, eyebrow: tpl(ma.ch_triage_records, { n: fmt.n(fiches) }), tone: "gray" as Tone,
      node: <DonutChart titre={ma.triage_outcomes} data={issues} bare />,
    }] : []),
    ...((a.resourceUtil ?? []).length > 0 ? [{
      titre: ma.resource_util, eyebrow: ma.ch_measured, tone: "gray" as Tone,
      node: <ChartCard titre={ma.resource_util} type="bars" data={a.resourceUtil.map((b) => ({ ...b, label: ma.means[b.key as keyof typeof ma.means] ?? b.label }))} unite="%" max={100} bare />,
    }] : []),
    ...(hasSat ? [{
      titre: ma.hospital_sat, eyebrow: tpl(ma.ch_peak, { p: peakSat, n: hospitalSat.length }), pill: m.capacite.etat[etatPic.key], tone: etatPic.tone,
      node: (
        <ChartCard
          titre={ma.hospital_sat}
          type="bars"
          bare
          unite="%"
          max={100}
          data={hospitalSat.map((x) => {
            const full = cleanLabel(x.label);
            const idx = full.lastIndexOf("·");
            return { ...x, label: idx > -1 ? full.slice(0, idx).trim() : full, subtitle: idx > -1 ? full.slice(idx + 1).trim() : undefined };
          })}
        />
      ),
    }] : []),
    {
      titre: ma.severity_dist, eyebrow: tpl(ma.ch_ref, { n: incidents.length }), pill: highCount > 0 ? ma.ch_high_found : ma.ch_no_critical, tone: highCount > 0 ? "red" : "green",
      node: <DonutChart titre={ma.severity_dist} data={severityDist} bare />,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Indicateurs. Un indicateur sans source affiche « — » et le dit. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <StatTile key={k.label} label={k.label} value={k.value} icon={k.icon} iconWrap={k.teinte} sub={k.sub} />
        ))}
      </div>

      {/* 2. Synthèse : la posture en une phrase, puis les chiffres de la station. */}
      <Panel
        title={ma.synth_title}
        actions={
          <>
            <span className="text-xs tabular-nums text-fg-3 max-sm:hidden">{tpl(an.as_of, { d: date })}</span>
            <Pill tone={posture.tone} label={posture.label} />
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <p className="max-w-3xl text-sm leading-relaxed text-fg">{posture.texte}</p>
            <LivePill label={ma.live} />
          </div>
          <dl aria-label={an.figures} className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            <Chiffre label={ma.hero_incidents} value={fmt.n(incidents.length)} />
            <Chiffre label={ma.hero_ongoing} value={fmt.n(progCount)} />
            <Chiffre label={ma.hero_closed} value={fmt.n(closedCount)} />
            <Chiffre label={ma.hero_high} value={fmt.n(highCount)} alert={highCount > 0} />
            <Chiffre label={ma.lbl_response} value={num(a.kpis.avgResponse)} unit={a.kpis.avgResponse === null ? undefined : ma.minutes} />
            <Chiffre label={ma.lbl_closure} value={pourcent(a.kpis.closedRate)} />
            <Chiffre label={ma.lbl_means} value={pourcent(a.kpis.util)} />
          </dl>
        </div>
      </Panel>

      {/* 3. Graphiques : un panneau par graphique, sa pastille d'état à droite du titre. */}
      <Bloc id="analytique-graphiques" titre={ma.section_charts}>
        <div className={`grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 ${graphiques.length % 3 === 0 ? "xl:grid-cols-3" : ""}`}>
          {graphiques.map((g) => (
            <Panel
              key={g.titre}
              title={g.titre}
              subtitle={g.eyebrow}
              actions={g.pill ? <Pill tone={g.tone} label={g.pill} size="sm" /> : undefined}
              className="md:min-h-[19rem]"
            >
              {g.node}
            </Panel>
          ))}
        </div>
      </Bloc>

      {/* 4. Notes de situation */}
      <Bloc id="analytique-notes" titre={ma.section_notes}>
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
          <Panel
            title={ma.note_hosp}
            actions={hasSat ? <Pill tone={etatPic.tone} label={m.capacite.etat[etatPic.key]} size="sm" /> : undefined}
          >
            <div className="flex h-full flex-col gap-4">
              {!hasSat ? (
                <p className="text-sm leading-relaxed text-fg-2">{ma.note_no_reports}</p>
              ) : hotHosps.length > 0 ? (
                <div className="text-sm text-fg">
                  <p className="mb-2 leading-relaxed text-fg-2">{ma.note_above}</p>
                  <ul className="flex flex-col gap-1.5">
                    {hotHosps.map((name, k) => {
                      const idx = name.lastIndexOf("·");
                      const [nom, ville] = idx > -1 ? [name.slice(0, idx).trim(), name.slice(idx + 1).trim()] : [name, ""];
                      return (
                        <li key={`${name}-${k}`} className="flex items-start gap-2.5">
                          <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-danger-500" />
                          {/* Noms d'établissements : des données, posées dans leur propre sens d'écriture. */}
                          <span dir="auto" className="min-w-0 break-words">
                            <span className="font-medium">{nom}</span>
                            {ville && <span className="text-fg-3"> · {ville}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-fg">{tpl(ma.note_none, { p: peakSat })}</p>
              )}
              <dl className="mt-auto grid grid-cols-2 gap-3">
                <Chiffre label={ma.note_peak} value={hasSat ? fmt.pct(peakSat) : "—"} alert={peakSat >= 85} />
                <Chiffre label={ma.note_sites} value={hasSat ? fmt.n(hotHosps.length) : "—"} />
              </dl>
            </div>
          </Panel>

          <Panel title={ma.note_posture} actions={<Pill tone={highCount > 0 ? "red" : "green"} label={highCount > 0 ? ma.note_ongoing : ma.note_watch} size="sm" />}>
            <div className="flex h-full flex-col gap-4">
              <p className="text-sm leading-relaxed text-fg">
                {highCount > 0
                  ? tpl(ma.note_posture_high, { h: highCount, p: progCount, c: closedCount })
                  : tpl(ma.note_posture_ok, { p: progCount, c: closedCount, r: num(a.kpis.closedRate) })}
              </p>
              <dl className="mt-auto grid grid-cols-3 gap-3">
                <Chiffre label={ma.lbl_open} value={fmt.n(openCount)} />
                <Chiffre label={ma.lbl_ongoing} value={fmt.n(progCount)} />
                <Chiffre label={ma.lbl_closed} value={fmt.n(closedCount)} />
              </dl>
            </div>
          </Panel>
        </div>
      </Bloc>
    </div>
  );
}
