"use client";

// ============================================================================
// IRIS — inscrire un mouvement de stock (ADR 0025)
//
// On choisit la nature (entrée, sortie, transfert, correction), le parc et
// l'article, puis la quantité, ou le stock compté pour une correction. Une
// entrée dit d'où vient le matériel, une sortie où il va (ou pour quel
// incident), un transfert quel parc le reçoit, une correction pourquoi.
// Le Responsable Équipement n'a qu'un parc, le sien : il est posé d'office.
// Le serveur vérifie tout de nouveau ; l'auteur et l'heure sont les siens.
// ============================================================================

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Segmented } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import {
  MOVEMENT_LIMITS,
  MOVEMENT_TYPES,
  draftProblem,
  movementBody,
  parksOf,
  type MovementDraft,
  type MovementType,
} from "@/lib/inventory";
import type { InventoryFailure } from "@/lib/store/slices/inventory";
import type { CapaciteDict } from "@/lib/i18n/areas/capacite.fr";

/** La phrase qui dit pourquoi l'enregistrement n'a pas abouti. */
function failureText(reason: InventoryFailure, c: CapaciteDict["equip"]): string {
  if (reason === "denied") return c.err_denied;
  if (reason === "invalid") return c.err_invalid;
  if (reason === "missing") return c.err_missing;
  if (reason === "conflict") return c.err_conflict;
  return c.err_network;
}

const EMPTY = (type: MovementType = "out"): MovementDraft => ({ type, itemId: "", amount: null, place: "", toUnitId: "", incidentId: "", note: "" });

export function MovementModal({
  open,
  onClose,
  park,
  parkNames,
}: {
  open: boolean;
  onClose: () => void;
  /** Le seul parc où le compte inscrit (Responsable Équipement) ; `null` : tous. */
  park: string | null;
  /** Les parcs que le serveur nomme (`InventoryBoardView.parks`). */
  parkNames: readonly { unitId: string; name: string; held: boolean }[];
}) {
  const m = useModules();
  const c = m.capacite.equip;
  const t = useDict();
  const f = useFormat();
  const uid = useId();
  const equipment = useArgos((s) => s.catalog.equipment);
  const incidents = useArgos((s) => s.incidents);
  const recordMovement = useArgos((s) => s.recordMovement);
  const showToast = useArgos((s) => s.showToast);

  const parks = useMemo(() => parksOf(equipment, parkNames), [equipment, parkNames]);
  const enCours = useMemo(() => incidents.filter((i) => i.st !== "closed"), [incidents]);
  const [draft, setDraft] = useState<MovementDraft>(EMPTY());
  const [parkId, setParkId] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Le parc imposé, sinon celui choisi, sinon le seul qui a des articles.
  // On n'inscrit que dans un parc qu'on tient ; un transfert part vers n'importe quel parc visible.
  const held = new Set(parkNames.filter((p) => p.held).map((p) => p.unitId));
  const withItems = parks.filter((p) => p.items.length > 0 && held.has(p.unitId));
  const source = park ?? (parkId || (withItems.length === 1 ? withItems[0].unitId : ""));
  const sourcePark = parks.find((p) => p.unitId === source);
  const items = sourcePark?.items ?? [];
  const item = items.find((i) => i.id === draft.itemId);
  const problem = draftProblem(draft, item);
  const targets = parks.filter((p) => p.unitId !== source);

  const edit = (patch: Partial<MovementDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (busy) return;
    setErreur(null);
    onClose();
  };
  const reset = () => {
    setDraft((d) => EMPTY(d.type));
    setParkId("");
  };

  const inscrire = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (problem || busy) return;
    setBusy(true);
    setErreur(null);
    const r = await recordMovement(movementBody(draft));
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    showToast(tpl(c.recorded, { id: r.id ?? "" }));
    reset();
    onClose();
  };

  const typeLabel = (k: MovementType) => (k === "in" ? m.equip.mv_in : k === "out" ? m.equip.mv_out : k === "transfer" ? m.equip.mv_transfer : c.mv_adjust);
  const amountHint =
    problem === "too_much" && item ? tpl(c.too_much, { n: f.n(item.stock) }) : problem === "same_count" && item ? tpl(c.same_count, { n: f.n(item.stock) }) : null;

  return (
    <Modal open={open} title={c.record_title} onClose={fermer} size="md">
      <form className="flex flex-col gap-4" onSubmit={(e) => void inscrire(e)} noValidate>
        <div>
          <p aria-hidden className={LABEL}>{c.f_type}</p>
          <Segmented<MovementType>
            label={c.f_type}
            value={draft.type}
            onChange={(type) => edit({ type, amount: null })}
            options={MOVEMENT_TYPES.map((k) => ({ value: k, label: typeLabel(k) }))}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            {park ? (
              <>
                <p className={LABEL}>{c.f_park}</p>
                {/* Le parc dont le compte répond : il n'en choisit pas d'autre. */}
                <p className="flex min-h-[38px] items-center text-sm font-medium text-fg">{sourcePark?.name ?? park}</p>
              </>
            ) : (
              <label htmlFor={`${uid}-park`} className={LABEL}>{c.f_park}</label>
            )}
            {!park && (
              <select
                id={`${uid}-park`}
                className={FIELD}
                value={source}
                onChange={(e) => {
                  setParkId(e.target.value);
                  edit({ itemId: "", toUnitId: "" });
                }}
              >
                {source === "" && <option value="" disabled>—</option>}
                {withItems.map((p) => (
                  <option key={p.unitId} value={p.unitId}>{p.name}</option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label htmlFor={`${uid}-item`} className={LABEL}>{c.f_item}</label>
            {source !== "" && items.length === 0 ? (
              <p className={`${HINT} mt-0`}>{c.no_items}</p>
            ) : (
              <select id={`${uid}-item`} className={FIELD} value={draft.itemId} disabled={source === ""} onChange={(e) => edit({ itemId: e.target.value })}>
                {draft.itemId === "" && <option value="" disabled>—</option>}
                {items.map((i) => (
                  <option key={i.id} value={i.id}>{i.desig}</option>
                ))}
              </select>
            )}
            {item && <p className={HINT}>{tpl(c.in_stock, { n: f.n(item.stock) })}</p>}
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-amount`} className={LABEL}>{draft.type === "adjust" ? c.f_counted : c.f_qty}</label>
          <input
            id={`${uid}-amount`}
            className={`${FIELD} tabular-nums sm:w-40`}
            type="number"
            inputMode="numeric"
            min={draft.type === "adjust" ? 0 : 1}
            max={MOVEMENT_LIMITS.qty}
            value={draft.amount ?? ""}
            aria-describedby={amountHint ? `${uid}-amount-hint` : undefined}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              edit({ amount: v === null || Number.isNaN(v) ? null : v });
            }}
          />
          {draft.type === "adjust" && !amountHint && <p className={HINT}>{c.hint_adjust}</p>}
          {amountHint && (
            <p id={`${uid}-amount-hint`} className={`${HINT} text-red-700 dark:text-danger-400`}>
              {amountHint}
            </p>
          )}
        </div>

        {draft.type === "in" && (
          <div>
            <label htmlFor={`${uid}-place`} className={LABEL}>{c.f_source}</label>
            <input id={`${uid}-place`} dir="auto" className={FIELD} value={draft.place} maxLength={MOVEMENT_LIMITS.place} placeholder={c.f_source_ph} onChange={(e) => edit({ place: e.target.value })} />
          </div>
        )}

        {draft.type === "out" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`${uid}-place`} className={LABEL}>{c.f_dest}</label>
              <input id={`${uid}-place`} dir="auto" className={FIELD} value={draft.place} maxLength={MOVEMENT_LIMITS.place} placeholder={c.f_dest_ph} onChange={(e) => edit({ place: e.target.value })} />
              <p className={HINT}>{c.hint_out}</p>
            </div>
            {enCours.length > 0 && (
              <div>
                <label htmlFor={`${uid}-incident`} className={LABEL}>{c.f_incident}</label>
                <select id={`${uid}-incident`} className={FIELD} value={draft.incidentId} onChange={(e) => edit({ incidentId: e.target.value })}>
                  <option value="">{c.f_incident_none}</option>
                  {enCours.map((i) => (
                    <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {draft.type === "transfer" && (
          <div>
            <label htmlFor={`${uid}-to`} className={LABEL}>{c.f_to_park}</label>
            <select id={`${uid}-to`} className={FIELD} value={draft.toUnitId} onChange={(e) => edit({ toUnitId: e.target.value })}>
              {draft.toUnitId === "" && <option value="" disabled>—</option>}
              {targets.map((p) => (
                <option key={p.unitId} value={p.unitId}>{p.name}</option>
              ))}
            </select>
            <p className={HINT}>{c.hint_transfer}</p>
          </div>
        )}

        <div>
          <label htmlFor={`${uid}-note`} className={LABEL}>{draft.type === "adjust" ? c.f_reason : c.f_note}</label>
          <textarea
            id={`${uid}-note`}
            dir="auto"
            rows={2}
            className={`${FIELD} resize-y`}
            value={draft.note}
            maxLength={MOVEMENT_LIMITS.note}
            placeholder={c.f_note_ph}
            onChange={(e) => edit({ note: e.target.value })}
          />
        </div>

        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={problem !== null || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {c.submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}
