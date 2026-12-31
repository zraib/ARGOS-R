"use client";

// ============================================================================
// IRIS — ouvrir, renommer ou retirer un point de tri, dans la fenêtre commune
//
// Un point sert une opération, ou trie les arrivées d'un hôpital de campagne
// (ADR 0048) : c'est ce qui rattache chaque victime à son incident. Fermer et
// rouvrir se font d'un geste depuis la carte du point (rien ne s'y perd) ; on
// ne retire qu'un point sans fiche.
// ============================================================================

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, ChoiceTiles } from "@/components/console";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { TRIAGE_LIMITS, placeKey, placeOf, pointNameTaken, type TriagePlace, type TriagePoint } from "@/lib/triage";
import { useTriageGesture } from "./useTriageGesture";

export type PointModalMode = { kind: "new"; place?: Pick<TriagePlace, "kind" | "id"> } | { kind: "rename"; point: TriagePoint } | { kind: "remove"; point: TriagePoint };

/** Au-delà, des tuiles ne se comparent plus : une liste. */
const TILES = 6;

export function PointModal({ mode, onClose }: { mode: PointModalMode; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const e = m.evacuation;
  const uid = useId();
  const board = useArgos((s) => s.triageBoard);
  const openPoint = useArgos((s) => s.openTriagePoint);
  const changePoint = useArgos((s) => s.changeTriagePoint);
  const deletePoint = useArgos((s) => s.deleteTriagePoint);
  const { busy, error, play } = useTriageGesture();
  const places = board?.opensFor ?? [];
  const point = mode.kind === "new" ? null : mode.point;
  const [name, setName] = useState(point?.name ?? "");
  const [chosen, setChosen] = useState<string>(() => {
    if (mode.kind !== "new") return "";
    if (mode.place) return placeKey(mode.place);
    return places.length === 1 ? placeKey(places[0]) : "";
  });

  const place = point ? placeOf(point) : (places.find((p) => placeKey(p) === chosen) ?? null);
  const clean = name.replace(/\s+/g, " ").trim();
  // Un point fermé peut porter le nom d'un point ouvert : le serveur ne compare que les ouverts.
  const taken = (mode.kind === "new" || point?.open === true) && pointNameTaken(board?.points ?? [], name, point?.id);
  const named = clean !== "" && clean.length <= TRIAGE_LIMITS.name && !taken;

  const submit = async () => {
    const done =
      mode.kind === "remove"
        ? await play(() => deletePoint(mode.point.id), c.point_removed)
        : mode.kind === "rename"
          ? await play(() => changePoint(mode.point.id, { name: clean }), c.renamed)
          : place !== null &&
            (await play(() => openPoint({ name: clean, ...(place.kind === "incident" ? { incidentId: place.id } : { fieldHospitalId: place.id }) }), c.point_opened));
    if (done) onClose();
  };

  const serves = place ? `${e.serves[place.kind]}\u00a0· ${place.nom}` : "—";
  const preview = (
    <ComposerSummary
      code={point?.id}
      title={clean || c.point_name_label}
      facts={[
        { label: e.s_serves, value: <span dir="auto">{serves}</span> },
        { label: c.col_stage, value: point && !point.open ? c.point_closed : c.point_open },
      ]}
    />
  );

  if (mode.kind === "remove") {
    return (
      <ComposerModal
        title={tpl(c.remove_point_title, { name: mode.point.name })}
        eyebrow={e.remove_eyebrow}
        size="lg"
        danger
        submitIcon={UI_ICONS.trash}
        submitLabel={c.remove_yes}
        onClose={onClose}
        onSubmit={() => void submit()}
        busy={busy}
        error={error}
        checks={[]}
        preview={preview}
      >
        <ComposerStep index={1} last title={e.remove_step} hint={c.remove_point_body} done>
          {null}
        </ComposerStep>
      </ComposerModal>
    );
  }

  const tiles = places.map((p) => ({ value: placeKey(p), code: p.id, title: p.nom, icon: p.kind === "incident" ? NAV_ICONS.incidents : UI_ICONS.tent }));
  const choosing = mode.kind === "new";
  return (
    <ComposerModal
      title={choosing ? c.new_point : tpl(c.rename_title, { name: mode.point.name })}
      eyebrow={e.point_eyebrow}
      size="xl"
      submitLabel={choosing ? c.submit_point : c.submit_rename}
      onClose={onClose}
      onSubmit={() => void submit()}
      busy={busy}
      error={error}
      blocked={mode.kind === "rename" && clean === mode.point.name}
      checks={[
        ...(choosing ? [{ key: "serves", label: e.check_serves, ok: place !== null }] : []),
        { key: "name", label: e.check_point_name, ok: named },
      ]}
      preview={preview}
    >
      {choosing && (
        <ComposerStep index={1} title={e.s_serves} hint={e.s_serves_hint} done={place !== null}>
          {tiles.length <= TILES ? (
            <ChoiceTiles label={e.s_serves} hideLabel columns="grid-cols-1 sm:grid-cols-2" tiles={tiles} value={chosen} onChange={setChosen} />
          ) : (
            <select aria-label={e.s_serves} className={COMPOSE_INPUT} value={chosen} onChange={(ev) => setChosen(ev.target.value)}>
              <option value="" />
              {places.map((p) => (
                <option key={placeKey(p)} value={placeKey(p)}>{`${p.id} · ${p.nom}`}</option>
              ))}
            </select>
          )}
        </ComposerStep>
      )}
      <ComposerStep index={choosing ? 2 : 1} last title={e.s_name} hint={e.s_name_hint} done={named}>
        <div>
          <label htmlFor={`${uid}-name`} className={COMPOSE_LABEL}>{c.point_name_label}</label>
          <input
            id={`${uid}-name`}
            dir="auto"
            className={COMPOSE_INPUT}
            value={name}
            maxLength={TRIAGE_LIMITS.name}
            placeholder={c.point_name_ph}
            autoComplete="off"
            aria-invalid={taken}
            onChange={(ev) => setName(ev.target.value)}
            autoFocus
          />
          {taken && <p className="mt-1 text-xs text-red-700 dark:text-danger-400">{c.point_name_taken}</p>}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
