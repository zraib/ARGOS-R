"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useArgos, useDict, useModules } from "@/lib/store";
import { nearestIncident } from "@/lib/posts";
import { labelValue, tpl } from "@/lib/i18n/format";
import { postKindLabel } from "@/components/map/PostToolbox";

// ============================================================================
// Modale de pose d'un poste (lot #12) : l'instance (ce compte, cet abri, ce
// parc) et le point sont déjà choisis ; reste à dire POUR QUELLE opération —
// la plus proche est proposée. Poser un PC ou une cellule déploie son compte
// sur l'opération : la modale le dit avant que l'opérateur ne confirme.
// ============================================================================

const labelCls = "mb-1 block text-xs font-medium text-fg-2";
const fieldCls = "input-champ text-sm";

export function PlacePostModal() {
  const t = useDict();
  const m = useModules();
  const pending = useArgos((s) => s.pendingPost);
  const setPending = useArgos((s) => s.setPendingPost);
  const incidents = useArgos((s) => s.incidents);
  const deployable = useArgos((s) => s.deployable);
  const createPost = useArgos((s) => s.createPost);
  const showToast = useArgos((s) => s.showToast);

  const [incidentId, setIncidentId] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  // À chaque nouveau point lâché : l'opération la plus proche, rien d'autre.
  useEffect(() => {
    if (!pending) return;
    setIncidentId(nearestIncident(pending.ll, incidents)?.id ?? "");
    setLabel("");
  }, [pending, incidents]);

  if (!pending) return null;

  const actives = incidents.filter((i) => !i.archived);
  const canPlace = !!incidentId && !busy;
  // Un compte déjà déployé ailleurs quittera cette opération-là : dit noir sur blanc.
  const from = pending.matricule ? deployable.find((a) => a.matricule === pending.matricule)?.currentIncidentId : null;
  const note = pending.matricule ? (from && from !== incidentId ? tpl(t.post_redeploy_note, { from }) : t.post_deploy_note) : null;

  const submit = async () => {
    if (!canPlace) return;
    setBusy(true);
    try {
      await createPost(incidentId, { kind: pending.kind, ll: pending.ll, label: label.trim() || undefined, entityId: pending.entityId, matricule: pending.matricule });
      showToast(t.post_placed);
      setPending(null);
    } catch (err: unknown) {
      showToast(labelValue(t, t.toast_fail, err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={tpl(m.carte.post_place_named, { titre: t.post_place_title, poste: postKindLabel(pending.kind, t, m) })} onClose={() => setPending(null)} size="md">
      <div className="flex flex-col gap-4">
        <div>
          <div className={labelCls}>{t.post_picked}</div>
          <div dir="auto" className="rounded-lg border border-line bg-surface-2 px-4 py-2.5 text-left text-sm font-medium text-fg rtl:text-right">{pending.title}</div>
        </div>

        <div>
          <label className={labelCls} htmlFor="poste-operation">{t.post_incident}</label>
          {actives.length === 0 ? (
            <p role="alert" className="text-xs text-red-700 dark:text-danger-400">{t.post_no_incident}</p>
          ) : (
            <select id="poste-operation" className={fieldCls} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">—</option>
              {actives.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id} · {i.titre}
                </option>
              ))}
            </select>
          )}
        </div>

        {note && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-400">{note}</p>}

        <div>
          <label className={labelCls} htmlFor="poste-libelle">{t.post_label}</label>
          <input id="poste-libelle" className={fieldCls} maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>

        <div>
          <div className={labelCls}>{t.post_coords}</div>
          {/* Latitude puis longitude, en chiffres : l'ordre ne se retourne pas en arabe. */}
          <div dir="ltr" className="rounded-lg border border-line bg-surface-2 px-4 py-2.5 font-mono text-sm tabular-nums text-fg-2 rtl:text-right">
            {pending.ll[1].toFixed(5)}, {pending.ll[0].toFixed(5)}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <button type="button" className="btn-discret text-sm max-lg:min-h-11" onClick={() => setPending(null)}>
            {t.cancel}
          </button>
          <button type="button" className="btn-primaire text-sm max-lg:min-h-11" onClick={() => void submit()} disabled={!canPlace}>
            {busy ? "…" : t.post_place}
          </button>
        </div>
      </div>
    </Modal>
  );
}
