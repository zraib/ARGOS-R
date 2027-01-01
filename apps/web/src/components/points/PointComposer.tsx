"use client";

// ============================================================================
// IRIS — rédiger un point d'opération, pour le PC qui la conduit : le PC FAR,
// ou le PC opérationnel tant qu'il n'y en a pas (ADR 0064)
//
// Les comptes rendus reçus sont là, à reprendre d'un geste : la synthèse se
// fait à partir de ce que les responsables ont écrit, pas de mémoire. Pour les
// autorités civiles, seuls les moyens qu'elles voient sont proposés.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { STATE_SIGNAL, STATE_TONE } from "@/components/poste/tones";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { tollOf } from "@/lib/casualties";
import { farActive } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { FIGURES, NEXT_DELAYS, POINT_AUDIENCES, POINT_LIMITS, POINT_STATES, latestReports, type FigureKey, type PointAudience, type PointView } from "@/lib/points";
import type { Sitrep } from "@/lib/sitreps";
import { useArgos, useModules } from "@/lib/store";

const DELAYS = NEXT_DELAYS.map(String) as `${(typeof NEXT_DELAYS)[number]}`[];

export function PointComposer({ incidentId: initial, proposed, onClose }: { incidentId?: string; /** L'opération proposée d'abord ; on peut en choisir une autre. */ proposed?: string; onClose: () => void }) {
  const m = useModules();
  const p = m.points;
  const uid = useId();
  const f = useFormat();
  const writesFor = useArgos((s) => s.pointsBoard?.writesFor);
  const incidents = useArgos((s) => s.incidents);
  const publish = useArgos((s) => s.publishPoint);
  const showToast = useArgos((s) => s.showToast);
  const choices = writesFor ?? [];
  const [incidentId, setIncidentId] = useState(initial ?? choices.find((id) => id === proposed) ?? choices[0] ?? "");
  const [audience, setAudience] = useState<PointAudience | "">("");
  const [state, setState] = useState<PointView["state"] | "">("");
  const [situation, setSituation] = useState("");
  const [actions, setActions] = useState("");
  const [asks, setAsks] = useState("");
  const [delay, setDelay] = useState<(typeof DELAYS)[number]>("60");
  const [reports, setReports] = useState<Sitrep[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void api
      .getSitreps()
      .then((res) => {
        if (alive && res.data) setReports(res.data.sitreps);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const incident = incidents.find((i) => i.id === incidentId);
  const pco = !!incident && !farActive(incident);
  // Aux autorités civiles, on ne reprend que ce qu'elles peuvent lire.
  const readable = (r: Sitrep) => audience !== "civil" || r.side === "civil" || !!incident?.shares?.some((s) => s.id === r.entityId);
  const received = latestReports(reports, incidentId).filter(readable).slice(0, 6);

  const take = (r: Sitrep) => {
    const line = `${r.nom} : ${m.poste.sr_states[r.state].t.toLowerCase()}. ${r.needs ?? ""}`.trim();
    setSituation((t) => (t.includes(line) ? t : [t.trim(), line].filter(Boolean).join("\n").slice(0, POINT_LIMITS.situation)));
  };

  const text = situation.trim();
  const nextAt = Number(delay) > 0 ? new Date(Date.now() + Number(delay) * 60_000).toISOString() : undefined;
  const toll = tollOf(incident?.type, incident?.casualties);
  // La synthèse d'un PC FAR porte aussi les pertes militaires ; ce que les civils lisent, jamais.
  const losses = audience === "coia" && !pco ? incident?.militaryLosses : undefined;
  const now: Partial<Record<FigureKey, number>> = { ...toll, military_dead: losses?.dead, military_injured: losses?.injured, military_missing: losses?.missing };
  const facts = FIGURES.flatMap((k) => (now[k] ? [{ label: p.figure[k], value: f.n(now[k]) }] : []));

  const send = async () => {
    if (!audience || !state || !text) return;
    setBusy(true);
    setError(null);
    const res = await publish({
      incidentId,
      audience,
      state,
      situation: text,
      ...(actions.trim() ? { actions: actions.trim() } : {}),
      ...(asks.trim() ? { asks: asks.trim() } : {}),
      ...(nextAt ? { nextAt } : {}),
    });
    setBusy(false);
    if (!res.ok) return setError(res.reason === "invalid" && res.detail ? res.detail : p.failed);
    showToast(p.sent[audience]);
    onClose();
  };

  return (
    <ComposerModal
      title={p.modal_title}
      eyebrow={tpl(p.modal_eyebrow[pco ? "pco" : "far"], { id: incidentId })}
      onClose={onClose}
      onSubmit={() => void send()}
      submitLabel={p.send}
      submitIcon={UI_ICONS.send}
      busy={busy}
      error={error}
      size="xl"
      checks={[
        { key: "who", label: p.check_who, ok: audience !== "" },
        { key: "state", label: p.check_state, ok: state !== "" },
        { key: "situation", label: p.check_situation, ok: text !== "" },
      ]}
      previewHint={p.frozen}
      preview={
        <ComposerSummary
          code={incidentId}
          title={audience ? p.audience[audience] : (incident?.titre ?? incidentId)}
          marks={state ? <Pill tone={STATE_TONE[state]} label={p.state[state]} size="sm" /> : undefined}
          facts={[...facts, { label: p.next, value: nextAt ? f.time(nextAt) : "—" }]}
        />
      }
    >
      <ComposerStep index={1} title={p.step_who} hint={p.step_who_hint} done={audience !== ""}>
        {!initial && choices.length > 1 && (
          <div>
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{p.incident}</label>
            <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              {choices.map((id) => (
                <option key={id} value={id}>{`${id} · ${incidents.find((i) => i.id === id)?.titre ?? ""}`}</option>
              ))}
            </select>
          </div>
        )}
        <ChoiceTiles<PointAudience>
          label={p.step_who}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          value={audience}
          onChange={setAudience}
          tiles={POINT_AUDIENCES.map((a) => ({ value: a, title: p.audience[a], sub: (pco ? p.audience_hint_pco : p.audience_hint)[a], icon: a === "coia" ? UI_ICONS.shield : UI_ICONS.users }))}
        />
      </ComposerStep>
      <ComposerStep index={2} title={p.step_state} done={state !== ""}>
        <ChoiceTiles<PointView["state"]>
          label={p.step_state}
          hideLabel
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          value={state}
          onChange={setState}
          tiles={POINT_STATES.map((v) => ({ value: v, title: p.state[v], sub: p.state_hint[v], signal: STATE_SIGNAL[v] }))}
        />
      </ComposerStep>
      <ComposerStep index={3} title={p.step_words} hint={p.step_words_hint} done={text !== ""}>
        <div role="group" aria-label={p.reports}>
          <p className={COMPOSE_LABEL}>{p.reports}</p>
          {received.length === 0 ? (
            <p className="text-xs text-fg-3">{p.reports_none}</p>
          ) : (
            <>
              <p className="mb-2 text-xs text-fg-3">{p.reports_hint}</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {received.map((r) => (
                  <li key={r.id} className="min-w-0">
                    <button
                      type="button"
                      aria-label={tpl(p.insert, { name: r.nom })}
                      onClick={() => take(r)}
                      className="cible-tactile flex h-full w-full items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-start transition-colors hover:border-line-strong hover:bg-surface-3"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span dir="auto" className="text-[13px] font-medium text-fg">{r.nom}</span>
                          <Pill tone={STATE_TONE[r.state]} label={m.poste.sr_states[r.state].t} size="sm" />
                        </span>
                        <span dir="auto" className="mt-0.5 line-clamp-2 block text-xs text-fg-3 [text-align:match-parent]">{r.needs || f.when(r.publishedAt)}</span>
                      </span>
                      <Icon path={UI_ICONS.plus} size={14} className="mt-0.5 shrink-0 text-fg-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div>
          <label htmlFor={`${uid}-sit`} className={COMPOSE_LABEL}>{p.situation}</label>
          <textarea id={`${uid}-sit`} dir="auto" rows={4} maxLength={POINT_LIMITS.situation} placeholder={p.situation_ph} className={`${COMPOSE_INPUT} resize-y`} value={situation} onChange={(e) => setSituation(e.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-act`} className={COMPOSE_LABEL}>{p.actions}</label>
            <textarea id={`${uid}-act`} dir="auto" rows={3} maxLength={POINT_LIMITS.line} placeholder={p.actions_ph} className={`${COMPOSE_INPUT} resize-y`} value={actions} onChange={(e) => setActions(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${uid}-ask`} className={COMPOSE_LABEL}>{p.asks[audience || "coia"]}</label>
            <textarea id={`${uid}-ask`} dir="auto" rows={3} maxLength={POINT_LIMITS.line} placeholder={(pco ? p.asks_ph_pco : p.asks_ph)[audience || "coia"]} className={`${COMPOSE_INPUT} resize-y`} value={asks} onChange={(e) => setAsks(e.target.value)} />
          </div>
        </div>
      </ComposerStep>
      <ComposerStep index={4} last title={p.step_next} done>
        <ChoiceTiles<(typeof DELAYS)[number]>
          label={p.step_next}
          hideLabel
          compact
          columns="grid-cols-2 sm:grid-cols-5"
          value={delay}
          onChange={setDelay}
          tiles={DELAYS.map((d) => ({ value: d, title: p.delay[d] }))}
        />
      </ComposerStep>
    </ComposerModal>
  );
}
