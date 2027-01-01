"use client";

// ============================================================================
// IRIS — une fiche du relevé : ce qu'on a constaté, ce que ça appelle
//
// La fiche est relue dans le magasin à chaque rendu : une réévaluation faite
// sur un autre poste s'y voit aussitôt. Une fiche retirée ailleurs ferme la
// fenêtre. Ses gestes vont jusqu'au bout : reloger ceux qui sont dehors,
// isoler le bâtiment ou barrer la route, commander le travail, réévaluer.
// ============================================================================

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { OrderComposer } from "@/components/bons/OrderComposer";
import { STATUS_TONE } from "@/components/bons/tones";
import { useReadsOrders } from "@/components/bons/useOrders";
import { ComposerModal, ComposerStep, ComposerSummary, RecordAction, RecordModal, RecordSection } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { arrivalsFrom, toRehouse, trendOf, workOn, type ArrivalView, type DamageAssessment, type DamageEvaluation } from "@/lib/damage";
import { isActiveIncident } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF, incidentHref, orderHref } from "@/lib/nav";
import { useArgos, useModules } from "@/lib/store";
import { isLate } from "@/lib/workorders";
import { useOpens } from "@/lib/useNavContext";
import { DamageComposer } from "./DamageComposer";
import { EvaluationFields, EvaluationNote, draftReady, evaluationBody, useEvaluationFacts, type EvaluationDraft } from "./EvaluationFields";
import { FollowUps } from "./FollowUps";
import { Rehousing, SendToShelter } from "./SendToShelter";
import { useDamage, useMayRepair, type DamageWindow } from "./useDamage";
import { GRADE_TONE, STATE_TONE, useDamageWords } from "./words";

const NONE: ArrivalView[] = [];

/** La fiche, ou l'une de ses fenêtres. `start` ouvre celle-ci d'abord, et se referme avec elle. */
export function DamageRecord({ id, start, onClose }: { id: string; start?: DamageWindow["mode"]; onClose: () => void }) {
  const board = useArgos((s) => s.damageBoard);
  const d = board?.assessments.find((x) => x.id === id);
  const [mode, setMode] = useState<DamageWindow["mode"] | null>(start ?? null);
  useEffect(() => {
    if (board && !d) onClose();
  }, [board, d, onClose]);
  if (!d) return null;
  const back = start ? onClose : () => setMode(null);
  if (mode === "correct") return <DamageComposer record={d} onClose={back} />;
  if (mode === "reassess") return <Reassess d={d} onClose={back} />;
  if (mode === "remove") return <Remove d={d} onClose={back} onRemoved={onClose} />;
  if (mode === "repair") return <Repair d={d} onClose={back} />;
  if (mode === "send" && d.incidentId) return <SendToShelter damage={{ ...d, incidentId: d.incidentId }} onClose={back} />;
  return <Reading d={d} onMode={setMode} onClose={onClose} />;
}

function Reading({ d, onMode, onClose }: { d: DamageAssessment; onMode: (m: DamageWindow["mode"]) => void; onClose: () => void }) {
  const m = useModules();
  const w = useDamageWords();
  const { c } = w;
  const fmt = useFormat();
  const facts = useEvaluationFacts();
  const router = useRouter();
  const opens = useOpens();
  const board = useArgos((s) => s.damageBoard);
  const select = useArgos((s) => s.select);
  const incident = useArgos((s) => s.incidents.find((i) => i.id === d.incidentId));
  const { todo, arrivals } = useDamage(d.incidentId ?? null);
  const mine = todo.filter((f) => f.damage.id === d.id);
  const trend = trendOf(d);
  const mayRepair = useMayRepair();
  const older = [...d.history].reverse();

  const seeOnMap = () => {
    select("damage", d.id);
    onClose();
    router.push(HREF.map);
  };
  return (
    <RecordModal
      title={d.building}
      eyebrow={m.fenetres.eb.damage}
      onClose={onClose}
      summary={
        <ComposerSummary
          code={d.id}
          title={d.building}
          facts={[
            { label: c.operation, value: incident && opens(incidentHref(incident.id)) ? <button type="button" className="text-end underline decoration-line underline-offset-4 hover:decoration-current" onClick={() => router.push(incidentHref(incident.id))}><bdi>{`${incident.id} · ${incident.titre}`}</bdi></button> : <bdi>{d.incidentId ?? c.no_operation}</bdi> },
            { label: c.kind_label, value: c.kinds[d.kind] },
            { label: c.zone_label, value: <bdi>{d.zone}</bdi> },
            ...facts(d.kind, d),
            { label: c.col_when, value: fmt.dayTime(d.at) },
          ]}
        />
      }
      actions={
        <>
          {board?.canReassess && <RecordAction tone="main" icon={UI_ICONS.edit} label={c.reassess} onClick={() => onMode("reassess")} />}
          {mayRepair && incident && isActiveIncident(incident) && d.habitability !== "ok" && workOn(d) === "none" && !mine.some((f) => f.kind === "repair") && <RecordAction icon={NAV_ICONS.dis} label={c.todo.act.repair} onClick={() => onMode("repair")} />}
          {d.ll && opens(HREF.map) && <RecordAction icon={NAV_ICONS.map} label={c.see_map} onClick={seeOnMap} />}
          {board?.canReassess && <RecordAction icon={UI_ICONS.pin} label={c.correct} onClick={() => onMode("correct")} />}
          {board?.canDelete && <RecordAction tone="danger" icon={UI_ICONS.trash} label={c.remove} onClick={() => onMode("remove")} />}
        </>
      }
    >
      {mine.length > 0 && (
        <RecordSection title={c.todo.title}>
          <div className="rounded-xl border border-line"><FollowUps todo={mine} onWindow={(x) => onMode(x.mode)} /></div>
        </RecordSection>
      )}
      {(arrivalsFrom(arrivals, d.id).length > 0 || (d.displaced > 0 && !mine.some((f) => f.kind === "rehouse"))) && (
        <RecordSection title={c.housing.title}>
          <Rehousing damage={d} />
        </RecordSection>
      )}
      {d.repair && (
        <RecordSection title={c.work.title}>
          <Work repair={d.repair} />
        </RecordSection>
      )}
      <RecordSection title={c.current} side={trend && <span className={trend === "worse" ? "font-medium text-red-700 dark:text-danger-400" : ""}>{c[`trend_${trend}`]}</span>}>
        <Evaluation d={d} e={d} />
      </RecordSection>
      {older.length > 0 && (
        <RecordSection title={c.history}>
          <ol className="flex flex-col">
            {older.map((e) => (
              <li key={`${e.at}-${e.assessor}`} className="border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
                <Evaluation d={d} e={e} />
              </li>
            ))}
          </ol>
        </RecordSection>
      )}
    </RecordModal>
  );
}

/** Le travail donné pour ce lieu : où il en est, qui le fait, pour quand. */
function Work({ repair }: { repair: NonNullable<DamageAssessment["repair"]> }) {
  const m = useModules();
  const w = m.conduite.damage.work;
  const fmt = useFormat();
  const unit = useArgos((s) => s.units.find((u) => u.id === repair.unitId)?.nom);
  const reads = useReadsOrders();
  const late = isLate({ sla: repair.due, status: repair.status });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Pill tone={STATUS_TONE[repair.status].tone} label={m.bons.status[repair.status]} />
      <p className="min-w-0 flex-1 basis-48 text-[13px] leading-snug text-fg">
        {unit && <bdi className="block font-medium">{unit}</bdi>}
        <span className={late ? "font-semibold text-red-700 dark:text-danger-400" : "text-fg-2"}>
          {repair.status === "verified" ? tpl(w.done, { when: fmt.when(repair.at) }) : late ? tpl(m.bons.late_since, { when: fmt.when(repair.due) }) : tpl(w.due, { when: fmt.when(repair.due) })}
        </span>
      </p>
      {reads && (
        <ScreenLink href={orderHref(repair.id)} className="btn-secondaire cible-tactile whitespace-nowrap text-xs">{w.open}</ScreenLink>
      )}
    </div>
  );
}

function Repair({ d, onClose }: { d: DamageAssessment; onClose: () => void }) {
  const showToast = useArgos((s) => s.showToast);
  const loadDamage = useArgos((s) => s.loadDamage);
  return (
    <OrderComposer
      damage={d}
      onClose={onClose}
      onSaved={(said) => {
        void loadDamage();
        showToast(said);
        onClose();
      }}
    />
  );
}

function Reassess({ d, onClose }: { d: DamageAssessment; onClose: () => void }) {
  const m = useModules();
  const w = useDamageWords();
  const { c } = w;
  const facts = useEvaluationFacts();
  const arrivals = useArgos((s) => s.arrivalsBoard?.arrivals) ?? NONE;
  const reassess = useArgos((s) => s.reassessDamage);
  const showToast = useArgos((s) => s.showToast);
  // Ceux qu'on a déjà orientés ne sont plus dehors : le nouveau constat part de ceux qui restent.
  const from = { grade: d.grade, habitability: d.habitability, displaced: toRehouse(d, arrivals) };
  const [draft, setDraft] = useState<EvaluationDraft>({ ...from, note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (busy || !draftReady(draft)) return;
    setBusy(true);
    setError(null);
    const r = await reassess(d.id, evaluationBody(d.kind, draft));
    setBusy(false);
    if (!r.ok) return setError(w.failure(r));
    showToast(c.reassessed);
    onClose();
  };
  return (
    <ComposerModal
      title={`${c.reassess} : ${d.building}`}
      eyebrow={m.fenetres.eb.damage}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit_reassess}
      busy={busy}
      error={error}
      checks={[{ key: "grade", label: m.fenetres.ck.evaluated, ok: draftReady(draft) }]}
      preview={<ComposerSummary code={d.id} title={d.building} facts={[{ label: c.zone_label, value: <bdi>{d.zone}</bdi> }, ...facts(d.kind, draft, from)]} />}
    >
      <ComposerStep index={1} title={m.fenetres.step.evaluation} hint={c.reassess_hint} done={draftReady(draft)}>
        <EvaluationFields kind={d.kind} value={draft} onChange={setDraft} />
      </ComposerStep>
      <ComposerStep index={2} last title={m.fenetres.step.observation} optional={m.console.compose.optional} done={!!draft.note.trim()}>
        <EvaluationNote value={draft} onChange={setDraft} />
      </ComposerStep>
    </ComposerModal>
  );
}

function Remove({ d, onClose, onRemoved }: { d: DamageAssessment; onClose: () => void; onRemoved: () => void }) {
  const m = useModules();
  const w = useDamageWords();
  const { c } = w;
  const facts = useEvaluationFacts();
  const remove = useArgos((s) => s.deleteDamage);
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await remove(d.id);
    setBusy(false);
    if (!r.ok) return setError(w.failure(r));
    showToast(c.removed);
    onRemoved();
  };
  return (
    <ComposerModal
      danger
      size="lg"
      title={`${c.remove} : ${d.id}`}
      eyebrow={m.fenetres.eb.damage}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.remove_yes}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error}
      preview={<ComposerSummary code={d.id} title={d.building} facts={[{ label: c.zone_label, value: <bdi>{d.zone}</bdi> }, ...facts(d.kind, d)]} />}
    >
      <ComposerStep index={1} last title={c.remove} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{tpl(c.remove_confirm, { id: d.id })}</p>
      </ComposerStep>
    </ComposerModal>
  );
}

/** Une évaluation : grade, état, personnes, observation, qui et quand. */
function Evaluation({ d, e }: { d: DamageAssessment; e: DamageEvaluation }) {
  const w = useDamageWords();
  const fmt = useFormat();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pill tone={STATE_TONE[e.habitability]} label={w.state(d.kind, e.habitability)} />
        <Pill tone={GRADE_TONE[e.grade]} label={w.grade(e.grade)} />
        {e.displaced > 0 && <span className="text-xs text-fg-2">{e.displaced === 1 ? w.c.housing.left_one : tpl(w.c.housing.left, { n: fmt.n(e.displaced) })}</span>}
      </div>
      {e.note && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-snug text-fg [text-align:match-parent]">{e.note}</p>}
      <p className="text-xs text-fg-2"><span dir="auto">{tpl(w.c.by_at, { name: e.assessorName || e.assessor, when: fmt.dayTime(e.at) })}</span></p>
    </div>
  );
}
