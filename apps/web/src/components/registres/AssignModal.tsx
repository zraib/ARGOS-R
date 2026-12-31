"use client";

// ============================================================================
// IRIS — engager un lot de ressources sur un incident ouvert (ADR 0032)
//
// Le lot vient de l'écran qui l'ouvre (des personnes, des véhicules, du
// matériel choisis dans une liste). On choisit l'incident parmi ceux que le
// compte voit, on écrit la mission, on règle la quantité de matériel. Le
// serveur engage tout ou rien : une personne déjà engagée, un stock trop
// court, et il dit laquelle.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { ENGAGEMENT_LIMITS, assignBody, assignProblem, type Pick } from "@/lib/registres";
import { registresFailure } from "@/components/registres/RegistresParts";
import { ComposerModal, ComposerStep, ComposerSummary, FieldNote, SelectField, Stepper, TextField } from "@/components/console";

const KIND_TONE = { person: "blue", vehicle: "purple", stock: "amber" } as const;

export function AssignModal({
  picks,
  onClose,
  onDone,
  incidentId: preset,
  skipped = 0,
}: {
  picks: readonly Pick[];
  onClose: () => void;
  /** Après un engagement réussi (vider la sélection de l'écran). */
  onDone?: () => void;
  /** L'incident proposé d'avance (depuis la fiche d'un incident). */
  incidentId?: string;
  /** Combien de lignes choisies ont été laissées de côté (déjà engagées, indisponibles). */
  skipped?: number;
}) {
  const m = useModules();
  const d = m.registres;
  const a = d.assign;
  const f = m.fenetres;
  const board = useArgos((s) => s.engagementsBoard);
  const boardStatus = useArgos((s) => s.boardStatus);
  const permissions = useArgos((s) => s.permissions);
  const loadEngagements = useArgos((s) => s.loadEngagements);
  const assign = useArgos((s) => s.assignResources);
  const showToast = useArgos((s) => s.showToast);

  const [lot, setLot] = useState<Pick[]>(() => picks.map((p) => ({ ...p })));
  const [incidentId, setIncidentId] = useState(preset ?? "");
  const [mission, setMission] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    void loadEngagements();
  }, [permissions, loadEngagements]);

  const incidents = (board?.incidents ?? []).filter((i) => i.open);
  const loading = !board && (boardStatus === "idle" || boardStatus === "loading");
  const problem = assignProblem(incidentId, lot);
  const incident = incidents.find((i) => i.id === incidentId);

  const setQty = (id: string, qty: number) => {
    setLot((l) => l.map((p) => (p.kind === "stock" && p.id === id ? { ...p, qty } : p)));
    setErreur(null);
  };
  const drop = (p: Pick) => {
    setLot((l) => l.filter((x) => !(x.kind === p.kind && x.id === p.id)));
    setErreur(null);
  };

  const engager = async () => {
    if (problem !== null || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await assign(assignBody(incidentId, mission, lot));
    setBusy(false);
    if (!res.ok) {
      setErreur(registresFailure(res.reason, d, res.message));
      return;
    }
    showToast(lot.length === 1 ? tpl(a.done_one, { label: lot[0].label, incident: incident?.label ?? incidentId }) : tpl(a.done, { n: String(lot.length), incident: incident?.label ?? incidentId }));
    onDone?.();
    onClose();
  };

  return (
    <ComposerModal
      title={a.title}
      eyebrow={f.eb.engage}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void engager()}
      submitLabel={a.submit}
      submitIcon={UI_ICONS.target}
      busy={busy}
      error={erreur}
      checks={[
        { key: "incident", label: f.ck.incident, ok: incidentId !== "" },
        { key: "lot", label: f.ck.lot, ok: lot.length > 0 },
        ...(lot.length > ENGAGEMENT_LIMITS.batch ? [{ key: "batch", label: a.batch, ok: false }] : []),
        ...(lot.some((p) => p.kind === "stock") ? [{ key: "qty", label: f.ck.qty, ok: problem !== "qty" }] : []),
      ]}
      preview={
        <ComposerSummary
          code={incidentId || undefined}
          title={incident?.label ?? a.incident_choose}
          facts={[
            { label: a.mission, value: <span dir="auto">{mission.trim() || "—"}</span> },
            ...(["person", "vehicle", "stock"] as const).flatMap((kind) => {
              const count = lot.filter((p) => p.kind === kind).length;
              return count > 0 ? [{ label: d.kind[kind], value: String(count) }] : [];
            }),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={f.step.where} hint={f.hint.where} done={incidentId !== ""}>
        {loading ? (
          <FieldNote>{a.loading}</FieldNote>
        ) : incidents.length === 0 ? (
          <p className="rounded-lg border border-line p-3 text-sm text-fg-2">{a.no_incident}</p>
        ) : (
          <SelectField
            label={a.incident}
            value={incidentId}
            choose={a.incident_choose}
            onChange={(v) => { setIncidentId(v); setErreur(null); }}
            options={incidents.map((i) => ({ value: i.id, label: `${i.label}${i.region ? ` — ${i.region}` : ""}` }))}
          />
        )}
        <TextField label={a.mission} value={mission} maxLength={ENGAGEMENT_LIMITS.mission} placeholder={a.mission_ph} hint={a.mission_hint} onChange={setMission} />
      </ComposerStep>
      <ComposerStep index={2} last title={tpl(a.picks, { n: String(lot.length) })} hint={skipped > 0 ? (skipped === 1 ? a.busy_note_one : tpl(a.busy_note, { n: String(skipped) })) : undefined} done={lot.length > 0 && problem !== "qty"}>
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {lot.map((p) => (
            <li key={`${p.kind}-${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <Pill tone={KIND_TONE[p.kind]} label={d.kind[p.kind]} size="sm" />
              <div className="min-w-0 flex-1">
                <p dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{p.label}</bdi></p>
                <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                  <bdi>{[p.detail, p.holderName].filter(Boolean).join(" · ")}</bdi>
                </p>
              </div>
              <button type="button" className="btn-discret cible-tactile shrink-0 justify-center px-2" aria-label={tpl(a.remove_pick, { label: p.label })} onClick={() => drop(p)} disabled={busy}>
                <Icon path={UI_ICONS.close} size={14} />
              </button>
              {p.kind === "stock" && (
                <div className="w-full sm:max-w-[260px]">
                  <Stepper label={`${a.qty} (${tpl(a.of_stock, { max: String(p.max ?? 0) })})`} value={p.qty ?? 1} min={1} max={p.max} onChange={(v) => setQty(p.id, v)} />
                </div>
              )}
            </li>
          ))}
          {lot.length === 0 && <li className="px-3 py-3 text-sm text-fg-2">{a.empty}</li>}
        </ul>
      </ComposerStep>
    </ComposerModal>
  );
}
