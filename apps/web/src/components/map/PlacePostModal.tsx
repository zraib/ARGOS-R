"use client";

import { useEffect, useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField } from "@/components/console";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { nearestIncident } from "@/lib/posts";
import { tpl } from "@/lib/i18n/format";
import { postKindLabel } from "@/components/map/PostToolbox";

// ============================================================================
// Modale de pose d'un poste (lot #12) : l'instance (ce compte, cet abri, ce
// parc) et le point sont déjà choisis ; reste à dire POUR QUELLE opération —
// la plus proche est proposée. Poser un PC ou une cellule déploie son compte
// sur l'opération : la modale le dit avant que l'opérateur ne confirme.
// ============================================================================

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
  const [erreur, setErreur] = useState<string | null>(null);

  // À chaque nouveau point lâché : l'opération la plus proche, rien d'autre.
  useEffect(() => {
    if (!pending) return;
    setIncidentId(nearestIncident(pending.ll, incidents)?.id ?? "");
    setLabel("");
    setErreur(null);
  }, [pending, incidents]);

  if (!pending) return null;

  const actives = incidents.filter((i) => !i.archived);
  // Un compte déjà déployé ailleurs quittera cette opération-là : dit noir sur blanc.
  const from = pending.matricule ? deployable.find((a) => a.matricule === pending.matricule)?.currentIncidentId : null;
  const note = pending.matricule ? (from && from !== incidentId ? tpl(t.post_redeploy_note, { from }) : t.post_deploy_note) : null;

  const submit = async () => {
    setBusy(true);
    setErreur(null);
    try {
      await createPost(incidentId, { kind: pending.kind, ll: pending.ll, label: label.trim() || undefined, entityId: pending.entityId, matricule: pending.matricule });
      showToast(t.post_placed);
      setPending(null);
    } catch (err: unknown) {
      setErreur(tpl(t.toast_fail_why, { v: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(false);
    }
  };

  const chosen = actives.find((i) => i.id === incidentId);
  return (
    <ComposerModal
      title={tpl(m.carte.post_place_named, { titre: t.post_place_title, poste: postKindLabel(pending.kind, t, m) })}
      eyebrow={m.fenetres.eb.post}
      size="xl"
      onClose={() => setPending(null)}
      onSubmit={() => void submit()}
      submitLabel={t.post_place}
      submitIcon={UI_ICONS.target}
      busy={busy}
      error={erreur}
      checks={[{ key: "incident", label: m.fenetres.ck.incident, ok: !!chosen }]}
      preview={
        <ComposerSummary
          title={label.trim() || pending.title}
          facts={[
            { label: t.post_picked, value: <span dir="auto">{pending.title}</span> },
            { label: t.post_incident, value: chosen ? <span dir="auto">{chosen.titre}</span> : "—" },
            // Latitude puis longitude, en chiffres : l'ordre ne se retourne pas en arabe.
            { label: t.post_coords, value: <span dir="ltr" className="font-mono text-xs">{`${pending.ll[1].toFixed(5)}, ${pending.ll[0].toFixed(5)}`}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={t.post_incident} hint={m.fenetres.hint.post} done={!!chosen}>
        {actives.length === 0 ? (
          <p role="alert" className="text-xs text-red-700 dark:text-danger-400">{t.post_no_incident}</p>
        ) : (
          <SelectField hideLabel label={t.post_incident} value={incidentId} onChange={setIncidentId} options={actives.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
        )}
        {note && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-400">{note}</p>}
      </ComposerStep>
      <ComposerStep index={2} last title={m.fenetres.step.label} optional={m.console.compose.optional} done={!!label.trim()}>
        <TextField label={t.post_label} value={label} maxLength={60} onChange={setLabel} />
      </ComposerStep>
    </ComposerModal>
  );
}
