"use client";

// ============================================================================
// IRIS — ouvrir un formulaire ICS
//
// On choisit l'opération documentée (parmi celles que le compte voit : la
// liste des incidents est déjà celle de sa portée), la nature du formulaire,
// et la période s'il la connaît. Le formulaire s'ouvre en brouillon, et sa
// fiche s'ouvre aussitôt pour la rédaction. L'auteur et l'heure sont ceux du
// serveur.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ICS_LIMITS, type IcsKind } from "@/lib/ics";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { KindPicker } from "./KindPicker";
import { failureText } from "./failure";

export function NewFormModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const createIcsForm = useArgos((s) => s.createIcsForm);
  const showToast = useArgos((s) => s.showToast);
  // Les opérations en cours d'abord, puis les closes : on documente aussi après coup.
  const choix = useMemo(
    () => [...incidents].sort((a, b) => Number(a.st === "closed") - Number(b.st === "closed") || a.id.localeCompare(b.id, undefined, { numeric: true })),
    [incidents],
  );
  const enCours = choix.filter((i) => i.st !== "closed");
  const [incidentId, setIncidentId] = useState<string>("");
  const [kind, setKind] = useState<IcsKind | null>(null);
  const [period, setPeriod] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Une seule opération en cours : c'est elle qu'on documente.
  const incident = incidentId || (enCours.length === 1 ? enCours[0].id : "");
  const ok = incident !== "" && kind !== null && period.trim().length <= ICS_LIMITS.period;

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const ouvrir = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!ok || busy || !kind) return;
    setBusy(true);
    setErreur(null);
    const r = await createIcsForm({ kind, incidentId: incident, ...(period.trim() ? { period: period.trim() } : {}) });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    setKind(null);
    setPeriod("");
    setIncidentId("");
    showToast(tpl(c.created, { id: r.id ?? "" }));
    onClose();
    if (r.id) onCreated(r.id);
  };

  return (
    <Modal open={open} title={c.new_title} onClose={fermer} size="lg">
      <form className="flex flex-col gap-4" onSubmit={(e) => void ouvrir(e)} noValidate>
        <div>
          <label htmlFor={`${uid}-incident`} className={LABEL}>{c.incident_label}</label>
          {choix.length === 0 ? (
            <p className={`${HINT} mt-0`}>{c.no_incident}</p>
          ) : (
            <select id={`${uid}-incident`} className={FIELD} value={incident} onChange={(e) => setIncidentId(e.target.value)}>
              {incident === "" && <option value="" disabled>—</option>}
              {choix.map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          )}
        </div>
        <div>
          {/* Libellé visible ; le groupe porte le sien pour les lecteurs d'écran. */}
          <p aria-hidden className={LABEL}>{c.kind_label}</p>
          <KindPicker label={c.kind_label} value={kind} onChange={setKind} />
        </div>
        <div>
          <label htmlFor={`${uid}-period`} className={LABEL}>{c.period_label}</label>
          <input
            id={`${uid}-period`}
            className={FIELD}
            value={period}
            maxLength={ICS_LIMITS.period}
            placeholder={c.period_ph}
            onChange={(e) => setPeriod(e.target.value)}
            aria-describedby={`${uid}-period-hint`}
          />
          <p id={`${uid}-period-hint`} className={HINT}>{c.period_hint}</p>
        </div>
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {c.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {c.submit_new}
          </button>
        </div>
      </form>
    </Modal>
  );
}
