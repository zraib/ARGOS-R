"use client";

// ============================================================================
// IRIS — l'épreuve des moyens, posée hors de toute fiche (ADR 0107)
//
// Une question et sa lecture : une région, le bilan qui s'y ajouterait ; puis
// ce qu'il demande face à ce que la région et le pays ont de libre, où sont
// les moyens, et quelles régions peuvent renforcer. Deux quantités et leur
// différence : aucune note, aucune probabilité. Rien n'est gardé ; qui veut
// une trace inscrit le bilan comme scénario. L'adresse porte la question :
// un lien copié rouvre la même lecture, sur les moyens du moment.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { regionsOf } from "@/lib/geo";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { DashGrid, SPAN } from "@/components/dashboards/DashPanel";
import { SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { TrialTable } from "@/components/scenarios/TrialTable";
import { useScenarios } from "@/components/scenarios/useScenarios";
import { hasToll } from "@/lib/scenarios";
import { NO_TOLL, flawOf, questionOf, sameQuestion, searchOf, verdictOf, type TrialQuestion, type TrialVerdict } from "@/lib/trial";
import { NewScenarioModal } from "../../scenarios/_parts/NewScenarioModal";
import { HoldersPanel } from "./HoldersPanel";
import { QuestionPanel } from "./QuestionPanel";
import { ReinforcePanel } from "./ReinforcePanel";
import { useTrial } from "./useTrial";

const VERDICT_SIGNAL: Record<TrialVerdict, Signal> = { empty: "idle", holds: "ok", region: "warn", country: "crit" };
const VERDICT_ICON: Record<TrialVerdict, string> = { empty: UI_ICONS.info, holds: UI_ICONS.check, region: UI_ICONS.alert, country: UI_ICONS.alert };

export function TrialDesk() {
  const m = useModules();
  const d = m.simu.trial;
  const f = useFormat();
  const params = useSearchParams();
  const router = useRouter();
  const opens = useOpens();
  const provinces = useArgos((s) => s.provinces);
  const register = useArgos((s) => s.scenariosRegister);
  const registerStatus = useArgos((s) => s.scenariosStatus);
  const showToast = useArgos((s) => s.showToast);
  const { scenarios } = useScenarios();
  const regions = useMemo(() => regionsOf(provinces), [provinces]);
  const [question, setQuestion] = useState<TrialQuestion>({ region: null, toll: NO_TOLL });
  const [keeping, setKeeping] = useState(false);
  /** La question est posée : par l'adresse, par la région du compte, ou par un geste. */
  const started = useRef(false);

  // À l'ouverture, l'adresse porte la question ; sans région dans l'adresse, un compte de région part de la sienne.
  const settled = register !== null || registerStatus === "denied" || registerStatus === "error";
  useEffect(() => {
    if (started.current || regions.length === 0) return;
    const asked = questionOf(params, regions);
    if (!asked.region && !settled) return;
    started.current = true;
    const own = register?.region && regions.includes(register.region) ? register.region : null;
    setQuestion({ ...asked, region: asked.region ?? own });
  }, [params, regions, settled, register]);

  // L'adresse suit la question.
  useEffect(() => {
    if (started.current) window.history.replaceState(null, "", `${window.location.pathname}${searchOf(question)}`);
  }, [question]);

  const ask = useCallback((q: TrialQuestion) => {
    started.current = true;
    setQuestion(q);
  }, []);

  const reading = useTrial(question);
  const flaw = flawOf(question.toll);
  // Un rapport lu pour une autre région ne se montre pas sous le nom de celle-ci ; pendant une
  // relecture, celui de la question d'avant reste, estompé ; si elle échoue, il ne vaut plus rien.
  const answers = reading.report !== null && sameQuestion({ region: reading.report.region, toll: reading.report.toll }, question);
  const report = reading.report && reading.report.region === question.region && (answers || reading.status === "loading") ? reading.report : null;
  const verdict = report ? verdictOf(report) : null;
  const known = useMemo(() => scenarios.filter((s) => s.status !== "archived" && hasToll(s.toll) && !!s.place.region), [scenarios]);
  const short = report ? report.trial.lines.filter((l) => l.need > 0 && (verdict === "country" ? l.gapCountry > 0 : l.gapRegion > 0)).length : 0;
  const busy = reading.status === "loading";

  // Un compte qui ne voit pas tous les moyens ne lit pas « le pays entier » : il lit ce que lui en voit.
  const sentence =
    !report || !verdict
      ? null
      : tpl({ empty: d.verdict_empty, holds: d.verdict_holds, region: d.verdict_region, country: report.partial ? d.verdict_partial : d.verdict_country }[verdict], { region: report.region, n: f.n(short) });

  return (
    <>
      <DashGrid>
        <QuestionPanel
          question={question}
          regions={regions}
          known={known}
          onAsk={ask}
          onKeep={register?.canCreate ? () => setKeeping(true) : undefined}
          // La question reste en vue pendant qu'on lit sa réponse.
          className={`${SPAN.third} lg:sticky lg:top-0 lg:row-span-2 lg:self-start`}
        />

        <Panel
          title={d.result}
          className={SPAN.wide}
          actions={
            question.region && !flaw ? (
              <>
                {reading.at && <span className="text-xs tabular-nums text-fg-3">{tpl(d.read_at, { t: f.time(reading.at) })}</span>}
                <button type="button" className="btn-discret text-sm" onClick={reading.refresh} disabled={busy} aria-busy={busy}>
                  <Icon path={UI_ICONS.refresh} size={14} className={busy ? "animate-spin motion-reduce:animate-none" : ""} />
                  {d.refresh}
                </button>
              </>
            ) : undefined
          }
        >
          {!question.region ? (
            <p className="text-[13px] leading-snug text-fg-2">{d.start}</p>
          ) : flaw ? (
            <p role="alert" className="text-[13px] leading-snug text-red-700 dark:text-danger-400">{d.flaw_urgent}</p>
          ) : !report ? (
            reading.status === "denied" || reading.status === "invalid" || reading.status === "error" ? (
              <div role="alert" className="flex flex-wrap items-center gap-3">
                <Icon path={UI_ICONS.alert} size={18} className="shrink-0 text-red-700 dark:text-danger-400" />
                <p className="min-w-0 flex-1 basis-56 text-[13px] text-fg">{reading.message ?? { denied: d.err_denied, invalid: d.err_invalid, error: d.err_network }[reading.status]}</p>
                {reading.status === "error" && (
                  <button type="button" className="btn-secondaire text-sm" onClick={reading.refresh}>
                    <Icon path={UI_ICONS.refresh} size={14} />
                    {d.retry}
                  </button>
                )}
              </div>
            ) : (
              <p role="status" className="text-[13px] leading-snug text-fg-3">{d.reading}</p>
            )
          ) : (
            <div className={`flex flex-col gap-3 transition-opacity motion-reduce:transition-none ${busy ? "opacity-60" : ""}`} aria-busy={busy}>
              <p role="status" className={`flex items-start gap-2 text-sm font-medium leading-snug ${verdict === "empty" ? "text-fg-2" : SIGNAL_TEXT[VERDICT_SIGNAL[verdict!]]}`}>
                <Icon path={VERDICT_ICON[verdict!]} size={16} className="mt-0.5 shrink-0" aria-hidden />
                <span>{sentence}</span>
              </p>
              <TrialTable trial={report.trial} region={report.region} hasToll conclusion={false} />
              {report.partial && <p className="text-xs leading-snug text-fg-2">{d.partial}</p>}
              {reading.status === "error" && <p role="alert" className="text-xs leading-snug text-red-700 dark:text-danger-400">{d.err_stale}</p>}
              <p className="text-xs leading-snug text-fg-3">
                {d.result_hint}{" "}
                <ScreenLink href={HREF.scenarios} className="underline underline-offset-2 hover:text-fg">
                  {d.to_register}
                </ScreenLink>
              </p>
            </div>
          )}
        </Panel>

        <HoldersPanel report={report} className={SPAN.third} />
        <ReinforcePanel report={report} className={SPAN.third} />
      </DashGrid>

      {keeping && question.region && (
        <NewScenarioModal
          start={{ region: question.region, toll: { ...question.toll } }}
          onClose={() => setKeeping(false)}
          onCreated={(id) => {
            showToast(m.simu.scen.created);
            const sheet = `${HREF.scenarios}?scenario=${encodeURIComponent(id)}`;
            if (opens(sheet)) router.push(sheet);
          }}
        />
      )}
    </>
  );
}
