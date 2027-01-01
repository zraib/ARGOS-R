"use client";

// ============================================================================
// IRIS — inscrire une famille, la recevoir d'un autre abri ou du terrain,
// corriger sa fiche
//
// Le nom du chef de famille, le nombre de personnes, les besoins : ce que la
// réponse 73 demande, rien de plus. Un abri inscrit souvent après coup des
// familles déjà comptées ; la fenêtre le demande plutôt que de compter deux fois.
// ============================================================================

import { useState } from "react";
import { ChipPicker, ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { api } from "@/lib/api";
import { FAMILY_LIMITS, FAMILY_NEEDS, fits, occupantsAfter, type AnnouncedHousehold, type ExpectedArrival, type FamilyNeed, type Household, type HouseholdsView } from "@/lib/families";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useModules } from "@/lib/store";

export type FamilyWindow = { mode: "add" } | { mode: "arrival"; arrival: ExpectedArrival } | { mode: "receive"; family: AnnouncedHousehold } | { mode: "edit"; family: Household };

export function FamilyModal({
  shelter,
  view,
  window: w,
  onClose,
  onSaved,
}: {
  shelter: { id: string; nom: string };
  view: HouseholdsView;
  window: FamilyWindow;
  onClose: () => void;
  onSaved: (view: HouseholdsView) => void;
}) {
  const m = useModules();
  const f = m.familles;
  const { n } = useFormat();
  const { busy, error, play } = useFamilyGesture();
  const known = "family" in w ? w.family : undefined;
  const [head, setHead] = useState(known?.head ?? "");
  const [people, setPeople] = useState(known?.people ?? (w.mode === "arrival" ? Math.min(4, w.arrival.awaited) : 4));
  const [needs, setNeeds] = useState<FamilyNeed[]>(known?.needs ?? []);
  const [note, setNote] = useState(known?.note ?? "");
  // Des hébergés pas encore inscrits : la famille en fait sans doute partie.
  const [counted, setCounted] = useState<"new" | "yes">(view.occupants - view.registered > 0 ? "yes" : "new");

  const after = occupantsAfter(view, people, { before: w.mode === "edit" ? w.family.people : undefined, counted: w.mode === "add" && counted === "yes" });
  const name = head.trim();
  const changed = !known || name !== (known.head ?? "") || people !== known.people || note.trim() !== (known.note ?? "") || needs.join() !== known.needs.join();

  const submit = async () => {
    const body = { head: name, people, needs, note: note.trim() };
    const data = await play(
      () =>
        w.mode === "edit"
          ? api.updateHousehold(shelter.id, w.family.id, body)
          : api.addHousehold(shelter.id, { ...body, ...(w.mode === "receive" ? { fromId: w.family.id } : w.mode === "arrival" ? { arrivalId: w.arrival.id } : { alreadyCounted: counted === "yes" }) }),
      { add: f.form.added, arrival: f.form.added, receive: f.form.received, edit: f.form.saved }[w.mode],
    );
    if (data) onSaved(data);
  };

  return (
    <ComposerModal
      title={f.form[w.mode === "arrival" ? "add" : w.mode]}
      eyebrow={tpl(f.form.eyebrow, { name: shelter.nom })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={{ add: f.form.submit_add, arrival: f.form.submit_add, receive: f.form.submit_receive, edit: f.form.submit_edit }[w.mode]}
      submitIcon={w.mode === "edit" ? UI_ICONS.check : UI_ICONS.plus}
      busy={busy}
      error={error}
      checks={[
        { key: "head", label: f.form.check_head, ok: name.length >= 2 },
        { key: "places", label: f.form.check_places, ok: fits(view, after) },
        ...(w.mode === "edit" ? [{ key: "change", label: f.form.check_change, ok: changed }] : []),
      ]}
      preview={
        <ComposerSummary
          code={known?.id}
          title={name || "—"}
          facts={[
            ...(w.mode === "arrival" ? [{ label: f.form.coming_from, value: <bdi>{w.arrival.from}</bdi> }] : []),
            { label: f.register.families, value: people === 1 ? f.people.one : tpl(f.people.many, { n: n(people) }) },
            { label: f.form.step_needs, value: needs.length ? needs.map((x) => f.needs[x]).join(", ") : f.form.no_need, signal: needs.length ? "warn" : "idle" },
            { label: f.form.shelter_after, value: `${n(after)} / ${n(view.capacity)}`, signal: fits(view, after) ? undefined : "crit" },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={f.form.step_head} hint={f.form.step_head_hint} done={name.length >= 2}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{f.form.head}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={head} maxLength={FAMILY_LIMITS.headChars} onChange={(e) => setHead(e.target.value)} autoComplete="off" />
        </label>
        <div className="max-w-xs">
          <Stepper label={f.form.people} value={people} onChange={setPeople} min={1} max={FAMILY_LIMITS.people} presets={[2, 4, 6, 8]} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={f.form.step_needs} optional={m.console.compose.optional} done={needs.length > 0 || !!note.trim()} last={w.mode !== "add"}>
        <ChipPicker legend={f.form.step_needs} hideLegend options={FAMILY_NEEDS.map((value) => ({ value, label: f.needs[value] }))} value={needs} onChange={setNeeds} />
        <label className="block">
          <span className={COMPOSE_LABEL}>{f.form.note}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={note} maxLength={FAMILY_LIMITS.noteChars} placeholder={f.form.note_ph} onChange={(e) => setNote(e.target.value)} />
        </label>
      </ComposerStep>
      {w.mode === "add" && (
        <ComposerStep index={3} last title={f.form.step_count} hint={tpl(f.form.step_count_hint, { n: n(view.occupants) })} done>
          <ChoiceTiles
            label={f.form.step_count}
            hideLabel
            compact
            columns="sm:grid-cols-2"
            value={counted}
            onChange={setCounted}
            tiles={[
              { value: "new", title: f.form.counted_new, sub: f.form.counted_new_sub },
              { value: "yes", title: f.form.counted_yes, sub: f.form.counted_yes_sub },
            ]}
          />
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
