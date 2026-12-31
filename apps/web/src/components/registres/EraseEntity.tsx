"use client";

// ============================================================================
// IRIS — effacer une unité, un établissement, un abri ou un site mortuaire
// (ADR 0032)
//
// Le bouton n'apparaît que si la matrice donne le droit d'archiver le module
// de l'entité. La confirmation demande de taper l'identifiant : le geste ne
// se défait pas. Le serveur refuse tant que l'entité tient quelque chose
// (personnes, véhicules, engagements, missions, comptes) et dit quoi ; ce
// motif est montré tel quel.
// ============================================================================

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { hasPermission } from "@/lib/permissions";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD_CODE, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import type { ErasableKind } from "@/lib/api-client";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";

/** La permission qui garde l'effacement de chaque nature d'entité (celle du serveur). */
export const ERASE_PERMISSION: Record<ErasableKind, string> = {
  unit: "units:archive",
  hospital: "hospinet:archive",
  shelter: "shelters:archive",
  morgue: "morgue:archive",
};

export function useCanErase(kind: ErasableKind): boolean {
  const permissions = useArgos((s) => s.permissions);
  return hasPermission(permissions, ERASE_PERMISSION[kind]);
}

export function EraseEntityButton({
  kind,
  id,
  name,
  onErased,
  className = "",
}: {
  kind: ErasableKind;
  id: string;
  name: string;
  /** Après l'effacement : quitter la fiche, relire la liste. */
  onErased: () => void;
  className?: string;
}) {
  const d = useModules().registres;
  const canErase = useCanErase(kind);
  const [open, setOpen] = useState(false);
  if (!canErase) return null;
  return (
    <>
      <button type="button" className={`btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px] ${className}`} onClick={() => setOpen(true)}>
        <Icon path={UI_ICONS.trash} size={14} />
        {d.erase.button}
      </button>
      {open && <EraseEntityModal kind={kind} id={id} name={name} onClose={() => setOpen(false)} onErased={onErased} />}
    </>
  );
}

export function EraseEntityModal({ kind, id, name, onClose, onErased }: { kind: ErasableKind; id: string; name: string; onClose: () => void; onErased: () => void }) {
  const d = useModules().registres;
  const e = d.erase;
  const t = useDict();
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const pret = typed.trim().toUpperCase() === id.toUpperCase();

  const fermer = () => {
    if (!busy) onClose();
  };
  const effacer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await api.removeEntity(kind, id);
      if (res.error || !res.response.ok) {
        setBusy(false);
        setErreur(registresFailure(failureOf(res.response.status), d, messageOf(res.error)));
        return;
      }
    } catch {
      setBusy(false);
      setErreur(d.err_network);
      return;
    }
    setBusy(false);
    showToast(tpl(e.done, { name }));
    void loadDomain();
    onClose();
    onErased();
  };

  return (
    <Modal open title={tpl(e.title, { name })} onClose={fermer} size="sm">
      <form className="flex flex-col gap-4" onSubmit={(ev) => void effacer(ev)} noValidate>
        <p className="text-sm leading-relaxed text-fg">{tpl(e.body, { name })}</p>
        <p className={`${HINT} mt-0`}>{e.guard}</p>
        <div>
          <label htmlFor={`${uid}-id`} className={LABEL}>{tpl(e.type_id, { id })}</label>
          <input
            id={`${uid}-id`}
            dir="ltr"
            className={`${FIELD_CODE} uppercase`}
            value={typed}
            autoComplete="off"
            spellCheck={false}
            onChange={(ev) => { setTyped(ev.target.value); setErreur(null); }}
          />
        </div>
        {erreur && (
          <div role="alert" className="rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm font-semibold text-fg">{e.refused}</p>
            <FieldError>{erreur}</FieldError>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-danger text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.trash} size={14} />
            {e.yes}
          </button>
        </div>
      </form>
    </Modal>
  );
}
