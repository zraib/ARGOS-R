"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { SideMark } from "@/components/console";
import { CivilSharing } from "@/components/incidents/CivilSharing";
import { ClosureBanner } from "@/components/command/ClosureBanner";
import { StandingPanel } from "@/components/command/StandingList";
import { CommandButtons } from "@/components/command/CommandButtons";
import { IncidentAhead } from "@/components/anticipation/IncidentAhead";
import { OperationPlans } from "@/components/plans/OperationPlans";
import { IncidentPoints } from "@/components/points/IncidentPoints";
import { IncidentReleases } from "@/components/releases/IncidentReleases";
import { IncidentTracings } from "@/components/tracings/IncidentTracings";
import { CareChainPanel } from "@/components/care-chain/CareChainPanel";
import { DispositifPanel } from "@/components/command/DispositifPanel";
import { RegionMeansPanel } from "@/components/command/RegionMeansPanel";
import { UnitChainLine } from "@/components/command/UnitChainLine";
import { useGestures } from "@/components/command/useGestures";
import { mayEmploy, pressingGesture, unitChains } from "@/lib/command";
import { ageLabel } from "@/components/incidents/incidentView";
import { useNow } from "@/components/incidents/useNow";
import { FAMILY_PICTOGRAM } from "@/lib/hazard/pictograms";
import { HazardPanel } from "@/components/incidents/hazard/HazardPanel";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { TollButton } from "@/components/incidents/victims/TollButton";
import { VictimsModal } from "@/components/incidents/victims/VictimsModal";
import { primaryKey } from "@/lib/casualties";
import { formatIncidentTime, getIncidentDate } from "@/lib/derive";
import { hazardLabel, occBarClass, sevBadge, stBadge, typeIcon, typeLabel } from "@/lib/helpers";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF, dispatchHref } from "@/lib/nav";
import { useCan } from "@/lib/usePermissions";
import { mayShareMeans, sideOfHospital, sideOfShelter, sideOfUnit, type Side } from "@/lib/sides";
import { useAccountSide } from "@/lib/useAccountSide";
import { failureMessage } from "@/components/incidents/apiResult";
import { EventTime } from "@/components/ui/EventTime";
import type { Incident, Mission, SubIncident } from "@/lib/types";
import { SubIncidentCard } from "@/app/operations/incidents/_parts/SubIncidentCard";
import { SubIncidentWindow } from "@/app/operations/incidents/_parts/SubIncidentWindow";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { useOpens } from "@/lib/useNavContext";
import { feedDot } from "@/lib/feed";

// ============================================================================
// Tableau de bord d'UNE opération (lot V-3)
//
// Le tableau de bord national répond à « comment va le pays ? ». Sur une
// opération en cours, ce n'est pas la question. Un compte de la Cellule opérations qui prend son poste
// veut savoir : quel est le bilan, qui est engagé, qu'est-ce qui est en vol,
// et que s'est-il passé depuis.
//
// TOUT VIENT DE L'API. L'agrégat est calculé côté serveur, et la route est
// gardée par la portée du compte (`canSeeIncident`) : reconstruire ces chiffres
// dans le navigateur aurait été plus simple, mais n'aurait rien gardé du tout —
// il aurait suffi d'un identifiant deviné.
//
// Un 404 n'est donc PAS une erreur technique ici : l'API le rend pour une
// opération inconnue ou supprimée comme pour une opération hors périmètre, sans
// dire laquelle. Le message couvre les deux cas ; un refus du rôle (403) et un
// serveur injoignable ont chacun le leur, avec le geste qui convient.
// ============================================================================

/** Agrégat servi par `GET /api/incidents/{id}/dashboard` (contrat OpenAPI). */
type Dash = components["schemas"]["IncidentDashboard"];

/** Ce qui empêche d'afficher le tableau de bord : opération introuvable, rôle refusé, serveur en défaut. */
type Issue = "missing" | "denied" | "failed";

/**
 * L'état d'un ordre se lit à sa teinte autant qu'à son libellé : ambre tant
 * qu'une réponse est attendue, bleu quand elle est en main ou en cours, rouge
 * si elle est refusée, neutre une fois close.
 */
const STATE_TONE: Record<string, Tone> = {
  issued: "amber",
  accepted: "blue",
  in_progress: "blue",
  declined: "red",
  completed: "gray",
  cancelled: "gray",
};

/** Un incident sans gestes : le crochet qui les lit s'appelle avant que la fiche soit là. */
const VIDE = { st: "closed", archived: true } as Incident;

/** Rangée d'une liste de panneau : même gabarit pour unités, hôpitaux, ordres, sous-incidents. */
const ROW = "rounded-lg bg-surface-2 px-3 py-2";
const SUBHEAD = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3";
/** Événements du fil montrés avant « voir tout » : la page défile, pas le panneau. */
const TIMELINE_CAP = 10;

export default function IncidentDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const opens = useOpens();
  const mapOpen = opens(HREF.map);
  const t = useDict();
  const m = useModules();
  const op = m.operations;
  const d = op.incident;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const canEdit = useCan("incidents:update");
  const incidentTypes = useArgos((s) => s.incidentTypes);
  // La fiche du magasin sert aux gestes (modifier) ; les chiffres, eux, ne
  // viennent que de l'agrégat gardé par l'API.
  const stored = useArgos((s) => s.incidents.find((x) => x.id === id));
  const role = useArgos((s) => s.role);
  const mayShare = mayShareMeans(role, useCan("unit_assignments:create"));
  const civil = useAccountSide() === "civil";
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const shelters = useArgos((s) => s.shelters);
  const openWizardEdit = useArgos((s) => s.openWizardEdit);
  const select = useArgos((s) => s.select);
  const now = useNow(60_000);
  const attendu = pressingGesture(stored ?? VIDE, useGestures(stored ?? VIDE));

  const [dash, setDash] = useState<Dash | null>(null);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [filEntier, setFilEntier] = useState(false);

  // L'assistant de modification se referme une fois la fiche enregistrée :
  // l'agrégat est relu à ce moment, pour que titre, bilan et gravité suivent.
  const wizOpen = useArgos((s) => s.wizOpen);
  const [relecture, setRelecture] = useState(0);
  const [bilan, setBilan] = useState(false);
  /** La fenêtre d'un sous-incident : à ajouter, ou à corriger (`sub`). */
  const [subFor, setSubFor] = useState<{ sub?: SubIncident; remove?: boolean } | null>(null);
  const mayAddSub = useCan("subincidents:create");
  const assistantVu = useRef(false);
  useEffect(() => {
    if (wizOpen) assistantVu.current = true;
    else if (assistantVu.current) {
      assistantVu.current = false;
      setRelecture((n) => n + 1);
    }
  }, [wizOpen]);

  // La chaîne de chaque unité : l'ordre d'affectation, puis la tâche du PC tactique.
  // Relue avec les missions du poste, que le temps réel tient à jour.
  const engagements = useArgos((s) => s.engagements);
  const openCommand = useArgos((s) => s.openCommand);
  const commandOpen = useArgos((s) => s.commandWindow !== null);
  const [missions, setMissions] = useState<Mission[]>([]);
  useEffect(() => {
    if (commandOpen) return;
    let alive = true;
    void api
      .getMissions(id)
      .then((r) => alive && setMissions(r.data?.missions ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, engagements, commandOpen]);
  const chains = useMemo(() => unitChains(missions), [missions]);
  // Un geste, d'ici ou d'un autre poste, change la fiche du magasin ou les ordres : l'agrégat suit.
  const orders = engagements.filter((e) => e.incidentId === id).map((e) => `${e.unitId}:${e.state}`);
  const stamp = JSON.stringify([stored?.st, stored?.sev, stored?.command, stored?.closure, stored?.nrbc, stored?.subIncidents, stored?.responders, orders]);
  const stampVu = useRef(stamp);
  useEffect(() => {
    if (stampVu.current === stamp) return;
    stampVu.current = stamp;
    setRelecture((n) => n + 1);
  }, [stamp]);

  const lu = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      let data: Dash | undefined;
      let status = 0;
      try {
        const res = await api.getIncidentDashboard(id);
        status = res.response.status;
        if (res.response.ok) data = res.data;
      } catch {
        // Serveur injoignable : pas de réponse, le code reste à 0 (ni 404 ni 403).
      }
      if (!alive) return;
      if (data) {
        lu.current = id;
        setIssue(null);
        setDash(data);
      } else if (lu.current !== id || status === 404 || status === 403) {
        // L'API renvoie 404 aussi bien pour « inconnu » que pour « hors portée » —
        // délibérément : distinguer les deux apprendrait qu'une opération existe.
        // Une relecture qui échoue garde ce qui est affiché ; une opération qu'on
        // ne suit plus (relevé de sa fonction, PC FAR terminé) quitte l'écran.
        setIssue(status === 404 ? "missing" : status === 403 ? "denied" : "failed");
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, relecture]);

  if (issue) {
    // Chaque empêchement a son message : introuvable (inconnue, supprimée ou
    // hors périmètre), refusée au rôle, ou serveur en défaut — seul ce dernier
    // se réessaie. Le retour vers la mosaïque et le registre reste offert.
    const message =
      issue === "missing" ? d.missing
      : issue === "denied" ? failureMessage(op.failure, "denied", t.idash_title)
      : m.conduite.load_failed;
    return (
      <section className="mx-auto flex max-w-md flex-col items-center justify-center gap-4 py-20 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-3 text-fg-3">
          <Icon path={issue === "missing" ? UI_ICONS.search : issue === "denied" ? UI_ICONS.shield : UI_ICONS.alert} size={26} />
        </span>
        <p role="alert" className="text-sm text-fg-2">{message}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {issue === "failed" && (
            <button
              type="button"
              className="btn-primaire cible-tactile text-sm"
              onClick={() => {
                setIssue(null);
                setRelecture((k) => k + 1);
              }}
            >
              {m.conduite.retry}
            </button>
          )}
          <Link href={HREF.mosaic} className="btn-secondaire cible-tactile text-sm">{d.back_mosaic}</Link>
          <Link href={HREF.incidents} className="btn-discret cible-tactile text-sm">{t.idash_back}</Link>
        </div>
      </section>
    );
  }

  if (!dash) {
    return <p role="status" className="carte py-16 text-center text-sm text-fg-3">{t.idash_loading}</p>;
  }

  const i = dash.incident;
  // Blessés, infectés ou contaminés : le chiffre central de ce type d'incident.
  const centrale = primaryKey(i.type);
  const critical = i.sev === "high";
  const sev = sevBadge(i.sev, t);
  const st = stBadge(i.st, t);
  const at = getIncidentDate(i);
  const age = i.st === "closed" ? null : ageLabel(at, now, op.age);
  const n = f.n;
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
  // Les abris rattachés (ADR 0036) : où vont les sinistrés de l'opération.
  const abris = dash.engagement.shelters ?? [];
  // L'agrégat ne dit pas le côté d'un moyen : il se lit sur sa fiche, quand ce compte la lit.
  const mark = (side: Side | undefined) => (side ? <SideMark side={side} size="xs" /> : null);
  const unitSide = (uid: string) => { const u = units.find((x) => x.id === uid); return u && sideOfUnit(u); };
  const hospSide = (hid: string) => { const h = hospitals.find((x) => x.id === hid); return h && sideOfHospital(h); };
  const shelterSide = (sid: string) => { const a = shelters.find((x) => x.id === sid); return a && sideOfShelter(a); };
  const noMeans = dash.engagement.units.length + dash.engagement.hospitals.length + abris.length === 0;
  const timeline = filEntier ? dash.timeline : dash.timeline.slice(0, TIMELINE_CAP);

  // Le retour vers la mosaïque et le registre est porté par le fil d'Ariane de la coquille.
  return (
    <div className="flex flex-col gap-4">
      {/* --- en-tête : ce qu'est l'opération, et les gestes pour la conduire --- */}
      <header className="carte relative overflow-hidden p-4 sm:p-5">
        {critical && <span aria-hidden className="absolute inset-y-0 start-0 w-1 bg-danger-500" />}
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${critical ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2"}`}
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
              <h2 dir="auto" className="mt-1 break-words text-xl font-semibold leading-tight tracking-tight text-fg [text-align:match-parent] sm:text-2xl">{i.titre}</h2>
              <p className="mt-1 break-words text-sm text-fg-2">
                {i.region}
                {i.adresse && <span className="text-fg-3"> · {i.adresse}</span>}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Badge type={sev.type} label={sev.label} />
                <Badge type={st.type} label={st.label} />
                {i.nature === "mission" && <Pill tone="blue" label={m.dispositif.panel.mission} />}
                {/* Date et durée passent à la ligne ENTIÈRES : coupées au milieu, elles se lisent mal. */}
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

          {/* Téléphone : le geste principal sur toute la largeur, les autres deux par ligne. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center xl:max-w-[26rem] xl:justify-end">
            {stored && attendu && <CommandButtons incident={stored} />}
            {mapOpen && (
              <button type="button" className={`${stored && attendu ? "btn-secondaire" : "btn-primaire max-sm:col-span-2"} cible-tactile whitespace-nowrap text-sm`} onClick={toMap}>
                <Icon path={NAV_ICONS.map} size={15} />
                {d.open_map}
              </button>
            )}
            {stored && !attendu && <CommandButtons incident={stored} />}
            <ScreenLink href={dispatchHref(i.id)} className="btn-secondaire cible-tactile whitespace-nowrap text-sm">
              <Icon path={NAV_ICONS.dispatch} size={15} />
              {t.nav_dispatch}
            </ScreenLink>
            {stored && canEdit && (
              <button type="button" className="btn-discret cible-tactile whitespace-nowrap text-sm" onClick={() => openWizardEdit(stored)}>
                <Icon path={UI_ICONS.edit} size={15} />
                {t.act_edit}
              </button>
            )}
          </div>
        </div>
      </header>

      {stored && <ClosureBanner incident={stored} />}
      {stored && <StandingPanel incident={stored} />}

      {/* --- qui conduit, qui tient le terrain (ADR 0042) --- */}
      {stored && <DispositifPanel incident={stored} />}

      {/* --- ce que la vigilance annonce ici sur sept jours (ADR 0086) --- */}
      {stored && <IncidentAhead incident={stored} />}

      {/* --- ce que les plans prévoient pour cet aléa, ou font déjà faire (ADR 0084) --- */}
      {stored && <OperationPlans incident={stored} />}

      {/* --- ce que la région offre à celui qui conduit (ADR 0068) --- */}
      {stored && <RegionMeansPanel incident={stored} />}

      {/* --- ce qu'est le danger, et à quelle distance on se tient (ADR 0065) --- */}
      {stored && (i.type === "nrbc" || i.nrbc) && <HazardPanel incident={stored} />}

      {/* --- ce que la conduite a tracé sur la carte (ADR 0057) --- */}
      <IncidentTracings incidentId={i.id} />

      {/* --- la synthèse et le point de situation du PC FAR (ADR 0047) --- */}
      <IncidentPoints incidentId={i.id} />

      {/* --- ce qui en est dit au public (ADR 0055) --- */}
      <IncidentReleases incidentId={i.id} />

      {/* --- les chiffres qui décident : deux de front sur téléphone, trois ensuite, cinq sur grand écran --- */}
      <div className="flex flex-wrap items-center gap-2">
        {stored && <TollButton onClick={() => setBilan(true)} />}
        {/* À part du bilan, et seulement pour un compte militaire (ADR 0050). */}
        <MilitaryLosses losses={i.militaryLosses} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile label={t.wz_dead} value={n(dash.casualties.dead)} icon={UI_ICONS.alert} tint="danger" />
        {/* Le chiffre central suit la nature de l'incident ; les blessés d'un incident chimique s'ajoutent en complément. */}
        <StatTile
          label={m.wizard[centrale]}
          value={n(dash.casualties[centrale])}
          icon={UI_ICONS.hospitals}
          tint="amber"
          sub={centrale !== "injured" && dash.casualties.injured > 0 ? labelValue(t, t.wz_injured, n(dash.casualties.injured)) : undefined}
        />
        <StatTile label={t.wz_missing} value={n(dash.casualties.missing)} icon={UI_ICONS.users} tint="gray" />
        <StatTile label={t.det_personnel} value={n(dash.engagement.personnel)} icon={UI_ICONS.shield} tint="blue" />
        {/* La cinquième tuile finit sa rangée tant que la grille n'a pas cinq colonnes. */}
        <div className="col-span-2 grid xl:col-span-1">
          <StatTile
            label={t.idash_orders}
            value={n(dash.missions.total)}
            icon={UI_ICONS.send}
            tint="gray"
            sub={tpl(d.orders_open, { n: n(dash.missions.open) })}
          />
        </div>
      </div>

      {/* --- du terrain au lit, victime par victime : la chaîne de CETTE opération (ADR 0049) --- */}
      <CareChainPanel incidentId={i.id} />

      {/* --- la prose : le seul récit de la fiche ------------------------ */}
      {i.desc && (
        <Panel title={t.idash_situation}>
          <p dir="auto" className="max-w-[90ch] whitespace-pre-line text-sm leading-relaxed text-fg [text-align:match-parent]">{i.desc}</p>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* --- moyens engagés ------------------------------------------- */}
        <Panel
          title={t.idash_engagement}
          subtitle={tpl(d.vehicles, { amb: n(dash.engagement.ambulances), heli: n(dash.engagement.helicopteres) })}
        >
          {civil && <p className="mb-3 text-xs leading-snug text-fg-2">{m.moyens.civil_view}</p>}
          {noMeans ? (
            <EmptyState label={opens(HREF.dispatch) ? tpl(d.means_none, { screen: t.nav_dispatch }) : d.means_none_read} />
          ) : (
            <div className="flex flex-col gap-4">
              {dash.engagement.units.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{t.idash_units}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {dash.engagement.units.map((u) => (
                      <li key={u.id} className={`${ROW} flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5`}>
                        <span className="flex min-w-0 items-center gap-2">
                          <span dir="auto" className="min-w-0 truncate text-sm font-medium text-fg">{u.nom}</span>
                          {mark(unitSide(u.id))}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-fg-2">
                          {tpl(d.unit_line, { eff: n(u.eff), pct: f.pct(u.readiness) })}
                        </span>
                        <UnitChainLine chain={chains.get(u.id)} unitName={u.nom} onEmploy={i.st !== "closed" && mayEmploy(role) ? () => openCommand({ kind: "employ", incidentId: i.id, unitId: u.id }) : undefined} />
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
                          <span className="flex min-w-0 items-center gap-2">
                            <span dir="auto" className="min-w-0 truncate text-sm font-medium text-fg">{h.nom}</span>
                            {mark(hospSide(h.id))}
                          </span>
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
                              {f.pct(Math.round(h.saturation))}
                            </span>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {abris.length > 0 && (
                <section>
                  <h3 className={SUBHEAD}>{d.shelters}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {abris.map((a) => {
                      const taux = a.capacity > 0 ? Math.min(100, Math.round((100 * a.occupants) / a.capacity)) : 0;
                      return (
                        <li key={a.id} className={ROW}>
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                            <ScreenLink text="min-w-0 truncate text-sm font-medium text-fg" href={`${HREF.shelters}?abri=${encodeURIComponent(a.id)}`} dir="auto" className="min-w-0 truncate text-sm font-medium text-fg underline-offset-2 hover:underline">
                              {a.nom} <span className="font-normal text-fg-3">· {a.ville}</span>
                            </ScreenLink>
                            {mark(shelterSide(a.id))}
                            <span className="ms-auto shrink-0 text-xs tabular-nums text-fg-2">{tpl(d.shelter_line, { occ: n(a.occupants), cap: n(a.capacity) })}</span>
                          </div>
                          {a.capacity > 0 && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <ProgressBar value={taux} fill={occBarClass(taux)} />
                              <span className="shrink-0 text-[11px] tabular-nums text-fg-3">{f.pct(taux)}</span>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}
        </Panel>

        {/* --- ce que les civils voient des moyens militaires (ADR 0041) --- */}
        {mayShare && stored && <CivilSharing incident={stored} />}

        {/* --- ordres donnés ------------------------------------------- */}
        <Panel
          title={t.idash_orders}
          actions={dash.missions.total > 0 ? <Pill tone={dash.missions.open > 0 ? "amber" : "gray"} label={tpl(d.orders_open, { n: n(dash.missions.open) })} /> : undefined}
        >
          {dash.missions.latest.length === 0 ? (
            <EmptyState label={t.idash_orders_none} />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {dash.missions.latest.map((ms) => (
                <li key={ms.id} className={`${ROW} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-fg-3">{ms.id}</div>
                    <div dir="auto" className="break-words text-sm text-fg [text-align:match-parent]">{ms.label}</div>
                  </div>
                  <Pill tone={STATE_TONE[ms.state] ?? "gray"} label={stateLabel[ms.state] ?? ms.state} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* --- le fil de CETTE opération -------------------------------- */}
        <Panel title={t.idash_timeline}>
          {dash.timeline.length === 0 ? (
            <EmptyState label={t.idash_timeline_none} />
          ) : (
            <div className="flex flex-col gap-2">
              <ol id="fil-operation" className="flex flex-col">
                {timeline.map((e, k) => (
                  <li key={`${e.at ?? e.time}-${k}`} className="relative flex items-start gap-3 pb-3 last:pb-0">
                    {/* Le trait relie les événements ; la pastille garde la couleur d'état posée par le serveur. */}
                    {k < timeline.length - 1 && <span aria-hidden className="absolute bottom-0 start-[3px] top-3 w-px bg-line" />}
                    <span aria-hidden className={`relative mt-1.5 h-[7px] w-[7px] shrink-0 rounded-full ${feedDot(e.c)}`} />
                    <EventTime stack at={e.at} time={e.time} className="w-12 shrink-0 pt-px font-mono text-xs text-fg-3" />
                    <span dir="auto" className="min-w-0 flex-1 break-words text-sm leading-snug text-fg [text-align:match-parent]">{e.txt}</span>
                  </li>
                ))}
              </ol>
              {/* Un fil long montre ses premiers événements ; le bouton le déplie sur place. */}
              {dash.timeline.length > TIMELINE_CAP && (
                <button
                  type="button"
                  aria-expanded={filEntier}
                  aria-controls="fil-operation"
                  onClick={() => setFilEntier((v) => !v)}
                  className="btn-discret -ms-2 self-start px-2 text-xs max-lg:min-h-11"
                >
                  {filEntier ? d.timeline_less : tpl(d.timeline_all, { n: n(dash.timeline.length) })}
                </button>
              )}
            </div>
          )}
        </Panel>
      </div>

      {/* --- sous-incidents ------------------------------------------- */}
      {stored && (dash.subIncidents.length > 0 || (mayAddSub && i.st !== "closed")) && (
        <Panel
          title={t.si_title}
          actions={
            mayAddSub && i.st !== "closed" ? (
              <button type="button" className="btn-secondaire cible-tactile whitespace-nowrap text-sm" onClick={() => setSubFor({})}>
                <Icon path={UI_ICONS.plus} size={14} />
                {t.si_add}
              </button>
            ) : undefined
          }
        >
          {dash.subIncidents.length === 0 ? (
            <EmptyState label={t.si_none} />
          ) : (
            <ul className="grid gap-1.5 md:grid-cols-2">
              {dash.subIncidents.map((sub) => (
                <li key={sub.id}>
                  <SubIncidentCard incident={stored} sub={sub} onEdit={(s) => setSubFor({ sub: s })} onRemove={(s) => setSubFor({ sub: s, remove: true })} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {subFor && stored && <SubIncidentWindow incident={stored} {...subFor} onClose={() => setSubFor(null)} />}
      {bilan && stored && (
        <VictimsModal
          incident={stored}
          onClose={() => {
            setBilan(false);
            setRelecture((x) => x + 1);
          }}
        />
      )}
    </div>
  );
}
