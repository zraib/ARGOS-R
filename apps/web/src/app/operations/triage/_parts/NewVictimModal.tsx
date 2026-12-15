"use client";

// ============================================================================
// IRIS — enregistrer une victime triée
//
// Le numéro de l'étiquette, la catégorie, le point de tri : rien d'autre n'est
// demandé. L'auteur et l'heure sont ceux du serveur. Le dernier point choisi
// est repris à l'ouverture suivante : au poste de tri, les fiches se suivent.
// ============================================================================

import { useEffect, useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { COLOR_ORDER, TRIAGE_LIMITS, tagTaken, type TriageColor } from "@/lib/triage";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import { ColorPicker } from "./ColorPicker";
import { failureText } from "./failure";

/** Le dernier point de tri choisi, gardé d'une fiche à l'autre. */
let dernierPoint = "";

export function NewVictimModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const m = useModules();
  const c = m.conduite.triage;
  const id = useId();
  const board = useArgos((s) => s.triageBoard);
  const record = useArgos((s) => s.recordTriageVictim);
  const showToast = useArgos((s) => s.showToast);
  const ouverts = (board?.points ?? []).filter((p) => p.open);
  const [tag, setTag] = useState("");
  const [color, setColor] = useState<TriageColor | null>(null);
  const [pointId, setPointId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // À l'ouverture : le dernier point choisi s'il est encore ouvert, sinon le premier.
  useEffect(() => {
    if (!open) return;
    setPointId((courant) => {
      const garde = [courant, dernierPoint].find((x) => x && ouverts.some((p) => p.id === x));
      return garde ?? ouverts[0]?.id ?? "";
    });
    // Relu à l'ouverture seulement : un point ouvert ailleurs pendant la saisie ne change pas le choix.
  }, [open]);

  const prise = board ? tagTaken(board.victims, tag) : null;
  const ok = tag.trim() !== "" && tag.trim().length <= TRIAGE_LIMITS.tag && !prise && color !== null && pointId !== "" && note.trim().length <= TRIAGE_LIMITS.note;

  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!ok || busy || color === null) return;
    setBusy(true);
    setErreur(null);
    const r = await record({ tag: tag.trim(), color, pointId, ...(note.trim() ? { note: note.trim() } : {}) });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    dernierPoint = pointId;
    showToast(tpl(c.recorded, { tag: tag.trim() }));
    setTag("");
    setColor(null);
    setNote("");
    onClose();
  };

  return (
    <Modal open={open} title={c.new_victim} onClose={fermer} size="md">
      {ouverts.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fg-2">{c.no_open_point}</p>
          <div className="flex justify-end">
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer}>
              {c.cancel}
            </button>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => void enregistrer(e)} noValidate>
          <div>
            <label htmlFor={`${id}-tag`} className={LABEL}>{c.tag_label}</label>
            <input
              id={`${id}-tag`}
              dir="ltr"
              className={`${FIELD} font-mono uppercase placeholder:normal-case`}
              value={tag}
              maxLength={TRIAGE_LIMITS.tag}
              placeholder={c.tag_ph}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={prise !== null}
              aria-describedby={`${id}-tag-hint`}
              onChange={(e) => setTag(e.target.value)}
              autoFocus
            />
            {prise ? (
              <FieldError id={`${id}-tag-hint`}>{tpl(c.tag_taken, { id: prise.id })}</FieldError>
            ) : (
              <p id={`${id}-tag-hint`} className={HINT}>{c.tag_hint}</p>
            )}
          </div>
          <div>
            <p aria-hidden className={LABEL}>{c.color_label}</p>
            <ColorPicker label={c.color_label} colors={COLOR_ORDER} value={color} onChange={setColor} />
          </div>
          <div>
            <label htmlFor={`${id}-point`} className={LABEL}>{c.point_label}</label>
            <select id={`${id}-point`} className={FIELD} value={pointId} onChange={(e) => setPointId(e.target.value)}>
              {ouverts.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-note`} className={LABEL}>{c.note_label}</label>
            <textarea
              id={`${id}-note`}
              dir="auto"
              rows={2}
              className={`${FIELD} resize-y`}
              value={note}
              maxLength={TRIAGE_LIMITS.note}
              placeholder={c.note_ph}
              onChange={(e) => setNote(e.target.value)}
            />
            <p className={`${HINT} text-end tabular-nums`}>{tpl(c.chars, { n: note.length, max: TRIAGE_LIMITS.note })}</p>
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
      )}
    </Modal>
  );
}
