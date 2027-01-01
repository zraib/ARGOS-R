"use client";

// ============================================================================
// IRIS — orienter un groupe vers un abri (ADR 0092, 0094)
//
// Ceux qu'un bâtiment laisse dehors, ou ceux pour qui on demande des places. On
// dit combien et où. L'abri est prévenu et garde les places ; il inscrira les
// familles à leur arrivée. Un groupe trop grand se partage.
// ============================================================================

import { useMemo, useState, type ReactNode } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, FieldNote, SideMark, Stepper } from "@/components/console";
import { sheltersFor, type ArrivalView } from "@/lib/damage";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { sideOfShelter } from "@/lib/sides";
import { useArgos } from "@/lib/store";
import { useDamageWords } from "./words";

const NONE: ArrivalView[] = [];
const SHOWN = 5;
/** Personnes qu'on oriente au plus en une fois (serveur). */
const MOST = 5000;

/** Qui on oriente : d'où ils viennent, et combien ils sont quand on le sait. */
export interface Homeless {
  code: string;
  /** Le bandeau de la fenêtre : d'où l'on vient. */
  eyebrow: string;
  title: string;
  zone: string;
  /** D'où ils partent, tel que l'abri le lira. */
  from: string;
  incidentId: string;
  damageId?: string;
  at?: [number, number];
  people: number;
  /** On ne peut pas en orienter plus : le reste a déjà un abri. */
  atMost?: boolean;
}

export function ShelterComposer({ group: d, shelter, onSent, lacking, onClose }: { group: Homeless; /** L'abri choisi sur l'écran d'où l'on vient. */ shelter?: string; /** Les places sont gardées : ce que l'écran en fait. */ onSent?: (shelterName: string, people: number) => void; /** Ce qu'on propose quand aucun abri n'a la place pour tous. */ lacking?: (people: number) => ReactNode; onClose: () => void }) {
  const w = useDamageWords();
  const s = w.c.send;
  const { n } = useFormat();
  const shelters = useArgos((x) => x.shelters);
  const arrivals = useArgos((x) => x.arrivalsBoard?.arrivals) ?? NONE;
  const announce = useArgos((x) => x.announceArrival);
  const showToast = useArgos((x) => x.showToast);

  const left = d.people;
  const [people, setPeople] = useState(Math.max(1, left));
  const [picked, setPicked] = useState<string | null>(shelter ?? null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const places = useMemo(() => sheltersFor(shelters, arrivals, d.incidentId, d.at), [shelters, arrivals, d.incidentId, d.at]);
  // Le premier qui a la place pour tous ; à défaut, le premier tout court.
  const shelterId = picked ?? (places.find((x) => x.free >= people) ?? places[0])?.shelter.id;
  const chosen = places.find((x) => x.shelter.id === shelterId);
  const lack = chosen ? Math.max(0, people - chosen.free) : 0;
  const shown = all || places.length === SHOWN + 1 ? places : places.filter((x, i) => i < SHOWN || x.shelter.id === shelterId);
  const free = (v: number) => (v === 1 ? s.free_one : tpl(s.free, { n: n(v) }));

  const submit = async () => {
    if (!chosen || lack > 0) return;
    setBusy(true);
    setError(null);
    const r = await announce({ shelterId: chosen.shelter.id, incidentId: d.incidentId, ...(d.damageId ? { damageId: d.damageId } : {}), from: d.from, people });
    setBusy(false);
    if (!r.ok) return setError(w.failure(r));
    showToast(tpl(s.done, { name: chosen.shelter.nom, n: n(people) }));
    onSent?.(chosen.shelter.nom, people);
    onClose();
  };

  return (
    <ComposerModal
      title={`${s.title} : ${d.title}`}
      eyebrow={d.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={s.submit}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      checks={[
        { key: "shelter", label: s.step_shelter, ok: !!chosen },
        { key: "room", label: s.room, ok: !!chosen && lack === 0 },
      ]}
      preview={
        <ComposerSummary
          code={d.code}
          title={d.title}
          facts={[
            { label: w.c.zone_label, value: <bdi>{d.zone}</bdi> },
            { label: s.people, value: n(people) },
            { label: s.fact_shelter, value: <bdi>{chosen?.shelter.nom ?? "—"}</bdi> },
            ...(chosen ? [{ label: s.fact_places, value: n(Math.max(0, chosen.free - people)), signal: lack > 0 ? ("crit" as const) : undefined }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={s.step_people} hint={!d.atMost ? undefined : left === 1 ? w.c.housing.left_one : tpl(s.step_people_hint, { n: n(left) })} done={people > 0}>
        <div className="max-w-xs">
          <Stepper label={s.people} hideLabel value={people} min={1} max={d.atMost ? Math.max(1, left) : MOST} onChange={setPeople} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} last title={s.step_shelter} hint={s.step_shelter_hint} done={!!chosen && lack === 0}>
        {places.length === 0 ? (
          <p className="text-[13px] text-fg-2">{s.none}</p>
        ) : (
          <div role="radiogroup" aria-label={s.step_shelter} className="overflow-hidden rounded-xl border border-line">
            {shown.map((x) => {
              const on = x.shelter.id === shelterId;
              return (
                <label key={x.shelter.id} className={`flex min-h-[56px] cursor-pointer items-center gap-3 border-b border-line px-3 py-2 last:border-b-0 ${on ? "bg-sec/10" : "hover:bg-surface-2"}`}>
                  <input type="radio" name="abri" className="h-4 w-4 shrink-0 accent-[rgb(var(--sec))]" checked={on} onChange={() => setPicked(x.shelter.id)} />
                  <span className="min-w-0 flex-1">
                    <bdi className="block text-[13px] font-semibold leading-snug text-fg">{x.shelter.nom}</bdi>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-fg-2">
                      <SideMark side={sideOfShelter(x.shelter)} />
                      {[x.km !== null && tpl(s.away, { km: n(x.km, { maximumFractionDigits: x.km < 10 ? 1 : 0 }) }), x.serves && s.serves].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className={`shrink-0 text-[13px] font-semibold tabular-nums ${x.free < people ? "text-amber-800 dark:text-amber-400" : "text-fg"}`}>{free(x.free)}</span>
                </label>
              );
            })}
          </div>
        )}
        {lack > 0 && <FieldNote error>{tpl(s.lack, { n: n(lack) })}</FieldNote>}
        <div className="flex flex-wrap gap-2">
          {places.length > shown.length && (
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setAll(true)}>
              {tpl(s.more, { n: n(places.length - shown.length) })}
            </button>
          )}
          {(places.length === 0 || lack > 0) && lacking?.(people)}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
