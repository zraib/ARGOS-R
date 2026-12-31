"use client";

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, type Signal } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { Modal } from "@/components/ui/Modal";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NOTE_MAX } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import { useCan } from "@/lib/usePermissions";

type Level = 1 | 2 | 3 | 4;
const LEVELS: readonly Level[] = [1, 2, 3, 4];
const TONE: Record<Level, Tone> = { 1: "green", 2: "amber", 3: "orange", 4: "red" };
const SIGNAL: Record<Level, Signal> = { 1: "ok", 2: "warn", 3: "high", 4: "crit" };
/** Ce que le niveau commande : l'intervalle des comptes rendus, en heures (`sitrepCadence` côté API). */
const HOURS: Record<Level, number> = { 1: 24, 2: 8, 3: 4, 4: 1 };
/** Le serveur refuse un motif plus court. */
const REASON_MIN = 3;

/** Le niveau d'alerte national : qui l'a fixé et pourquoi, lu par tous ; le changer, par ceux qui le peuvent. */
export function AlertModal({ onClose }: { onClose: () => void }) {
  return useCan("alert_level:update") ? <ChangeLevel onClose={onClose} /> : <ReadLevel onClose={onClose} />;
}

function CurrentLevel() {
  const c = useModules().dispositif.alert;
  const f = useFormat();
  const level = useArgos((s) => s.alertLevel);
  const change = useArgos((s) => s.alertChange);
  return (
    <div className="rounded-xl border border-line bg-surface-2/50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={TONE[level]} label={`${level} · ${c.levels[level]}`} />
        <span className="text-xs text-fg-2">{tpl(c.cadence, { h: HOURS[level] })}</span>
      </div>
      {change?.note && <p dir="auto" className="mt-3 text-sm leading-relaxed text-fg [text-align:match-parent]">{change.note}</p>}
      <p className="mt-1 text-xs text-fg-3">{change ? `${tpl(c.since, { name: change.byName })} · ${f.dateTime(change.at)}` : c.initial}</p>
    </div>
  );
}

function ReadLevel({ onClose }: { onClose: () => void }) {
  const c = useModules().dispositif.alert;
  return (
    <Modal open title={c.title} onClose={onClose} size="md">
      <div className="flex flex-col gap-3">
        <p className="surtitre">{c.eyebrow}</p>
        <CurrentLevel />
        <p className="text-xs leading-snug text-fg-3">{c.readers}</p>
      </div>
    </Modal>
  );
}

function ChangeLevel({ onClose }: { onClose: () => void }) {
  const c = useModules().dispositif.alert;
  const failure = useCommandFailure();
  const current = useArgos((s) => s.alertLevel);
  const change = useArgos((s) => s.changeAlertLevel);
  const showToast = useArgos((s) => s.showToast);
  const [level, setLevel] = useState<Level>(current);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = reason.trim();

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await change(level, text);
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(c.done);
    onClose();
  };

  return (
    <ComposerModal
      title={c.title}
      eyebrow={c.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={UI_ICONS.bell}
      size="lg"
      busy={busy}
      error={error}
      checks={[
        { key: "level", label: c.check_level, ok: level !== current },
        { key: "reason", label: c.check_reason, ok: text.length >= REASON_MIN },
      ]}
      preview={
        <ComposerSummary
          title={c.levels[level]}
          marks={<Pill tone={TONE[level]} label={String(level)} />}
          facts={[
            { label: c.current, value: `${current} · ${c.levels[current]}` },
            { label: c.eyebrow, value: tpl(c.cadence, { h: HOURS[level] }) },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.current} done>
        <CurrentLevel />
      </ComposerStep>
      <ComposerStep index={2} title={c.choose} hint={c.choose_hint} done={level !== current}>
        <ChoiceTiles
          label={c.choose}
          hideLabel
          compact
          columns="grid-cols-1"
          tiles={LEVELS.map((v) => ({ value: String(v), title: `${v} · ${c.levels[v]}`, sub: tpl(c.cadence, { h: HOURS[v] }), signal: SIGNAL[v] }))}
          value={String(level)}
          onChange={(v) => setLevel(Number(v) as Level)}
        />
      </ComposerStep>
      <ComposerStep index={3} last title={c.why} hint={c.why_hint} done={text.length >= REASON_MIN}>
        <textarea aria-label={c.reason} dir="auto" rows={3} className={COMPOSE_INPUT} value={reason} maxLength={NOTE_MAX} placeholder={c.reason_ph} onChange={(e) => setReason(e.target.value)} />
      </ComposerStep>
    </ComposerModal>
  );
}
