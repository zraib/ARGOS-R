"use client";

// ============================================================================
// IRIS — rédiger un communiqué (Cellule communication du PC opérationnel)
//
// Le dernier point de situation du PC FAR et son bilan se reprennent d'un
// geste : on informe le public à partir de ce que l'opération a publié, pas de
// mémoire. La même fenêtre modifie un brouillon et rédige un rectificatif.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useReleaseGesture } from "@/components/releases/useReleaseGesture";
import { Icon } from "@/components/ui/Icon";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { FIGURES, latestPoints } from "@/lib/points";
import { RELEASE_LIMITS, returnedFor, type ReleaseView } from "@/lib/releases";
import { useArgos, useModules } from "@/lib/store";

type Props = {
  /** Le brouillon à modifier. */
  release?: ReleaseView;
  /** Le communiqué diffusé à rectifier. */
  corrects?: ReleaseView;
  incidentId?: string;
  /** L'opération proposée d'abord ; on peut en choisir une autre. */
  proposed?: string;
  onClose: () => void;
  onSaved?: (r: ReleaseView) => void;
};

export function ReleaseComposer({ release, corrects, incidentId: initial, proposed, onClose, onSaved }: Props) {
  const m = useModules();
  const c = m.communiques;
  const k = c.compose;
  const f = useFormat();
  const uid = useId();
  const choices = useArgos((s) => s.releasesBoard?.writesFor) ?? [];
  const incidents = useArgos((s) => s.incidents);
  const points = useArgos((s) => s.pointsBoard);
  const loadPoints = useArgos((s) => s.loadPoints);
  const { busy, error, play, gone } = useReleaseGesture();
  const from = release ?? corrects;
  const fixed = from?.incidentId ?? initial;
  const [incidentId, setIncidentId] = useState(fixed ?? choices.find((id) => id === proposed) ?? choices.find((id) => incidents.some((i) => i.id === id && i.st !== "closed")) ?? choices[0] ?? "");
  const [title, setTitle] = useState(release?.title ?? (corrects ? tpl(k.correct_title, { title: corrects.title }).slice(0, RELEASE_LIMITS.title) : ""));
  const [text, setText] = useState(from?.text ?? "");
  const [reading, setReading] = useState<"auto" | "ask">(from?.askCheck ? "ask" : "auto");
  const [then, setThen] = useState<"send" | "keep">("send");

  useEffect(() => {
    void loadPoints();
  }, [loadPoints]);

  const incident = incidents.find((i) => i.id === incidentId);
  // Le point destiné aux autorités civiles : la synthèse au COIA ne sort pas.
  const point = latestPoints(points, incidentId).find((p) => p.audience === "civil");
  const figures = point ? FIGURES.filter((x) => point.figures[x]).map((x) => `${f.n(point.figures[x])} ${m.points.figure[x].toLowerCase()}`) : [];
  const add = (line: string) => setText((t) => (t.includes(line) ? t : [t.trim(), line].filter(Boolean).join("\n\n").slice(0, RELEASE_LIMITS.text)));
  const asked = release && returnedFor(release);

  const save = async () => {
    const body = { title: title.trim(), text: text.trim(), askCheck: reading === "ask", send: then === "send" };
    const saved = await play(
      () => (release ? api.editRelease(release.id, body) : api.draftRelease({ ...body, incidentId, ...(corrects ? { corrects: corrects.id } : {}) })),
      gone,
    );
    if (!saved) return;
    onSaved?.(saved);
    onClose();
  };

  return (
    <ComposerModal
      title={release ? k.title_edit : corrects ? k.title_correct : k.title_new}
      eyebrow={tpl(k.eyebrow, { id: release?.id ?? (corrects ? tpl(c.corrects, { id: corrects.id }) : incidentId) })}
      onClose={onClose}
      onSubmit={() => void save()}
      submitLabel={then === "send" ? k.save_send : k.save_keep}
      submitIcon={then === "send" ? UI_ICONS.send : UI_ICONS.check}
      busy={busy}
      error={error}
      checks={[
        { key: "title", label: k.title, ok: title.trim() !== "" },
        { key: "text", label: k.text, ok: text.trim() !== "" },
      ]}
      previewHint={k.hint}
      preview={
        <ComposerSummary
          code={release?.id ?? incidentId}
          title={title.trim() || k.title}
          facts={[
            { label: k.incident, value: <span dir="auto">{incident?.titre ?? incidentId}</span> },
            { label: k.circuit, value: reading === "ask" ? k.ask : k.auto },
            { label: k.length, value: tpl(k.signs, { n: f.n(text.trim().length) }) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={k.step_text} hint={k.step_text_hint} done={title.trim() !== "" && text.trim() !== ""}>
        {asked && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2.5 text-[13px] leading-relaxed text-fg">
            <Icon path={UI_ICONS.alert} size={16} className="mt-0.5 shrink-0 text-amber-800 dark:text-amber-400" />
            <div className="min-w-0">
              <p className="font-medium">{tpl(c.returned, { name: asked.byName })}</p>
              <p dir="auto" className="break-words [text-align:match-parent]">{asked.note}</p>
            </div>
          </div>
        )}
        {!fixed && choices.length > 1 && (
          <div>
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{k.incident}</label>
            <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              {choices.map((id) => (
                <option key={id} value={id}>{`${id} · ${incidents.find((i) => i.id === id)?.titre ?? ""}`}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor={`${uid}-title`} className={COMPOSE_LABEL}>{k.title}</label>
          <input id={`${uid}-title`} dir="auto" maxLength={RELEASE_LIMITS.title} placeholder={k.title_ph} className={COMPOSE_INPUT} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        {point && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => add(point.situation)}>
              <Icon path={UI_ICONS.plus} size={13} />
              {k.from_point}
            </button>
            {figures.length > 0 && (
              <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => add(tpl(k.toll, { figures: figures.join(", ") }))}>
                <Icon path={UI_ICONS.plus} size={13} />
                {k.from_toll}
              </button>
            )}
            <span className="text-xs text-fg-3">{tpl(k.from_point_hint, { id: point.id, when: f.when(point.at) })}</span>
          </div>
        )}
        <div>
          <label htmlFor={`${uid}-text`} className={COMPOSE_LABEL}>{k.text}</label>
          <textarea id={`${uid}-text`} dir="auto" rows={9} maxLength={RELEASE_LIMITS.text} placeholder={k.text_ph} className={`${COMPOSE_INPUT} resize-y leading-relaxed`} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={k.step_circuit} done>
        <ChoiceTiles
          label={k.step_circuit}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          value={reading}
          onChange={setReading}
          tiles={[
            { value: "auto", title: k.auto, sub: k.auto_sub, icon: UI_ICONS.branch },
            { value: "ask", title: k.ask, sub: k.ask_sub, icon: UI_ICONS.shield },
          ]}
        />
      </ComposerStep>
      <ComposerStep index={3} last title={k.step_then} done>
        <ChoiceTiles
          label={k.step_then}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          value={then}
          onChange={setThen}
          tiles={[
            { value: "send", title: k.then_send, sub: k.then_send_sub, icon: UI_ICONS.send },
            { value: "keep", title: k.then_keep, sub: k.then_keep_sub, icon: UI_ICONS.edit },
          ]}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
