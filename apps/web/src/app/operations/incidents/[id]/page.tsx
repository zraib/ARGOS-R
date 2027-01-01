"use client";

// ============================================================================
// IRIS — la fiche d'UNE opération (lot V-3, ADR 0090)
//
// En tête, ce qu'elle est, où elle en est et ce qu'elle attend ; dessous, six
// parties dans l'ordre où l'on en a besoin en prenant son poste : la situation,
// les moyens, les victimes, le terrain, le journal, les documents. La partie
// ouverte est dans l'adresse (`?vue=`).
//
// LES CHIFFRES VIENNENT DE L'API. L'agrégat est calculé côté serveur, et la
// route est gardée par la portée du compte (`canSeeIncident`) : reconstruire
// ces chiffres dans le navigateur aurait été plus simple, mais n'aurait rien
// gardé du tout, il aurait suffi d'un identifiant deviné.
//
// Un 404 n'est donc PAS une erreur technique ici : l'API le rend pour une
// opération inconnue ou supprimée comme pour une opération hors périmètre, sans
// dire laquelle. Le message couvre les deux cas ; un refus du rôle (403) et un
// serveur injoignable ont chacun le leur, avec le geste qui convient.
// ============================================================================

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ClosureBanner } from "@/components/command/ClosureBanner";
import { StandingPanel } from "@/components/command/StandingList";
import { useView } from "@/components/dashboards/useView";
import { failureMessage } from "@/components/incidents/apiResult";
import { VictimsModal } from "@/components/incidents/victims/VictimsModal";
import { JournalPanel } from "@/components/journal/JournalPanel";
import { DocumentsPart } from "@/components/operations/record/DocumentsPart";
import { FieldPart } from "@/components/operations/record/FieldPart";
import { MeansPart } from "@/components/operations/record/MeansPart";
import { RecordHeader } from "@/components/operations/record/RecordHeader";
import { SituationPart } from "@/components/operations/record/SituationPart";
import { VictimsPart } from "@/components/operations/record/VictimsPart";
import { RECORD_VIEWS, type RecordView } from "@/components/operations/record/views";
import { useOperationReader } from "@/components/operations/useOperation";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-client/openapi";
import { UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useOpens } from "@/lib/useNavContext";
import type { JournalDict } from "@/lib/i18n/areas/journal.fr";

/** Agrégat servi par `GET /api/incidents/{id}/dashboard` (contrat OpenAPI). */
type Dash = components["schemas"]["IncidentDashboard"];

/** Ce qui empêche d'afficher la fiche : opération introuvable, rôle refusé, serveur en défaut. */
type Issue = "missing" | "denied" | "failed";

const TAB: Record<RecordView, Exclude<keyof JournalDict["tabs"], "label">> = { situation: "situation", moyens: "means", victimes: "victims", terrain: "field", journal: "log", documents: "documents" };
const PANEL = "fiche-operation";

/** `useSearchParams` demande une frontière de chargement : la page l'enveloppe. */
export default function IncidentPage() {
  return (
    <Suspense fallback={null}>
      <IncidentRecord />
    </Suspense>
  );
}

function IncidentRecord() {
  const { id } = useParams<{ id: string }>();
  const t = useDict();
  const m = useModules();
  const d = m.operations.incident;
  const tabs = m.journal.tabs;
  const [asked, go] = useView<RecordView>(RECORD_VIEWS, "situation");
  const opens = useOpens();
  // La fiche du magasin sert aux gestes ; les chiffres, eux, ne viennent que de
  // l'agrégat gardé par l'API.
  const stored = useArgos((s) => s.incidents.find((x) => x.id === id));
  const read = useOperationReader();
  const engagements = useArgos((s) => s.engagements);
  const logTurn = useArgos((s) => s.logTurn);

  const [dash, setDash] = useState<Dash | null>(null);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [bilan, setBilan] = useState(false);
  const [relecture, setRelecture] = useState(0);

  // L'assistant de modification se referme une fois la fiche enregistrée :
  // l'agrégat est relu à ce moment, pour que titre, bilan et gravité suivent.
  const wizOpen = useArgos((s) => s.wizOpen);
  const assistantVu = useRef(false);
  useEffect(() => {
    if (wizOpen) assistantVu.current = true;
    else if (assistantVu.current) {
      assistantVu.current = false;
      setRelecture((n) => n + 1);
    }
  }, [wizOpen]);

  // Un geste, d'ici ou d'un autre poste, change la fiche du magasin ou les ordres : l'agrégat suit.
  const orders = engagements.filter((e) => e.incidentId === id).map((e) => `${e.unitId}:${e.state}`);
  const stamp = JSON.stringify([stored?.st, stored?.sev, stored?.command, stored?.closure, stored?.nrbc, stored?.subIncidents, stored?.responders, orders, logTurn]);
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
    // Chaque empêchement a son message ; seul un serveur en défaut se réessaie.
    // Le retour vers l'accueil de la section et le registre reste offert.
    const message =
      issue === "missing" ? d.missing
      : issue === "denied" ? failureMessage(m.operations.failure, "denied", t.idash_title)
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

  if (!dash || dash.incident.id !== id) {
    return <p role="status" className="carte py-16 text-center text-sm text-fg-3">{t.idash_loading}</p>;
  }

  const incident = stored ?? dash.incident;
  // Une partie dont ce compte n'ouvrirait rien ne se propose pas.
  const views = RECORD_VIEWS.filter((v) =>
    v === "terrain" ? opens(HREF.map) || incident.type === "nrbc" || !!incident.nrbc
    : v === "documents" ? opens(HREF.briefing) || opens(HREF.releases) || opens(HREF.reports) || opens(HREF.ics)
    : true,
  );
  const view = views.includes(asked) ? asked : "situation";
  const state = stored ? read(stored) : null;
  // Le retour vers l'accueil et le registre est porté par le fil d'Ariane de la coquille.
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader incident={dash.incident} state={state} />
      {stored && <ClosureBanner incident={stored} />}
      {stored && <StandingPanel incident={stored} />}
      <Segmented
        label={tabs.label}
        controls={PANEL}
        value={view}
        onChange={(v) => go(v)}
        options={views.map((v) => ({ value: v, label: tabs[TAB[v]] }))}
      />
      <div id={PANEL} role="tabpanel" aria-labelledby={`${PANEL}-${view}`} className="min-w-0">
        {view === "situation" && <SituationPart dash={dash} stored={stored} state={state} go={go} />}
        {view === "moyens" && <MeansPart dash={dash} stored={stored} />}
        {view === "victimes" && <VictimsPart incident={dash.incident} mayOpenToll={!!stored} onToll={() => setBilan(true)} />}
        {view === "terrain" && <FieldPart incident={incident} />}
        {view === "journal" && <JournalPanel incident={incident} feed={dash.timeline} />}
        {view === "documents" && <DocumentsPart incident={incident} />}
      </div>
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
