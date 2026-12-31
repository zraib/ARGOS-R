"use client";

// ============================================================================
// IRIS — trouver un lit : les établissements, le plus indiqué d'abord
//
// Le serveur classe (service nécessaire, militaire, rattachement, réanimation,
// distance) et dit de chacun ce qui a compté ; l'équipe choisit. Là où un
// responsable répond dans IRIS, on demande et le départ attend son accord ;
// ailleurs, le lit est réservé tout de suite sur la dernière déclaration.
// ============================================================================

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, SideMark } from "@/components/console";
import { SIGNAL_TEXT, type Signal } from "@/components/console/signal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { placeKey, type BedOption, type TriageVictim } from "@/lib/triage";
import { Category } from "./Category";
import { useTriageGesture } from "./useTriageGesture";
import { useSpecialtyLabel } from "./VictimFields";

/** Ce qu'on compare d'un coup d'œil ; les suivants s'ouvrent à la demande. */
const FIRST = 5;
const SPEC_SIGNAL: Record<NonNullable<BedOption["specialty"]>, Signal> = { yes: "ok", no: "warn", unknown: "idle" };
const keyOf = (o: Pick<BedOption, "kind" | "id">) => placeKey(o as Parameters<typeof placeKey>[0]);

export function BedModal({ victim: v, onClose }: { victim: TriageVictim; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const specialtyLabel = useSpecialtyLabel();
  const ask = useArgos((s) => s.askBed);
  const { busy, error, setError, play } = useTriageGesture();
  const [options, setOptions] = useState<BedOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [chosen, setChosen] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .getTriageBeds(v.id)
      .then((res) => {
        if (!alive) return;
        if (!res.data) return setFailed(true);
        setOptions(res.data);
        // Le plus indiqué est proposé ; jamais un établissement qui a déjà refusé.
        const best = res.data.find((o) => o.refused === undefined);
        if (best) setChosen(keyOf(best));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [v.id]);

  const site = options?.find((o) => keyOf(o) === chosen);
  const best = options?.find((o) => o.refused === undefined);
  const shown = (options ?? []).filter((o, i) => all || i < FIRST || keyOf(o) === chosen);

  const submit = async () => {
    if (!site) return;
    const words = tpl(site.answers ? e.bed_asked_done : e.bed_booked_done, { site: site.nom, tag: v.tag });
    if (await play(() => ask(v.id, { kind: site.kind, id: site.id }), words)) onClose();
  };

  return (
    <ComposerModal
      title={tpl(e.bed_title, { tag: v.tag })}
      eyebrow={e.bed_eyebrow}
      submitLabel={site && !site.answers ? e.bed_book : e.bed_ask}
      submitIcon={UI_ICONS.beds}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      checks={[{ key: "site", label: e.check_site, ok: !!site }]}
      previewHint={site ? (site.answers ? e.bed_answers : e.bed_auto) : undefined}
      preview={
        <ComposerSummary
          code={v.id}
          title={<span dir="ltr" className="font-mono">{v.tag}</span>}
          marks={
            <>
              <Category color={v.color} meaning={false} />
              {v.military && <SideMark side="military" />}
            </>
          }
          facts={[
            { label: e.from, value: <span dir="auto">{v.stage === "hospital" ? v.destination : v.pointName}</span> },
            { label: e.to, value: <span dir="auto">{site?.nom ?? "—"}</span> },
            { label: e.need, value: specialtyLabel(v.specialty) || e.specialty_none },
          ]}
        />
      }
    >
      <ComposerStep index={1} last title={e.bed_step} hint={e.bed_step_hint} done={!!site}>
        {failed ? (
          <p className="text-[13px] text-red-700 dark:text-danger-400">{c.err_network}</p>
        ) : options === null ? (
          <p className="text-[13px] text-fg-3" aria-live="polite">{e.bed_loading}</p>
        ) : options.length === 0 ? (
          <p className="text-[13px] text-fg-2">{e.bed_empty}</p>
        ) : (
          <>
            <Sites
              options={shown}
              best={best && keyOf(best)}
              chosen={chosen}
              onChange={(key) => {
                setChosen(key);
                setError(null);
              }}
            />
            {!all && options.length > shown.length && (
              <button type="button" className="btn-discret self-start text-[13px] max-lg:min-h-[44px]" onClick={() => setAll(true)}>
                {tpl(e.bed_more, { n: options.length - shown.length })}
              </button>
            )}
          </>
        )}
      </ComposerStep>
    </ComposerModal>
  );
}

function Sites({ options, best, chosen, onChange }: { options: readonly BedOption[]; best?: string; chosen: string; onChange: (key: string) => void }) {
  const e = useModules().evacuation;
  const ref = useRef<HTMLUListElement>(null);
  const { n } = useFormat();
  const keys = options.map(keyOf);
  const focusable = keys.includes(chosen) ? chosen : keys[0];

  const onKey = (ev: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    const next = keys[(keys.indexOf(focusable) + step + keys.length) % keys.length];
    onChange(next);
    ref.current?.querySelector<HTMLButtonElement>(`[data-site="${next}"]`)?.focus();
  };

  return (
    <ul ref={ref} role="radiogroup" aria-label={e.bed_step} className="flex flex-col gap-2" onKeyDown={onKey}>
      {options.map((o) => {
        const key = keyOf(o);
        const on = key === chosen;
        return (
          <li key={key} role="none">
            <button
              type="button"
              role="radio"
              aria-checked={on}
              data-site={key}
              tabIndex={key === focusable ? 0 : -1}
              onClick={() => onChange(key)}
              className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 rounded-xl border p-3 text-start transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--focus))] ${
                on ? "border-sec bg-sec/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--sec))]" : "border-line bg-surface-2/50 hover:border-line-strong hover:bg-surface-2"
              }`}
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <SideMark side={o.military ? "military" : "civil"} size="xs" />
                  {key === best && <Pill tone="gold" label={e.bed_best} size="sm" />}
                  {o.attached && <Pill tone="blue" label={e.bed_attached} size="sm" />}
                </span>
                <span dir="auto" className="mt-1 block text-[13px] font-semibold leading-snug text-fg">{o.nom}</span>
                <span className="block text-xs text-fg-3">
                  <bdi>{o.ville}</bdi>
                </span>
              </span>
              <span className="flex flex-col items-end gap-0.5 text-end text-xs tabular-nums text-fg-2">
                <span className="text-[13px] font-semibold text-fg">{tpl(e.bed_free, { n: n(o.free) })}</span>
                {o.icuFree !== null && <span>{tpl(e.bed_icu, { n: n(o.icuFree) })}</span>}
                {o.km !== null && <span>{tpl(e.bed_km, { n: n(Math.round(o.km)) })}</span>}
              </span>
              {(o.specialty || o.refused !== undefined) && (
                <span className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  {o.specialty && (
                    <span className={`inline-flex items-center gap-1 font-medium ${SIGNAL_TEXT[SPEC_SIGNAL[o.specialty]]}`}>
                      <Icon path={o.specialty === "yes" ? UI_ICONS.check : UI_ICONS.alert} size={12} />
                      {e.bed_spec[o.specialty]}
                    </span>
                  )}
                  {o.refused !== undefined && <span dir="auto" className="text-red-700 dark:text-danger-400">{tpl(e.bed_refused, { reason: o.refused })}</span>}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
