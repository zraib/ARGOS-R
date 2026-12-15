"use client";

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { CAPABILITIES, CAP_LABELS } from "@/lib/reco";
import { choiceCls } from "@/components/incidents/wizard/styles";

// ============================================================================
// « Demander un moyen » — le sens MONTANT de la file (ADR 0007, lot P2-a)
//
// Jusqu'ici la file du répartiteur était strictement descendante : elle était
// alimentée par des données de démonstration, et un hôpital saturé ou un abri
// à court d'eau n'avait aucun geste pour réclamer quoi que ce soit. Le champ
// `needs` d'un abri était un texte libre que personne ne consommait.
//
// La demande emprunte la MÊME boucle qu'un ordre — c'est tout l'intérêt d'un
// objet unique : le demandeur voit son état évoluer, la conduite l'accepte ou
// la refuse avec motif, et la trace est identique.
//
// Le catalogue de capacités est celui du moteur de recommandation
// (`lib/reco.ts`) : demander « eau » signifie exactement la même chose des deux
// côtés de la file, et la reco sait déjà classer les unités qui la portent.
// ============================================================================

const URGENCIES = ["low", "medium", "high"] as const;

export function RequestResource({ entityLabel }: { entityLabel: string }) {
  const t = useDict();
  const ms = useModules().operations.missions;
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const busy = useArgos((s) => s.missionBusy);
  const request = useArgos((s) => s.requestResource);
  const outbox = useArgos((s) => s.missionOutbox);
  const showToast = useArgos((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [incidentId, setIncidentId] = useState("");
  const [capability, setCapability] = useState("");
  const [urgency, setUrgency] = useState<(typeof URGENCIES)[number]>("medium");
  const [note, setNote] = useState("");
  const capNames = useModules().conduite.dispatch.caps;

  /** Incidents encore ouverts : on ne demande pas de renfort pour un incident clos. */
  const openIncidents = useMemo(() => incidents.filter((i) => !i.archived && i.st !== "closed"), [incidents]);

  /** Mes demandes en cours — le suivi promis par la boucle. */
  const mine = useMemo(() => outbox.filter((m) => m.kind === "resource_request"), [outbox]);

  const canSubmit = incidentId !== "" && capability !== "";

  const submit = async () => {
    if (!canSubmit || busy) return;
    const capLabel = CAP_LABELS[capability as keyof typeof CAP_LABELS] ?? capability;
    const ok = await request({
      incidentId,
      label: `${entityLabel} — ${capLabel}${note.trim() ? ` · ${note.trim()}` : ""}`,
      capability,
      urgency,
    });
    showToast(ok ? t.rq_sent : t.rq_failed);
    if (ok) {
      setOpen(false);
      setCapability("");
      setNote("");
    }
  };

  const labelCls = "mb-1 block text-xs font-semibold text-fg-2";
  // 16 px sur mobile : sous ce seuil iOS zoome au focus et décale la modale.
  const fieldCls = "input-champ text-base md:text-sm";

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => setOpen(true)}>
          <Icon path={UI_ICONS.send} size={14} /> {t.rq_ask}
        </button>
        {mine.length > 0 && <span className="text-xs tabular-nums text-fg-2">{tpl(ms.requests_pending, { n: mine.length })}</span>}
      </div>

      <Modal open={open} title={t.rq_title} onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div>
            <label className={labelCls} htmlFor={`${uid}-inc`}>{t.rq_incident}</label>
            <select id={`${uid}-inc`} className={fieldCls} value={incidentId} required onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">{ms.choose}</option>
              {openIncidents.map((i) => (
                <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls} htmlFor={`${uid}-cap`}>{t.rq_capability}</label>
            <select id={`${uid}-cap`} className={fieldCls} value={capability} required onChange={(e) => setCapability(e.target.value)}>
              <option value="">{ms.choose}</option>
              {CAPABILITIES.map((key) => (
                <option key={key} value={key}>{capNames[key]}</option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className={labelCls}>{t.rq_urgency}</legend>
            <div className="grid grid-cols-3 gap-2">
              {URGENCIES.map((u) => (
                <button key={u} type="button" aria-pressed={urgency === u} onClick={() => setUrgency(u)} className={choiceCls(urgency === u)}>
                  {u === "low" ? t.rq_low : u === "medium" ? t.rq_medium : t.rq_high}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label className={labelCls} htmlFor={`${uid}-note`}>{t.rq_note}</label>
            <input id={`${uid}-note`} className={fieldCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {!canSubmit && <p className="me-auto text-xs text-fg-3">{ms.request_need}</p>}
            <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => setOpen(false)}>{t.cancel}</button>
            <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={!canSubmit || busy} aria-busy={busy}>
              {t.rq_send}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
