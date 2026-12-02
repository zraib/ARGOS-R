"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-client/openapi";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatTile } from "@/components/ui/StatTile";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { DeployedPosts } from "@/components/incidents/DeployedPosts";
import { ageLabel, declaredAt } from "@/components/incidents/incidentView";
import { useNow } from "@/components/incidents/useNow";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { formatIncidentTime } from "@/lib/derive";
import { hazardLabel, occBarClass, sevBadge, stBadge, subTypeLabel, typeIcon, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { HREF } from "@/lib/nav";
import { canReportIncident } from "@/lib/roles";

// ============================================================================
// Tableau de bord d'UNE opération (lot V-3)
//
// Le tableau de bord national répond à « comment va le pays ? ». Sur une
// opération en cours, ce n'est pas la question. Un OPCOM qui prend son poste
// veut savoir : quel est le bilan, qui est engagé, qu'est-ce qui est en vol,
// et que s'est-il passé depuis.
//
// TOUT VIENT DE L'API. L'agrégat est calculé côté serveur, et la route est
// gardée par la portée du compte (`canSeeIncident`) : reconstruire ces chiffres
// dans le navigateur aurait été plus simple, mais n'aurait rien gardé du tout —
// il aurait suffi d'un identifiant deviné.
//
// Un 404 n'est donc PAS une erreur technique ici : c'est une opération hors
// périmètre. On le dit dans ces termes, plutôt que d'afficher « introuvable »
// et de laisser l'officier croire à une panne.
// ============================================================================

/** Agrégat servi par `GET /api/incidents/{id}/dashboard` (contrat OpenAPI). */
type Dash = components["schemas"]["IncidentDashboard"];

/** L'état d'une boucle se lit à sa teinte autant qu'à son libellé. */
const STATE_TONE: Record<string, Tone> = {
  issued: "amber",
  accepted: "blue",
  in_progress: "green",
  declined: "red",
  completed: "gray",
  cancelled: "gray",
};

/** Rangée d'une liste de panneau : même gabarit pour unités, hôpitaux, boucles, sous-incidents. */
const ROW = "rounded-lg bg-surface-2 px-3 py-2";
const SUBHEAD = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3";

export default function IncidentDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const d = op.incident;
  const lang = useArgos((s) => s.lang);
  const role = useArgos((s) => s.role);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  // Les SOUS-types ont leur propre catalogue, distinct de celui des incidents.
  const subCatalog = useArgos((s) => s.subCatalog);
  // La fiche du magasin sert aux gestes (modifier) ; les chiffres, eux, ne
  // viennent que de l'agrégat gardé par l'API.
  const stored = useArgos((s) => s.incidents.find((x) => x.id === id));
  const openWizardEdit = useArgos((s) => s.openWizardEdit);
  const select = useArgos((s) => s.select);
  const showPlume = useArgos((s) => s.showPlume);
  const now = useNow(60_000);

  const [dash, setDash] = useState<Dash | null>(null);
  const [denied, setDenied] = useState(false);

  // L'assistant de modification se referme une fois la fiche enregistrée :
  // l'agrégat est relu à ce moment, pour que titre, bilan et gravité suivent.
  const wizOpen = useArgos((s) => s.wizOpen);
  const [relecture, setRelecture] = useState(0);
  const assistantVu = useRef(false);
  useEffect(() => {
    if (wizOpen) assistantVu.current = true;
    else if (assistantVu.current) {
      assistantVu.current = false;
      setRelecture((n) => n + 1);
    }
  }, [wizOpen]);

  const lu = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data, error } = await api.getIncidentDashboard(id);
      if (!alive) return;
      if (data && !error) {
        lu.current = id;
        setDash(data);
      } else if (lu.current !== id) {
        // L'API renvoie 404 aussi bien pour « inconnu » que pour « hors portée » —
        // délibérément : distinguer les deux apprendrait qu'une opération existe.
        // Une relecture qui échoue garde ce qui est affiché.
        setDenied(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, relecture]);

  const backLinks = (
    <nav aria-label={d.nav_label} className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
      <Link href={HREF.mosaic} className="btn-discret cible-tactile -ms-3 py-1.5 text-sm">
        <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
        {d.back_mosaic}
      </Link>
      <span aria-hidden className="text-fg-3">·</span>
      <Link href={HREF.incidents} className="btn-discret cible-tactile py-1.5 text-sm">
        {t.nav_inc}
      </Link>
    </nav>
  );

  if (denied) {
    return (
      <section className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 py-20 text-center animate-fade-in">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-3 text-fg-3">
          <Icon path={UI_ICONS.shield} size={26} />
        </span>
        <p role="alert" className="text-sm text-fg-2">{t.idash_denied}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={HREF.mosaic} className="btn-secondaire cible-tactile text-sm">{d.back_mosaic}</Link>
          <Link href={HREF.incidents} className="btn-discret cible-tactile text-sm">{t.idash_back}</Link>
        </div>
      </section>
    );
  }

  if (!dash) {
    return (
      <div className="flex flex-col gap-4">
        {backLinks}
        <p role="status" className="carte py-16 text-center text-sm text-fg-3">{t.idash_loading}</p>
      </div>
    );
  }

  const i = dash.incident;
  const critical = i.sev === "high";
  const sev = sevBadge(i.sev, t);
  const st = stBadge(i.st, t);
  const at = declaredAt(i);
  const age = i.st === "closed" ? null : ageLabel(at, now, op.age);
  const n = (v: number) => v.toLocaleString(lang === "ar" ? "ar-MA" : lang);
  const stateLabel: Record<string, string> = {
    issued: t.ms_state_issued,
    accepted: t.ms_state_accepted,
    in_progress: t.ms_state_progress,
    declined: t.ms_state_declined,
    completed: t.ms_state_completed,
    cancelled: t.ms_state_cancelled,
  };
  const toMap = () => {
    select("inc", i.id);
    router.push(HREF.map);
  };
  const noMeans = dash.engagement.units.length + dash.engagement.hospitals.length === 0;

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      {backLinks}

      {/* --- en-tête : ce qu'est l'opération, et les gestes pour la conduire --- */}
      <header className="carte relative overflow-hidden p-4 sm:p-5">
        {critical && <span aria-hidden className="absolute inset-y-0 start-0 w-1 bg-danger-500" />}
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${critical ? "bg-danger-500/15 text-danger-500 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}
            >
              <Icon path={typeIcon(i.type, incidentTypes)} size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-2">
                <span className="font-mono text-fg-3">{i.id}</span>
                <span aria-hidden className="text-fg-3">·</span>
                <span className="font-medium">{typeLabel(i.type, incidentTypes, lang)}</span>
                {/* La nature du danger décide des distances d'isolement et de la
                    tenue : elle appartient à l'en-tête, pas à un volet plus bas. */}
                {i.nrbc && <HazardIcon kind={FAMILY_PICTOGRAM[i.nrbc.family]} size={24} label={hazardLabel(FAMILY_PICTOGRAM[i.nrbc.family], t)} />}
              </div>
              <h2 className="mt-1 break-words text-xl font-semibold leading-tight tracking-tight text-fg sm:text-2xl">{i.titre}</h2>
              <p className="mt-1 break-words text-sm text-fg-2">
                {i.region}
                {i.adresse && <span className="text-fg-3"> · {i.adresse}</span>}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge type={sev.type} label={sev.label} />
                <Badge type={st.type} label={st.label} />
                {/* Date et durée passent à la ligne ENTIÈRES : coupées au milieu, elles se lisent mal. */}
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-2">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Icon path={UI_ICONS.clock} size={13} className="text-fg-3" />
                    <time dateTime={at?.toISOString()}>{tpl(op.age.declared, { date: formatIncidentTime(at ? { createdAt: at.toISOString() } : i) })}</time>
                  </span>
                  {age && <span className="whitespace-nowrap font-semibold tabular-nums text-fg">{tpl(op.age.since, { age })}</span>}
                </span>
              </div>
            </div>
          </div>

          {/* Téléphone : le geste principal sur toute la largeur, les autres deux par ligne. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center xl:max-w-[26rem] xl:justify-end">
            <button type="button" className="btn-primaire cible-tactile whitespace-nowrap text-sm max-sm:col-span-2" onClick={toMap}>
              <Icon path={NAV_ICONS.map} size={15} />
              {d.open_map}
            </button>
            <Link href={HREF.dispatch} className="btn-secondaire cible-tactile whitespace-nowrap text-sm">
              <Icon path={NAV_ICONS.dispatch} size={15} />
              {t.nav_dispatch}
            </Link>
            {i.nrbc?.family === "C" && (
              <button
                type="button"
                className="btn-secondaire cible-tactile whitespace-nowrap text-sm"
                onClick={() => {
                  showPlume(i.id);
                  toMap();
                }}
              >
                <Icon path={UI_ICONS.nrbc} size={15} />
                {t.nrbc_see_plume}
              </button>
            )}
            {stored && canReportIncident(role) && (
              <button type="button" className="btn-discret cible-tactile whitespace-nowrap text-sm" onClick={() => openWizardEdit(stored)}>
                <Icon path={UI_ICONS.edit} size={15} />
                {t.act_edit}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* --- les chiffres qui décident ---------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label={t.wz_dead} value={n(dash.casualties.dead)} icon={UI_ICONS.alert} tint="danger" />
        <StatTile label={t.wz_injured} value={n(dash.casualties.injured)} icon={UI_ICONS.hospitals} tint="amber" />
        <StatTile label={t.wz_missing} value={n(dash.casualties.missing)} icon={UI_ICONS.users} tint="gray" />
        <StatTile label={t.det_personnel} value={n(dash.engagement.personnel)} icon={UI_ICONS.shield} tint="blue" />
        <div className="col-span-2 lg:col-span-1">
          <StatTile
            label={t.idash_loops}
            value={n(dash.missions.total)}
            icon={UI_ICONS.send}
            tint="gray"
            sub={tpl(d.loops_open, { n: dash.missions.open })}
          />
        </div>
      </div>

      {/* --- la prose : le seul récit de la fiche ------------------------ */}
      {i.desc && (
        <Panel title={t.idash_situation}>
          <p className="max-w-[90ch] whitespace-pre-line text-sm leading-relaxed text-fg">{i.desc}</p>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* --- moyens engagés ------------------------------------------- */}
        <Panel
          title={t.idash_engagement}
          subtitle={tpl(d.vehicles, { amb: dash.engagement.ambulances, heli: dash.engagement.helicopteres })}
        >
          {noMeans ? (
            <EmptyState label={d.means_none} />
          ) : (
            <div className="flex flex-col gap-4">
              {dash.engagement.units.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{t.idash_units}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {dash.engagement.units.map((u) => (
                      <li key={u.id} className={`${ROW} flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5`}>
                        <span className="min-w-0 truncate text-sm font-medium text-fg">{u.nom}</span>
                        <span className="shrink-0 text-xs tabular-nums text-fg-2">
                          {tpl(d.unit_line, { eff: n(u.eff), pct: u.readiness })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {dash.engagement.hospitals.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{t.idash_hospitals}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {dash.engagement.hospitals.map((h) => (
                      <li key={h.id} className={ROW}>
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                          <span className="min-w-0 truncate text-sm font-medium text-fg">{h.nom}</span>
                          <span className="shrink-0 text-xs tabular-nums text-fg-2">
                            {/* Sans déclaration de l'établissement : ni lits libres ni saturation. */}
                            {h.libres === null ? t.hosp_not_reported : tpl(d.beds_free, { n: n(h.libres) })}
                            {/* Les lits réservés par une EVASAN acceptée ne sont
                                pas libres : les taire ferait viser deux
                                transferts sur le même lit. */}
                            {h.reserved > 0 && <span className="text-fg-3"> · {tpl(d.beds_reserved, { n: n(h.reserved) })}</span>}
                          </span>
                        </div>
                        {h.saturation !== null && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <ProgressBar value={h.saturation} fill={occBarClass(h.saturation)} />
                            <span className="shrink-0 text-[11px] tabular-nums text-fg-3">
                              <span className="sr-only">{t.idash_saturation} </span>
                              {tpl(d.pct, { n: Math.round(h.saturation) })}
                            </span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </Panel>

        {/* --- boucles opérationnelles ---------------------------------- */}
        <Panel
          title={t.idash_loops}
          actions={dash.missions.total > 0 ? <Pill tone={dash.missions.open > 0 ? "amber" : "gray"} label={tpl(d.loops_open, { n: dash.missions.open })} /> : undefined}
        >
          {dash.missions.latest.length === 0 ? (
            <EmptyState label={t.idash_loops_none} />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {dash.missions.latest.map((ms) => (
                <li key={ms.id} className={`${ROW} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-fg-3">{ms.id}</div>
                    <div className="break-words text-sm text-fg">{ms.label}</div>
                  </div>
                  <Pill tone={STATE_TONE[ms.state] ?? "gray"} label={stateLabel[ms.state] ?? ms.state} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* --- qui conduit (V-2) ---------------------------------------- */}
        <DeployedPosts incidentId={i.id} variant="panel" />

        {/* --- le fil de CETTE opération -------------------------------- */}
        <Panel title={t.idash_timeline}>
          {dash.timeline.length === 0 ? (
            <EmptyState label={t.idash_timeline_none} />
          ) : (
            <ol className="-me-1 flex max-h-[320px] flex-col overflow-y-auto pe-1">
              {dash.timeline.map((f, k) => (
                <li key={`${f.time}-${k}`} className="relative flex items-start gap-3 pb-3 last:pb-0">
                  {/* Le trait relie les événements ; la pastille garde la couleur d'état posée par le serveur. */}
                  {k < dash.timeline.length - 1 && <span aria-hidden className="absolute bottom-0 start-[3px] top-3 w-px bg-line" />}
                  <span aria-hidden className={`relative mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full ${f.c}`} />
                  <span className="w-11 shrink-0 pt-px font-mono text-xs tabular-nums text-fg-3">{f.time}</span>
                  <span className="min-w-0 break-words text-sm leading-snug text-fg">{f.txt}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      {/* --- sous-incidents ------------------------------------------- */}
      {dash.subIncidents.length > 0 && (
        <Panel title={t.si_title} actions={<Pill tone="gray" label={n(dash.subIncidents.length)} />}>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {dash.subIncidents.map((sub) => {
              const sb = sevBadge(sub.sev, t);
              return (
                <li key={sub.id} className={`${ROW} flex flex-wrap items-center gap-x-2 gap-y-1`}>
                  <Badge type={sb.type} label={sb.label} />
                  <span className="min-w-0 break-words text-sm font-medium text-fg">{subTypeLabel(sub.type, subCatalog.types, lang)}</span>
                  {sub.note && <span className="min-w-0 break-words text-xs text-fg-2">{sub.note}</span>}
                  <span className="ms-auto shrink-0 font-mono text-xs tabular-nums text-fg-3">{sub.time}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
