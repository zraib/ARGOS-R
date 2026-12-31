"use client";

import { useState } from "react";
import { useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { ComposerModal, ComposerStep, ComposerSummary, TextField } from "@/components/console";
import type { Incident } from "@/lib/types";

interface DeleteIncidentModalProps {
  incident: Incident;
  onCancel: () => void;
  /** Résout en message d'erreur, ou `null` si la suppression a abouti. */
  onConfirm: (id: string) => Promise<string | null>;
}

export function DeleteIncidentModal({ incident, onCancel, onConfirm }: DeleteIncidentModalProps) {
  const t = useDict();
  const f = useModules().fenetres;
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const exact = code === incident.id;

  const supprimer = async () => {
    setBusy(true);
    setErreur(null);
    const msg = await onConfirm(incident.id);
    if (msg) {
      setErreur(msg);
      setBusy(false);
    }
    // En cas de succès le parent démonte la fenêtre — pas de `setBusy(false)`
    // ici, qui rendrait le bouton cliquable une seconde fois pendant l'échange.
  };

  return (
    <ComposerModal
      danger
      title={t.del_title}
      eyebrow={f.eb.erase}
      onClose={onCancel}
      onSubmit={() => void supprimer()}
      submitLabel={busy ? t.del_busy : t.del_confirm}
      submitIcon={UI_ICONS.trash}
      busy={busy}
      error={erreur}
      checks={[{ key: "code", label: tpl(f.ck.typed_id, { id: incident.id }), ok: exact }]}
      preview={<ComposerSummary code={incident.id} title={incident.titre} />}
    >
      {/* Ce qui va disparaître, nommé : les suites réelles, telles que le serveur les exécute. */}
      <ComposerStep index={1} title={t.del_warning} done>
        <ul className="list-disc space-y-1 ps-4 text-[13px] leading-snug text-fg-2">
          <li>{t.del_casc_sub}</li>
          <li>{t.del_casc_orders}</li>
          <li>{t.del_casc_posts}</li>
          <li>{t.del_casc_channel}</li>
        </ul>
      </ComposerStep>
      <ComposerStep index={2} last title={f.step.confirm} done={exact}>
        {/* Une référence n'est ni un mot ni un nom : aucune correction ne la réécrit pendant la frappe. */}
        <TextField
          code
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          label={t.del_code_label}
          value={code}
          placeholder={incident.id}
          disabled={busy}
          onChange={setCode}
          onBlur={() => setTouched(true)}
          error={touched && code.length > 0 && !exact ? t.del_code_bad : null}
          hint={
            <>
              {t.del_code_help} <code className="select-all rounded bg-surface-3 px-1.5 py-0.5 font-mono font-semibold text-fg">{incident.id}</code>
            </>
          }
        />
      </ComposerStep>
    </ComposerModal>
  );
}
