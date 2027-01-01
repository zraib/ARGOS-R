"use client";

import { useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, SideMark } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { TracingSymbol } from "@/components/tracings/TracingSymbol";
import { useTracingWords } from "@/components/tracings/useTracingWords";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { unitsNamedOn } from "@/lib/engagements";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { nearestIncident } from "@/lib/posts";
import { sideOfUnit } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import { RULES_OF, TRACING_LIMITS, anchorOf, draftMeasure, draftShape, heldByUnit, obstaclesOf, shapeBody, type TracingDraft, type TracingRule, type TracingView } from "@/lib/tracings";
import { useAccountSide } from "@/lib/useAccountSide";

type Props = { onClose: () => void; onSaved?: (t: TracingView) => void } & ({ draft: TracingDraft; tracing?: undefined } | { tracing: TracingView; draft?: undefined });

/** Ce qu'un tracé dit : qui passe, son nom, l'opération, l'unité qui le tient. Sa forme se fait sur la carte. */
export function TracingComposer({ draft, tracing, onClose, onSaved }: Props) {
  const c = useModules().traces;
  const k = c.compose;
  const w = useTracingWords();
  const uid = useId();
  const failure = useCommandFailure();
  const civil = useAccountSide() === "civil";
  const board = useArgos((s) => s.tracingsBoard);
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const act = useArgos((s) => s.tracingAct);
  const showToast = useArgos((s) => s.showToast);

  const kind = tracing?.kind ?? draft!.kind;
  const open = incidents.filter((i) => board?.drawsFor.includes(i.id));
  const [incidentId, setIncidentId] = useState(() => {
    if (tracing) return tracing.incidentId;
    if (draft!.incidentId && board?.drawsFor.includes(draft!.incidentId)) return draft!.incidentId;
    return nearestIncident(anchorOf(draftShape(draft!)), open)?.id ?? "";
  });
  const [rule, setRule] = useState<TracingRule>(tracing?.rule ?? RULES_OF[kind][0]);
  const [name, setName] = useState(tracing?.name ?? draft?.name ?? "");
  const [unitId, setUnitId] = useState(tracing?.unit?.id ?? "");
  const [note, setNote] = useState(tracing?.note ?? "");
  const [when, setWhen] = useState<"planned" | "active">("planned");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const incident = incidents.find((i) => i.id === incidentId);
  const engaged = units.filter((u) => incident && unitsNamedOn(incident).includes(u.id));
  const unit = engaged.find((u) => u.id === unitId);
  const said = name.trim().replace(/\s+/g, " ");
  const words = note.trim();
  const same = !!tracing && said === tracing.name && rule === tracing.rule && words === (tracing.note ?? "") && unitId === (tracing.unit?.id ?? "");
  const shape = tracing ?? draftShape(draft!);
  const cut = kind === "route" ? obstaclesOf({ ...shape, rule, id: tracing?.id }, board?.tracings ?? []) : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = tracing
      ? await act(() => api.editTracing(tracing.id, { rule, name: said, note: words, ...(heldByUnit(kind) && unitId !== (tracing.unit?.id ?? "") ? { unitId } : {}) }))
      : await act(() =>
          api.drawTracing({ incidentId, kind, rule, name: said, ...shapeBody(draft!), ...(words ? { note: words } : {}), ...(unit && heldByUnit(kind) ? { unitId: unit.id } : {}), active: when === "active" }),
        );
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(tpl(tracing ? c.done.saved : c.done[when], { name: res.data.name }));
    onClose();
    onSaved?.(res.data);
  };

  return (
    <ComposerModal
      title={tracing ? k.title_edit[kind] : k.title_new[kind]}
      eyebrow={k.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={tracing ? k.submit_edit : k.submit_new}
      busy={busy}
      error={error}
      blocked={same}
      checks={[
        { key: "name", label: k.name, ok: said !== "" },
        { key: "incident", label: k.incident, ok: incidentId !== "" },
      ]}
      preview={
        <ComposerSummary
          code={incidentId || undefined}
          title={
            <span className="flex items-center gap-2">
              <TracingSymbol kind={kind} rule={rule} state={tracing?.state ?? when} />
              <bdi className="min-w-0">{said || "—"}</bdi>
            </span>
          }
          facts={[
            { label: k.rule, value: w.rule(kind, rule) },
            ...(w.measure(tracing ?? draftMeasure(draft!)) ? [{ label: kind === "route" ? c.draw.length : c.draw.surface, value: w.measure(tracing ?? draftMeasure(draft!)) }] : []),
            ...(heldByUnit(kind) ? [{ label: c.card.holder, value: unit?.nom ?? c.card.holder_none }] : []),
            { label: k.when, value: c.states[tracing?.state ?? when] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={k.step_rule} done>
        <ChoiceTiles<TracingRule>
          label={k.rule}
          hideLabel
          compact
          columns={RULES_OF[kind].length === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-3"}
          value={rule}
          onChange={setRule}
          tiles={RULES_OF[kind].map((r) => ({ value: r, title: w.rule(kind, r), sub: w.hint(kind, r) }))}
        />
        {cut.length > 0 && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] leading-snug text-amber-800 dark:text-amber-400">
            <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
            {tpl(k.crosses, { names: w.names(cut) })}
          </p>
        )}
      </ComposerStep>
      <ComposerStep index={2} title={k.step_name} done={said !== "" && incidentId !== ""}>
        <div>
          <label htmlFor={`${uid}-name`} className={COMPOSE_LABEL}>{k.name}</label>
          <input id={`${uid}-name`} dir="auto" className={COMPOSE_INPUT} maxLength={TRACING_LIMITS.name} placeholder={k.name_ph[kind]} value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        </div>
        {!tracing && (
          <div>
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{k.incident}</label>
            {open.length === 0 ? (
              <p role="alert" className="text-[13px] text-red-700 dark:text-danger-400">{k.no_incident}</p>
            ) : (
              <select
                id={`${uid}-inc`}
                className={COMPOSE_INPUT}
                value={incidentId}
                onChange={(e) => {
                  setIncidentId(e.target.value);
                  setUnitId("");
                }}
              >
                {open.map((i) => (
                  <option key={i.id} value={i.id}>{i.id} · {i.titre}</option>
                ))}
              </select>
            )}
          </div>
        )}
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{k.note}</label>
          <textarea id={`${uid}-note`} dir="auto" rows={2} className={COMPOSE_INPUT} maxLength={TRACING_LIMITS.note} placeholder={k.note_ph} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ComposerStep>
      {heldByUnit(kind) && (
        <ComposerStep index={3} last={!!tracing} title={k.step_who} hint={k.step_who_hint} done={unit !== undefined}>
          {engaged.length === 0 ? (
            <p className="text-[13px] text-fg-3">{civil ? k.no_units_civil : k.no_units}</p>
          ) : (
            <div role="radiogroup" aria-label={k.step_who} className="flex flex-wrap gap-2">
              {[undefined, ...engaged].map((u) => {
                const on = (u?.id ?? "") === unitId;
                return (
                  <button
                    key={u?.id ?? "-"}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setUnitId(u?.id ?? "")}
                    className={`flex min-h-[36px] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold transition-colors max-lg:min-h-[44px] ${on ? "border-sec bg-sec/10 text-sec" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"}`}
                  >
                    {u ? <bdi>{u.nom}</bdi> : k.nobody}
                    {u && <SideMark side={sideOfUnit(u)} />}
                  </button>
                );
              })}
            </div>
          )}
        </ComposerStep>
      )}
      {!tracing && (
        <ComposerStep index={heldByUnit(kind) ? 4 : 3} last title={k.step_when} done>
          <ChoiceTiles<"planned" | "active">
            label={k.when}
            hideLabel
            compact
            columns="grid-cols-1 sm:grid-cols-2"
            value={when}
            onChange={setWhen}
            tiles={[
              { value: "planned", title: k.planned, sub: k.planned_hint },
              { value: "active", title: k.active, sub: k.active_hint },
            ]}
          />
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
