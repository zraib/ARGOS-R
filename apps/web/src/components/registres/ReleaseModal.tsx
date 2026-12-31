"use client";

// ============================================================================
// IRIS — libérer des engagements (ADR 0032)
//
// Chaque personne rentre à son entité disponible ou au repos, chaque véhicule
// disponible ou en maintenance, et le matériel rentre au parc pour ce qu'on
// en rapporte (le reste est consommé sur l'incident, écrit au journal du
// parc). Le serveur libère tout ou rien.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Pill } from "@/components/ui/Pill";
import {
  ENGAGEMENT_LIMITS,
  PERSON_BACK,
  VEHICLE_BACK,
  defaultReleaseChoice,
  releaseBody,
  type ReleaseBack,
  type ReleaseChoice,
  type ReleaseTarget,
} from "@/lib/registres";
import { registresFailure } from "@/components/registres/RegistresParts";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";

const KIND_TONE = { person: "blue", vehicle: "purple", stock: "amber" } as const;

export function ReleaseModal({ targets, onClose, onDone }: { targets: readonly ReleaseTarget[]; onClose: () => void; onDone?: () => void }) {
  const m = useModules();
  const d = m.registres;
  const r = d.release;
  const f = m.fenetres;
  const release = useArgos((s) => s.releaseEngagements);
  const showToast = useArgos((s) => s.showToast);

  const [choices, setChoices] = useState<Record<string, ReleaseChoice>>(() => Object.fromEntries(targets.map((x) => [x.id, defaultReleaseChoice(x)])));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const choose = (id: string, c: ReleaseChoice) => {
    setChoices((all) => ({ ...all, [id]: { ...all[id], ...c } }));
    setErreur(null);
  };

  const liberer = async () => {
    if (busy || targets.length === 0) return;
    setBusy(true);
    setErreur(null);
    const res = await release(releaseBody(targets, choices, note));
    setBusy(false);
    if (!res.ok) {
      setErreur(registresFailure(res.reason, d, res.message));
      return;
    }
    showToast(targets.length === 1 ? tpl(r.done_one, { label: targets[0].label }) : tpl(r.done, { n: String(targets.length) }));
    onDone?.();
    onClose();
  };

  const places = [...new Set(targets.map((x) => x.incidentLabel).filter(Boolean))];
  return (
    <ComposerModal
      title={targets.length === 1 ? r.title : tpl(r.title_n, { n: String(targets.length) })}
      eyebrow={f.eb.release}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void liberer()}
      submitLabel={r.submit}
      busy={busy}
      error={erreur}
      blocked={targets.length === 0}
      preview={
        <ComposerSummary
          title={targets.length === 1 ? targets[0].label : tpl(r.title_n, { n: String(targets.length) })}
          facts={[
            { label: f.leaves, value: <span dir="auto">{places.length === 1 ? places[0] : String(places.length)}</span> },
            ...(["person", "vehicle", "stock"] as const).flatMap((kind) => {
              const count = targets.filter((x) => x.kind === kind).length;
              return count > 0 ? [{ label: d.kind[kind], value: String(count) }] : [];
            }),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={f.step.back} hint={r.intro} done>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {targets.map((x) => {
            const c = choices[x.id] ?? defaultReleaseChoice(x);
            const kept = c.returned ?? x.qty;
            return (
              <li key={x.id} className="flex flex-col gap-3 px-3 py-3">
                <div className="flex items-center gap-3">
                  <Pill tone={KIND_TONE[x.kind]} label={d.kind[x.kind]} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{x.label}</bdi></p>
                    <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                      <bdi>{[x.detail, x.incidentLabel].filter(Boolean).join(" · ")}</bdi>
                    </p>
                  </div>
                </div>
                {x.kind === "stock" ? (
                  <div className="sm:max-w-[280px]">
                    <Stepper label={`${r.returned} (${tpl(r.of_engaged, { qty: String(x.qty) })})`} value={kept} max={x.qty} onChange={(returned) => choose(x.id, { returned })} />
                    {kept < x.qty && <p className="mt-1.5 text-xs text-fg-2">{tpl(r.consumed, { n: String(x.qty - kept) })}</p>}
                  </div>
                ) : (
                  <ChoiceTiles<ReleaseBack>
                    label={`${x.kind === "person" ? r.back_person : r.back_vehicle} — ${x.label}`}
                    hideLabel
                    compact
                    columns="grid-cols-1 min-[420px]:grid-cols-2"
                    tiles={(x.kind === "person" ? PERSON_BACK : VEHICLE_BACK).map((v) => ({ value: v, title: r.back[v] }))}
                    value={c.back ?? "available"}
                    onChange={(back) => choose(x.id, { back })}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </ComposerStep>
      <ComposerStep index={2} last title={r.note} optional={m.console.compose.optional} done={!!note.trim()}>
        <AreaField hideLabel label={r.note} value={note} rows={2} maxLength={ENGAGEMENT_LIMITS.note} hint={r.note_hint} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}
