"use client";

// ============================================================================
// IRIS — ouvrir, renommer ou retirer un point de tri
//
// Fermer et rouvrir un point se font d'un geste depuis sa carte (rien ne s'y
// perd) ; retirer un point demande une confirmation, et seulement s'il n'a
// aucune fiche.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { TRIAGE_LIMITS, pointNameTaken, type TriagePoint } from "@/lib/triage";
import { FIELD, FieldError, LABEL } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";

export type PointModalMode = { kind: "new" } | { kind: "rename"; point: TriagePoint } | { kind: "remove"; point: TriagePoint };

export function PointModal({ mode, onClose }: { mode: PointModalMode; onClose: () => void }) {
  const c = useModules().conduite.triage;
  const id = useId();
  const board = useArgos((s) => s.triageBoard);
  const points = board?.points ?? [];
  const openPoint = useArgos((s) => s.openTriagePoint);
  const changePoint = useArgos((s) => s.changeTriagePoint);
  const deletePoint = useArgos((s) => s.deleteTriagePoint);
  const showToast = useArgos((s) => s.showToast);
  const [name, setName] = useState(mode.kind === "rename" ? mode.point.name : "");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const except = mode.kind === "new" ? undefined : mode.point.id;
  // Un point fermé peut porter le nom d'un point ouvert : le serveur ne compare que les ouverts.
  const vérifie = mode.kind === "new" || (mode.kind === "rename" && mode.point.open);
  const pris = vérifie && pointNameTaken(points, name, except);
  const inchangé = mode.kind === "rename" && name.replace(/\s+/g, " ").trim() === mode.point.name;
  const ok = name.trim() !== "" && name.trim().length <= TRIAGE_LIMITS.name && !pris;

  const fermer = () => {
    if (busy) return;
    onClose();
  };

  const jouer = async (geste: () => Promise<{ ok: true } | { ok: false; reason: Parameters<typeof failureText>[0] }>, toast: string) => {
    setBusy(true);
    setErreur(null);
    const r = await geste();
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    showToast(toast);
    onClose();
  };

  const valider = (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (busy) return;
    if (mode.kind === "remove") {
      void jouer(() => deletePoint(mode.point.id), c.point_removed);
      return;
    }
    if (!ok) return;
    if (mode.kind === "new") void jouer(() => openPoint(name.trim()), c.point_opened);
    else if (inchangé) onClose();
    else void jouer(() => changePoint(mode.point.id, { name: name.trim() }), c.renamed);
  };

  const titre =
    mode.kind === "new" ? c.new_point : tpl(mode.kind === "rename" ? c.rename_title : c.remove_point_title, { name: mode.point.name });

  return (
    <Modal open title={titre} onClose={fermer} size="sm">
      <form className="flex flex-col gap-4" onSubmit={valider} noValidate>
        {mode.kind === "remove" ? (
          <p className="text-sm leading-relaxed text-fg">{c.remove_point_body}</p>
        ) : (
          <div>
            <label htmlFor={`${id}-name`} className={LABEL}>{c.point_name_label}</label>
            <input
              id={`${id}-name`}
              dir="auto"
              className={FIELD}
              value={name}
              maxLength={TRIAGE_LIMITS.name}
              placeholder={c.point_name_ph}
              aria-invalid={pris}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {pris && <FieldError>{c.point_name_taken}</FieldError>}
          </div>
        )}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {c.cancel}
          </button>
          {mode.kind === "remove" ? (
            <button type="submit" className="btn-danger text-sm max-lg:min-h-[44px]" disabled={busy} aria-busy={busy}>
              <Icon path={UI_ICONS.trash} size={14} />
              {c.remove_yes}
            </button>
          ) : (
            <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!ok || busy} aria-busy={busy}>
              <Icon path={UI_ICONS.check} size={14} />
              {mode.kind === "new" ? c.submit_point : c.submit_rename}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}
