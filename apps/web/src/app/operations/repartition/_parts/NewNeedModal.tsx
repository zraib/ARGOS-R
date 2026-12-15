"use client";

// ============================================================================
// IRIS — inscrire un besoin dans la file du répartiteur
//
// On choisit l'opération (parmi celles que le compte voit, en cours), la
// nature et l'urgence, et on dit ce qui est demandé. Le besoin est placé au
// point de l'opération ; l'auteur et l'heure sont ceux du serveur. Inscrit, il
// est aussitôt choisi sur le bureau : les unités se classent pour lui.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { NEED_KINDS, NEED_LIMITS, URGENCIES, type QueueKind, type Urgency } from "@/lib/data/dispatch";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";

export function NewNeedModal({
  open,
  onClose,
  onCreated,
  defaultIncident,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string, incidentId: string) => void;
  /** L'opération choisie sur le bureau, proposée d'abord. */
  defaultIncident: string;
}) {
  const m = useModules();
  const c = m.conduite.dispatch;
  const t = useDict();
  const uid = useId();
  const incidents = useArgos((s) => s.incidents);
  const createNeed = useArgos((s) => s.createNeed);
  const showToast = useArgos((s) => s.showToast);
  const enCours = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);
  const [incidentId, setIncidentId] = useState("");
  const [kind, setKind] = useState<QueueKind>("logistics");
  const [urgency, setUrgency] = useState<Urgency>("high");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // L'opération choisie, sinon celle du bureau, sinon la seule en cours.
  const incident =
    incidentId || (enCours.some((i) => i.id === defaultIncident) ? defaultIncident : enCours.length === 1 ? enCours[0].id : "");
  const texte = label.trim();
  const ok = incident !== "" && texte.length > 0 && texte.length <= NEED_LIMITS.label;

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const inscrire = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!ok || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await createNeed({ kind, urgency, label: texte, incidentId: incident });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    setLabel("");
    setIncidentId("");
    showToast(tpl(c.need_created, { id: r.id ?? "" }));
    onClose();
    if (r.id) onCreated(r.id, incident);
  };

  return (
    <Modal open={open} title={c.new_need_title} onClose={fermer} size="md">
      <form className="flex flex-col gap-4" onSubmit={(e) => void inscrire(e)} noValidate>
        <div>
          <label htmlFor={`${uid}-incident`} className={LABEL}>{c.need_incident}</label>
          {enCours.length === 0 ? (
            <p className={`${HINT} mt-0`}>{c.need_no_incident}</p>
          ) : (
            <select id={`${uid}-incident`} className={FIELD} value={incident} onChange={(e) => setIncidentId(e.target.value)}>
              {incident === "" && <option value="" disabled>—</option>}
              {enCours.map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          )}
          <p className={HINT}>{c.need_point_hint}</p>
        </div>
        <div>
          {/* Libellé visible ; le groupe porte le sien pour les lecteurs d'écran. */}
          <p aria-hidden className={LABEL}>{c.need_kind}</p>
          <Segmented<QueueKind> label={c.need_kind} value={kind} onChange={setKind} options={NEED_KINDS.map((k) => ({ value: k, label: c.kinds[k] }))} />
        </div>
        <div>
          <p aria-hidden className={LABEL}>{c.need_urgency}</p>
          <Segmented<Urgency>
            label={c.need_urgency}
            value={urgency}
            onChange={setUrgency}
            options={URGENCIES.map((u) => ({ value: u, label: m.dispatch[`urg_${u}` as const] }))}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-label`} className={LABEL}>{c.need_label}</label>
          <input
            id={`${uid}-label`}
            dir="auto"
            className={FIELD}
            value={label}
            maxLength={NEED_LIMITS.label}
            placeholder={c.need_label_ph}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {c.submit_need}
          </button>
        </div>
      </form>
    </Modal>
  );
}
