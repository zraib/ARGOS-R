"use client";

// ============================================================================
// IRIS — enregistrer une victime triée, dans la fenêtre commune
//
// L'étiquette, la catégorie, le point : le reste est facultatif et peut se dire
// plus tard, au nouveau tri. Le dernier point choisi est repris à l'ouverture
// suivante : au poste de tri, les fiches se suivent.
// ============================================================================

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, ChoiceTiles, SIDE_ICONS } from "@/components/console";
import { useArgos, useModules } from "@/lib/store";
import { useAccountSide } from "@/lib/useAccountSide";
import { tpl } from "@/lib/i18n/format";
import { COLOR_ORDER, TRIAGE_LIMITS, placeOf, tagTaken, type TriageColor, type TriagePoint } from "@/lib/triage";
import type { CareSpecialty } from "@/lib/field-hospitals";
import type { Side } from "@/lib/sides";
import { Category } from "./Category";
import { ColorPicker } from "./ColorPicker";
import { useTriageGesture } from "./useTriageGesture";
import { NoteField, SpecialtyField, useSpecialtyLabel } from "./VictimFields";

/** Le dernier point de tri choisi, gardé d'une fiche à l'autre. */
let lastPoint = "";

export function NewVictimModal({ points, onClose }: { points: readonly TriagePoint[]; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const uid = useId();
  const specialtyLabel = useSpecialtyLabel();
  const civil = useAccountSide() === "civil";
  const board = useArgos((s) => s.triageBoard);
  const record = useArgos((s) => s.recordTriageVictim);
  const { busy, error, play } = useTriageGesture();
  const [tag, setTag] = useState("");
  const [color, setColor] = useState<TriageColor | null>(null);
  const [pointId, setPointId] = useState(() => (points.some((p) => p.id === lastPoint) ? lastPoint : (points[0]?.id ?? "")));
  const [side, setSide] = useState<Side>("civil");
  const [specialty, setSpecialty] = useState<CareSpecialty | "">("");
  const [note, setNote] = useState("");

  const label = tag.replace(/\s+/g, " ").trim();
  const taken = board ? tagTaken(board.victims, tag) : null;
  const tagged = label !== "" && label.length <= TRIAGE_LIMITS.tag && !taken;
  const point = points.find((p) => p.id === pointId);

  const submit = async () => {
    if (!color || !point) return;
    const said = note.trim();
    const done = await play(
      () => record({ tag: label, color, pointId, ...(said ? { note: said } : {}), ...(side === "military" ? { military: true } : {}), ...(specialty ? { specialty } : {}) }),
      tpl(c.recorded, { tag: label }),
    );
    if (!done) return;
    lastPoint = pointId;
    onClose();
  };

  return (
    <ComposerModal
      title={c.new_victim}
      eyebrow={e.victim_eyebrow}
      submitLabel={c.submit_new}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      checks={[
        { key: "tag", label: e.check_tag, ok: tagged },
        { key: "color", label: e.check_color, ok: color !== null },
        { key: "point", label: e.check_point, ok: !!point },
        { key: "care", label: e.specialty, ok: specialty !== "", optional: true },
      ]}
      preview={
        <ComposerSummary
          title={<span dir="ltr" className="font-mono">{label || c.tag_ph}</span>}
          marks={color ? <Category color={color} meaning={false} /> : undefined}
          facts={[
            { label: c.point_label, value: <span dir="auto">{point?.name ?? "—"}</span> },
            { label: e.who, value: side === "military" ? e.who_military : e.who_civil },
            { label: e.need, value: specialtyLabel(specialty) || e.specialty_none },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={e.s_tag} hint={c.tag_hint} done={tagged}>
        <div>
          <label htmlFor={`${uid}-tag`} className={COMPOSE_LABEL}>{c.tag_label}</label>
          <input
            id={`${uid}-tag`}
            dir="ltr"
            className={`${COMPOSE_INPUT} font-mono uppercase placeholder:normal-case`}
            value={tag}
            maxLength={TRIAGE_LIMITS.tag}
            placeholder={c.tag_ph}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={taken !== null}
            onChange={(ev) => setTag(ev.target.value)}
            autoFocus
          />
          {taken && <p className="mt-1 text-xs text-red-700 dark:text-danger-400">{tpl(c.tag_taken, { id: taken.id })}</p>}
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={e.s_color} hint={e.s_color_hint} done={color !== null}>
        <ColorPicker label={c.color_label} colors={COLOR_ORDER} value={color} onChange={setColor} />
      </ComposerStep>
      <ComposerStep index={3} title={e.s_where} done={!!point}>
        <select aria-label={c.point_label} className={COMPOSE_INPUT} value={pointId} onChange={(ev) => setPointId(ev.target.value)}>
          {points.map((p) => (
            <option key={p.id} value={p.id}>{[p.name, placeOf(p)?.nom].filter((x, i, l) => x && l.indexOf(x) === i).join(" · ")}</option>
          ))}
        </select>
      </ComposerStep>
      <ComposerStep index={4} last title={e.s_care} hint={e.s_care_hint} optional={m.console.compose.optional} done={specialty !== "" || note.trim() !== ""}>
        <ChoiceTiles<Side>
          label={e.who}
          compact
          columns="grid-cols-2"
          value={side}
          onChange={setSide}
          tiles={[
            { value: "civil", title: e.who_civil, icon: SIDE_ICONS.civil },
            { value: "military", title: e.who_military, icon: SIDE_ICONS.military },
          ]}
        />
        {civil && side === "military" && <p className="text-xs text-fg-3">{e.who_private}</p>}
        <SpecialtyField value={specialty} onChange={setSpecialty} />
        <NoteField value={note} onChange={setNote} />
      </ComposerStep>
    </ComposerModal>
  );
}
