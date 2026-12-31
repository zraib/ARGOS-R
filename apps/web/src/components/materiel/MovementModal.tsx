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

import { useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { AreaField, ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, Delta, FieldNote, SelectField, Stepper, TextField } from "@/components/console";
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
  const w = m.fenetres;
  const k = m.console.compose;
  const { n } = useFormat();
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

  const inscrire = async () => {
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
  const amountError =
    problem === "too_much" && item ? tpl(c.too_much, { n: n(item.stock) }) : problem === "same_count" && item && draft.amount !== null ? tpl(c.same_count, { n: n(item.stock) }) : null;
  const amount = draft.amount ?? 0;
  /** Ce que le parc comptera une fois le mouvement inscrit. */
  const after = !item || draft.amount === null ? null : draft.type === "in" ? item.stock + amount : draft.type === "adjust" ? amount : item.stock - amount;
  const incident = enCours.find((i) => i.id === draft.incidentId);
  const goes = draft.type === "transfer" ? parks.find((p) => p.unitId === draft.toUnitId)?.name : [draft.place.trim(), incident && `${incident.id} · ${incident.titre}`].filter(Boolean).join(" · ");

  return (
    <ComposerModal
      open={open}
      title={c.record_title}
      eyebrow={w.eb.stock}
      size="2xl"
      onClose={fermer}
      onSubmit={() => void inscrire()}
      submitLabel={c.submit}
      busy={busy}
      error={erreur}
      checks={[
        { key: "item", label: w.ck.item, ok: !!item },
        { key: "amount", label: draft.type === "adjust" ? w.ck.counted : w.ck.amount, ok: !!item && !["amount", "too_much", "same_count"].includes(problem ?? "") },
        ...(draft.type === "in" ? [{ key: "place", label: w.ck.source, ok: !!draft.place.trim() }] : []),
        ...(draft.type === "out" ? [{ key: "place", label: w.ck.destination, ok: !!draft.place.trim() || !!draft.incidentId }] : []),
        ...(draft.type === "transfer" ? [{ key: "place", label: w.ck.park, ok: !!draft.toUnitId && draft.toUnitId !== source }] : []),
        ...(draft.type === "adjust" ? [{ key: "note", label: w.ck.reason, ok: !!draft.note.trim() }] : []),
      ]}
      preview={
        <ComposerSummary
          code={item?.id}
          title={item?.desig ?? w.no_item}
          facts={[
            { label: c.f_type, value: typeLabel(draft.type) },
            { label: c.f_park, value: sourcePark?.name ?? "—" },
            ...(item ? [{ label: w.stock_after, value: after === null ? n(item.stock) : <Delta from={n(item.stock)} to={n(after)} />, signal: after !== null && after < item.threshold ? ("crit" as const) : undefined }] : []),
            ...(draft.type === "adjust" ? [] : [{ label: draft.type === "in" ? c.f_source : draft.type === "transfer" ? c.f_to_park : c.f_dest, value: <span dir="auto">{goes || "—"}</span> }]),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.f_type} done>
        <ChoiceTiles<MovementType>
          label={c.f_type}
          hideLabel
          compact
          columns="grid-cols-2 sm:grid-cols-4"
          tiles={MOVEMENT_TYPES.map((v) => ({ value: v, title: typeLabel(v), sub: w.movement_sub[v] }))}
          value={draft.type}
          onChange={(type) => edit({ type, amount: null })}
        />
      </ComposerStep>
      <ComposerStep index={2} title={w.step.item} done={!!item}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {park ? (
            // Le parc dont le compte répond : il n'en choisit pas d'autre.
            <div className="min-w-0">
              <p className="mb-1.5 text-xs font-medium text-fg-2">{c.f_park}</p>
              <p className="flex min-h-10 items-center text-sm font-medium text-fg">{sourcePark?.name ?? park}</p>
            </div>
          ) : (
            <SelectField
              label={c.f_park}
              value={source}
              onChange={(v) => {
                setParkId(v);
                edit({ itemId: "", toUnitId: "" });
              }}
              options={withItems.map((p) => ({ value: p.unitId, label: p.name }))}
            />
          )}
          {source !== "" && items.length === 0 ? (
            <FieldNote>{c.no_items}</FieldNote>
          ) : (
            <SelectField
              label={c.f_item}
              value={draft.itemId}
              disabled={source === ""}
              onChange={(itemId) => edit({ itemId })}
              hint={item && tpl(c.in_stock, { n: n(item.stock) })}
              options={items.map((i) => ({ value: i.id, label: i.desig }))}
            />
          )}
        </div>
      </ComposerStep>
      <ComposerStep index={3} title={draft.type === "adjust" ? c.f_counted : c.f_qty} hint={draft.type === "adjust" ? c.hint_adjust : undefined} done={draft.amount !== null && !amountError && problem !== "amount"}>
        <div className="sm:max-w-[280px]">
          <Stepper hideLabel label={draft.type === "adjust" ? c.f_counted : c.f_qty} value={amount} max={MOVEMENT_LIMITS.qty} onChange={(v) => edit({ amount: v })} />
          {amountError && <FieldNote error>{amountError}</FieldNote>}
        </div>
      </ComposerStep>
      {draft.type !== "adjust" && (
        <ComposerStep index={4} title={draft.type === "in" ? c.f_source : draft.type === "transfer" ? c.f_to_park : c.f_dest} hint={draft.type === "out" ? c.hint_out : draft.type === "transfer" ? c.hint_transfer : undefined} done={!!goes}>
          {draft.type === "in" && <TextField label={c.f_source} value={draft.place} maxLength={MOVEMENT_LIMITS.place} placeholder={c.f_source_ph} onChange={(place) => edit({ place })} />}
          {draft.type === "out" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label={c.f_dest} value={draft.place} maxLength={MOVEMENT_LIMITS.place} placeholder={c.f_dest_ph} onChange={(place) => edit({ place })} />
              {enCours.length > 0 && <SelectField label={c.f_incident} value={draft.incidentId} none={c.f_incident_none} onChange={(incidentId) => edit({ incidentId })} options={enCours.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />}
            </div>
          )}
          {draft.type === "transfer" && <SelectField label={c.f_to_park} value={draft.toUnitId} onChange={(toUnitId) => edit({ toUnitId })} options={targets.map((p) => ({ value: p.unitId, label: p.name }))} />}
        </ComposerStep>
      )}
      <ComposerStep index={draft.type === "adjust" ? 4 : 5} last title={draft.type === "adjust" ? c.f_reason : c.f_note} optional={draft.type === "adjust" ? undefined : k.optional} done={!!draft.note.trim()}>
        <AreaField hideLabel label={draft.type === "adjust" ? c.f_reason : c.f_note} value={draft.note} rows={2} maxLength={MOVEMENT_LIMITS.note} placeholder={c.f_note_ph} onChange={(note) => edit({ note })} />
      </ComposerStep>
    </ComposerModal>
  );
}
