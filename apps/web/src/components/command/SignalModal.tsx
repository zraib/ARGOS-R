"use client";

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, COMPOSE_INPUT, COMPOSE_LABEL, PointPicker } from "@/components/console";
import { useCommandFailure } from "@/components/command/useCommandFailure";
import { SEVERITY_TILES } from "@/components/command/severity";
import { Badge } from "@/components/ui/Badge";
import type { ResolvedPlace } from "@/lib/geo";
import { sevBadge, typeLabel } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { SIGNAL_LIMITS, SIGNAL_SOURCES, type SignalSource } from "@/lib/signals";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { Incident } from "@/lib/types";

const SOURCE_ICON: Record<SignalSource, string> = { seen: UI_ICONS.eye, told: UI_ICONS.users, partner: UI_ICONS.shield };

/** Signaler un événement : quoi, où, et d'où on le tient. Rien ne s'ouvre avant qu'il soit confirmé. */
export function SignalModal({ onClose }: { onClose: () => void }) {
  const t = useDict();
  const c = useModules().dispositif.signals;
  const failure = useCommandFailure();
  const lang = useArgos((s) => s.lang);
  const types = useArgos((s) => s.incidentTypes);
  const send = useArgos((s) => s.sendSignal);
  const showToast = useArgos((s) => s.showToast);
  const [type, setType] = useState("");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [sev, setSev] = useState<Incident["sev"]>("medium");
  const [source, setSource] = useState<SignalSource>("seen");
  const [ll, setLl] = useState<[number, number] | null>(null);
  const [point, setPoint] = useState<ResolvedPlace | null>(null);
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = name.trim();
  const region = point?.region;

  const submit = async () => {
    if (!ll || !region) return;
    setBusy(true);
    setError(null);
    const res = await send({
      type,
      title,
      sev,
      source,
      region: region as never,
      ll,
      ...(desc.trim() ? { desc: desc.trim() } : {}),
      ...(place.trim() ? { place: place.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) return setError(failure(res));
    showToast(tpl(c.sent, { id: res.data.id }));
    onClose();
  };

  const badge = sevBadge(sev, t);
  return (
    <ComposerModal
      title={c.title}
      eyebrow={c.eyebrow}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={c.submit}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      checks={[
        { key: "type", label: c.check_type, ok: type !== "" },
        { key: "name", label: c.check_name, ok: title !== "" },
        { key: "where", label: c.check_where, ok: !!ll && !!region },
      ]}
      preview={
        <ComposerSummary
          title={title || c.untitled}
          marks={<Badge type={badge.type} label={badge.label} />}
          facts={[
            { label: c.type, value: type ? typeLabel(type, types, lang) : "—" },
            { label: c.place_fact, value: [place.trim(), region].filter(Boolean).join(" · ") || "—" },
            { label: c.source_fact, value: c.source[source] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.what} hint={c.lead} done={type !== "" && title !== ""}>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.type}</span>
          <select className={COMPOSE_INPUT} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="" disabled>{c.type_pick}</option>
            {types.map((x) => (
              <option key={x.id} value={x.id}>{typeLabel(x.id, types, lang)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.name}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={name} maxLength={SIGNAL_LIMITS.title} placeholder={c.name_ph} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.desc}</span>
          <textarea dir="auto" rows={3} className={COMPOSE_INPUT} value={desc} maxLength={SIGNAL_LIMITS.desc} placeholder={c.desc_ph} onChange={(e) => setDesc(e.target.value)} />
        </label>
        <ChoiceTiles label={c.severity} compact columns="grid-cols-1 sm:grid-cols-3" tiles={SEVERITY_TILES(t)} value={sev} onChange={setSev} />
      </ComposerStep>
      <ComposerStep index={2} title={c.where} hint={c.where_hint} done={!!ll && !!region}>
        <PointPicker
          value={ll}
          fallback={null}
          title={title || c.title}
          note={region}
          onPick={(at, resolved) => {
            setLl(at);
            setPoint(resolved);
            if (!place.trim()) setPlace(resolved.city ?? resolved.province ?? "");
          }}
          onClear={() => {
            setLl(null);
            setPoint(null);
          }}
        />
        <label className="block">
          <span className={COMPOSE_LABEL}>{c.place}</span>
          <input dir="auto" className={COMPOSE_INPUT} value={place} maxLength={SIGNAL_LIMITS.place} placeholder={c.place_ph} onChange={(e) => setPlace(e.target.value)} />
        </label>
      </ComposerStep>
      <ComposerStep index={3} last title={c.how} done>
        <ChoiceTiles
          label={c.how}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={SIGNAL_SOURCES.map((v) => ({ value: v, icon: SOURCE_ICON[v], title: c.source[v], sub: c.source_sub[v] }))}
          value={source}
          onChange={setSource}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
