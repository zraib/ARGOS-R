"use client";

// ============================================================================
// IRIS — orienter vers un abri ceux qu'un bâtiment laisse dehors (ADR 0092)
//
// On dit combien et où. L'abri est prévenu et garde les places ; il inscrira
// les familles à leur arrivée. Un groupe trop grand se partage : le reste
// revient aussitôt dans ce qui est à faire.
// ============================================================================

import { useMemo, useState } from "react";
import { NewNeedModal } from "@/app/operations/repartition/_parts/NewNeedModal";
import { ComposerModal, ComposerStep, ComposerSummary, FieldNote, SideMark, Stepper } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { arrivalsFrom, pointOf, sheltersFor, toRehouse, type ArrivalView, type DamageAssessment } from "@/lib/damage";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { sideOfShelter } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";
import { useDamageWords } from "./words";

const NONE: ArrivalView[] = [];
const SHOWN = 5;

export function SendToShelter({ damage: d, onClose }: { damage: DamageAssessment & { incidentId: string }; onClose: () => void }) {
  const m = useModules();
  const w = useDamageWords();
  const s = w.c.send;
  const { n } = useFormat();
  const shelters = useArgos((x) => x.shelters);
  const arrivals = useArgos((x) => x.arrivalsBoard?.arrivals) ?? NONE;
  const announce = useArgos((x) => x.announceArrival);
  const showToast = useArgos((x) => x.showToast);
  const mayAsk = useCan("dispatch:create");

  const left = toRehouse(d, arrivals);
  const [people, setPeople] = useState(Math.max(1, left));
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const places = useMemo(() => sheltersFor(shelters, arrivals, d.incidentId, pointOf(d)), [shelters, arrivals, d]);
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
    const r = await announce({ shelterId: chosen.shelter.id, incidentId: d.incidentId, damageId: d.id, from: `${d.building} · ${d.zone}`, people });
    setBusy(false);
    if (!r.ok) return setError(w.failure(r));
    showToast(tpl(s.done, { name: chosen.shelter.nom, n: n(people) }));
    onClose();
  };

  if (asking)
    return (
      <NewNeedModal
        open
        onClose={() => setAsking(false)}
        onCreated={onClose}
        defaultIncident={d.incidentId}
        draft={{ kind: "shelter", to: "civil", label: tpl(s.need, { n: n(people), zone: d.zone }) }}
      />
    );

  return (
    <ComposerModal
      title={`${s.title} : ${d.building}`}
      eyebrow={m.fenetres.eb.damage}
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
          code={d.id}
          title={d.building}
          facts={[
            { label: w.c.zone_label, value: <bdi>{d.zone}</bdi> },
            { label: s.people, value: n(people) },
            { label: s.fact_shelter, value: <bdi>{chosen?.shelter.nom ?? "—"}</bdi> },
            ...(chosen ? [{ label: s.fact_places, value: n(Math.max(0, chosen.free - people)), signal: lack > 0 ? ("crit" as const) : undefined }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={s.step_people} hint={left === 1 ? w.c.housing.left_one : tpl(s.step_people_hint, { n: n(left) })} done={people > 0}>
        <div className="max-w-xs">
          <Stepper label={s.people} hideLabel value={people} min={1} max={Math.max(1, left)} onChange={setPeople} />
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
          {mayAsk && (places.length === 0 || lack > 0) && (
            <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => setAsking(true)}>
              <Icon path={NAV_ICONS.shelters} size={14} />
              {s.ask}
            </button>
          )}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}

/** Où sont ceux de ce bâtiment : sans abri, en route, arrivés. */
export function Rehousing({ damage: d }: { damage: DamageAssessment }) {
  const w = useDamageWords();
  const h = w.c.housing;
  const { n, when } = useFormat();
  const arrivals = useArgos((x) => x.arrivalsBoard?.arrivals) ?? NONE;
  const close = useArgos((x) => x.closeArrival);
  const showToast = useArgos((x) => x.showToast);
  const [busy, setBusy] = useState<string | null>(null);
  const left = toRehouse(d, arrivals);
  const end = async (a: ArrivalView) => {
    setBusy(a.id);
    const r = await close(a.id);
    setBusy(null);
    showToast(r.ok ? h.closed : w.failure(r));
  };
  return (
    <div className="flex flex-col gap-3">
      <p className={`text-[15px] font-semibold ${left > 0 ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{left === 0 ? h.none_left : left === 1 ? h.left_one : tpl(h.left, { n: n(left) })}</p>
      <ul className="flex flex-col gap-2">
        {arrivalsFrom(arrivals, d.id).map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line px-3.5 py-2.5">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-[13px] font-semibold text-fg"><bdi>{a.shelterName}</bdi></p>
              <p className="text-xs text-fg-2">
                {[tpl(h.line, { r: n(a.received), n: n(a.people) }), a.awaited > 0 && tpl(h.waiting, { n: n(a.awaited) }), a.closed && a.people > a.received && tpl(h.given_up, { n: n(a.people - a.received) })].filter(Boolean).join(" · ")}
              </p>
              <p className="text-xs text-fg-3"><bdi>{tpl(h.by, { name: a.byName, when: when(a.at) })}</bdi></p>
            </div>
            {a.mayClose && (
              <button type="button" disabled={busy === a.id} className="btn-secondaire cible-tactile text-xs" onClick={() => void end(a)}>
                {h.close}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
