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

import { useEffect, useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { ENGAGEMENT_LIMITS, assignBody, assignProblem, type Pick } from "@/lib/registres";
import { registresFailure } from "@/components/registres/RegistresParts";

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
  const d = useModules().registres;
  const a = d.assign;
  const t = useDict();
  const uid = useId();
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
  const indice = problem === "empty" ? a.empty : problem === "batch" ? a.batch : problem === "qty" ? a.qty_problem : null;

  const fermer = () => {
    if (!busy) onClose();
  };
  const setQty = (id: string, qty: number) => {
    setLot((l) => l.map((p) => (p.kind === "stock" && p.id === id ? { ...p, qty } : p)));
    setErreur(null);
  };
  const drop = (p: Pick) => {
    setLot((l) => l.filter((x) => !(x.kind === p.kind && x.id === p.id)));
    setErreur(null);
  };

  const engager = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (problem !== null || busy) return;
    setBusy(true);
    setErreur(null);
    const res = await assign(assignBody(incidentId, mission, lot));
    setBusy(false);
    if (!res.ok) {
      setErreur(registresFailure(res.reason, d, res.message));
      return;
    }
    const incident = incidents.find((i) => i.id === incidentId)?.label ?? incidentId;
    showToast(lot.length === 1 ? tpl(a.done_one, { label: lot[0].label, incident }) : tpl(a.done, { n: String(lot.length), incident }));
    onDone?.();
    onClose();
  };

  return (
    <Modal open title={a.title} onClose={fermer} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(e) => void engager(e)} noValidate>
        <div>
          <label htmlFor={`${uid}-incident`} className={LABEL}>{a.incident}</label>
          {loading ? (
            <p className={HINT}>{a.loading}</p>
          ) : incidents.length === 0 ? (
            <p className="rounded-lg border border-line p-3 text-sm text-fg-2">{a.no_incident}</p>
          ) : (
            <select id={`${uid}-incident`} className={FIELD} value={incidentId} required onChange={(e) => { setIncidentId(e.target.value); setErreur(null); }}>
              {incidentId === "" && <option value="" disabled>{a.incident_choose}</option>}
              {incidents.map((i) => (
                <option key={i.id} value={i.id}>{`${i.label}${i.region ? ` — ${i.region}` : ""}`}</option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label htmlFor={`${uid}-mission`} className={LABEL}>{a.mission}</label>
          <input
            id={`${uid}-mission`}
            dir="auto"
            className={FIELD}
            value={mission}
            maxLength={ENGAGEMENT_LIMITS.mission}
            placeholder={a.mission_ph}
            autoComplete="off"
            aria-describedby={`${uid}-mission-hint`}
            onChange={(e) => setMission(e.target.value)}
          />
          <p id={`${uid}-mission-hint`} className={HINT}>{a.mission_hint}</p>
        </div>

        <section aria-labelledby={`${uid}-lot`} className="flex flex-col gap-2">
          <h3 id={`${uid}-lot`} className="surtitre">{tpl(a.picks, { n: String(lot.length) })}</h3>
          {skipped > 0 && <p className={`${HINT} mt-0`}>{skipped === 1 ? a.busy_note_one : tpl(a.busy_note, { n: String(skipped) })}</p>}
          <ul className="flex max-h-[40vh] flex-col overflow-y-auto rounded-lg border border-line">
            {lot.map((p) => (
              <li key={`${p.kind}-${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line/60 px-3 py-2 last:border-b-0">
                <Pill tone={KIND_TONE[p.kind]} label={d.kind[p.kind]} size="sm" />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]"><bdi>{p.label}</bdi></p>
                  <p dir="auto" className="truncate text-xs text-fg-2 [text-align:match-parent]">
                    <bdi>{[p.detail, p.holderName].filter(Boolean).join(" · ")}</bdi>
                  </p>
                </div>
                {p.kind === "stock" && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`${uid}-qty-${p.id}`} className="sr-only">{`${a.qty} — ${p.label}`}</label>
                    <input
                      id={`${uid}-qty-${p.id}`}
                      type="number"
                      inputMode="numeric"
                      dir="ltr"
                      min={1}
                      max={p.max}
                      className={`${FIELD} w-24 tabular-nums`}
                      value={p.qty ?? 1}
                      onChange={(e) => setQty(p.id, Math.floor(Number(e.target.value) || 0))}
                    />
                    <span className="text-xs text-fg-2">{tpl(a.of_stock, { max: String(p.max ?? 0) })}</span>
                  </div>
                )}
                <button
                  type="button"
                  className="btn-discret min-h-[44px] min-w-[44px] justify-center p-0 md:min-h-[32px] md:min-w-[32px]"
                  aria-label={tpl(a.remove_pick, { label: p.label })}
                  onClick={() => drop(p)}
                  disabled={busy}
                >
                  <Icon path={UI_ICONS.close} size={14} />
                </button>
              </li>
            ))}
            {lot.length === 0 && <li className="px-3 py-3 text-sm text-fg-2">{a.empty}</li>}
          </ul>
        </section>

        {indice && <p className={`${HINT} mt-0`}>{indice}</p>}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={problem !== null || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.target} size={14} />
            {a.submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
