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

import { useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { hasPermission } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { ErasableKind } from "@/lib/api-client";
import { ComposerModal, ComposerStep, ComposerSummary, TextField } from "@/components/console";
import { useSave } from "@/components/console/useSave";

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
  const m = useModules();
  const e = m.registres.erase;
  const f = m.fenetres;
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const [typed, setTyped] = useState("");
  const { busy, error, clear, save } = useSave();
  const confirmed = typed.trim().toUpperCase() === id.toUpperCase();

  const effacer = () =>
    void save(() => api.removeEntity(kind, id), () => {
      showToast(tpl(e.done, { name }));
      void loadDomain();
      onClose();
      onErased();
    });

  return (
    <ComposerModal
      danger
      size="xl"
      title={tpl(e.title, { name })}
      eyebrow={f.eb.erase}
      onClose={onClose}
      onSubmit={effacer}
      submitLabel={e.yes}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={error && `${e.refused} ${error}`}
      checks={[{ key: "id", label: tpl(f.ck.typed_id, { id }), ok: confirmed }]}
      preview={<ComposerSummary code={id} title={name} />}
    >
      <ComposerStep index={1} title={name} hint={e.guard} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{tpl(e.body, { name })}</p>
      </ComposerStep>
      <ComposerStep index={2} last title={f.step.confirm} done={confirmed}>
        <TextField code spellCheck={false} label={tpl(e.type_id, { id })} value={typed} onChange={(v) => { setTyped(v.toUpperCase()); clear(); }} />
      </ComposerStep>
    </ComposerModal>
  );
}
