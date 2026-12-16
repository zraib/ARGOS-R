"use client";

// ============================================================================
// IRIS — libérer des engagements (ADR 0032)
//
// Chaque personne rentre à son entité disponible ou au repos, chaque véhicule
// disponible ou en maintenance, et le matériel rentre au parc pour ce qu'on
// en rapporte (le reste est consommé sur l'incident, écrit au journal du
// parc). Le serveur libère tout ou rien.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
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

const KIND_TONE = { person: "blue", vehicle: "purple", stock: "amber" } as const;

export function ReleaseModal({ targets, onClose, onDone }: { targets: readonly ReleaseTarget[]; onClose: () => void; onDone?: () => void }) {
  const d = useModules().registres;
  const r = d.release;
  const t = useDict();
  const uid = useId();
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
  const fermer = () => {
    if (!busy) onClose();
  };

  const liberer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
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

  return (
    <Modal open title={targets.length === 1 ? r.title : tpl(r.title_n, { n: String(targets.length) })} onClose={fermer} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(e) => void liberer(e)} noValidate>
        <p className="text-sm leading-relaxed text-fg-2">{r.intro}</p>
        <ul className="flex max-h-[45vh] flex-col overflow-y-auto rounded-lg border border-line">
          {targets.map((x) => {
            const c = choices[x.id] ?? defaultReleaseChoice(x);
            const backs = x.kind === "person" ? PERSON_BACK : VEHICLE_BACK;
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line/60 px-3 py-2.5 last:border-b-0">
                <Pill tone={KIND_TONE[x.kind]} label={d.kind[x.kind]} size="sm" />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{x.label}</bdi></p>
                  <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                    <bdi>{[x.detail, x.incidentLabel].filter(Boolean).join(" · ")}</bdi>
                  </p>
                </div>
                {x.kind === "stock" ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label htmlFor={`${uid}-ret-${x.id}`} className="text-xs text-fg-2">{r.returned}</label>
                    <input
                      id={`${uid}-ret-${x.id}`}
                      type="number"
                      inputMode="numeric"
                      dir="ltr"
                      min={0}
                      max={x.qty}
                      className={`${FIELD} w-24 tabular-nums`}
                      value={c.returned ?? x.qty}
                      onChange={(e) => choose(x.id, { returned: Math.max(0, Math.min(x.qty, Math.floor(Number(e.target.value) || 0))) })}
                    />
                    <span className="text-xs text-fg-2">
                      {tpl(r.of_engaged, { qty: String(x.qty) })}
                      {(c.returned ?? x.qty) < x.qty && <> · {tpl(r.consumed, { n: String(x.qty - (c.returned ?? x.qty)) })}</>}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`${uid}-back-${x.id}`} className="sr-only">{`${x.kind === "person" ? r.back_person : r.back_vehicle} — ${x.label}`}</label>
                    <select id={`${uid}-back-${x.id}`} className={`${FIELD} w-auto`} value={c.back ?? "available"} onChange={(e) => choose(x.id, { back: e.target.value as ReleaseBack })}>
                      {backs.map((b) => (
                        <option key={b} value={b}>{r.back[b]}</option>
                      ))}
                    </select>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div>
          <label htmlFor={`${uid}-note`} className={LABEL}>{r.note}</label>
          <textarea
            id={`${uid}-note`}
            dir="auto"
            rows={2}
            className={`${FIELD} resize-y`}
            value={note}
            maxLength={ENGAGEMENT_LIMITS.note}
            aria-describedby={`${uid}-note-hint`}
            onChange={(e) => setNote(e.target.value)}
          />
          <p id={`${uid}-note-hint`} className={HINT}>{r.note_hint}</p>
        </div>

        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy || targets.length === 0} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {r.submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
