"use client";

// ============================================================================
// IRIS — ouvrir un formulaire ICS
//
// On choisit l'opération documentée (parmi celles que le compte voit : la
// liste des incidents est déjà celle de sa portée), la nature du formulaire,
// et la période s'il la connaît. Le formulaire s'ouvre en brouillon, et sa
// fiche s'ouvre aussitôt pour la rédaction. L'auteur et l'heure sont ceux du
// serveur.
// ============================================================================

import { useMemo, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField } from "@/components/console";
import { ICS_KINDS, ICS_LIMITS, type IcsKind } from "@/lib/ics";
import { failureText } from "./failure";

export function NewFormModal({ open, proposed, onClose, onCreated }: { open: boolean; /** L'opération proposée d'abord. */ proposed?: string; onClose: () => void; onCreated: (id: string) => void }) {
  const m = useModules();
  const c = m.conduite.ics;
  const incidents = useArgos((s) => s.incidents);
  const createIcsForm = useArgos((s) => s.createIcsForm);
  const showToast = useArgos((s) => s.showToast);
  // Les opérations en cours d'abord, puis les closes : on documente aussi après coup.
  const choix = useMemo(
    () => [...incidents].sort((a, b) => Number(a.st === "closed") - Number(b.st === "closed") || a.id.localeCompare(b.id, undefined, { numeric: true })),
    [incidents],
  );
  const enCours = choix.filter((i) => i.st !== "closed");
  const [incidentId, setIncidentId] = useState<string>("");
  const [kind, setKind] = useState<IcsKind | null>(null);
  const [period, setPeriod] = useState("");
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Une seule opération en cours : c'est elle qu'on documente.
  const incident = incidentId || choix.find((i) => i.id === proposed)?.id || (enCours.length === 1 ? enCours[0].id : "");
  const ok = incident !== "" && kind !== null && period.trim().length <= ICS_LIMITS.period;

  const ouvrir = async () => {
    if (!ok || busy || !kind) return;
    setBusy(true);
    setErreur(null);
    const r = await createIcsForm({ kind, incidentId: incident, ...(period.trim() ? { period: period.trim() } : {}) });
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, c));
      return;
    }
    setKind(null);
    setPeriod("");
    setIncidentId("");
    showToast(tpl(c.created, { id: r.id ?? "" }));
    onClose();
    if (r.id) onCreated(r.id);
  };

  const f = m.fenetres;
  const chosen = choix.find((i) => i.id === incident);
  return (
    <ComposerModal
      open={open}
      title={c.new_title}
      eyebrow={f.eb.ics}
      size="2xl"
      onClose={() => {
        setErreur(null);
        onClose();
      }}
      onSubmit={() => void ouvrir()}
      submitLabel={c.submit_new}
      busy={busy}
      error={erreur}
      checks={[
        { key: "incident", label: f.ck.any_incident, ok: incident !== "" },
        { key: "kind", label: f.ck.form, ok: kind !== null },
      ]}
      preview={
        <ComposerSummary
          code={kind ? tpl(c.code, { kind }) : undefined}
          title={kind ? m.ics[`f${kind}`] : c.kind_label}
          facts={[
            { label: c.incident_label, value: chosen ? <span dir="auto">{chosen.titre}</span> : "—" },
            { label: c.period_label, value: <span dir="auto">{period.trim() || c.no_period}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={c.incident_label} done={incident !== ""}>
        {choix.length === 0 ? (
          <p className="rounded-lg border border-line p-3 text-sm text-fg-2">{c.no_incident}</p>
        ) : (
          <SelectField hideLabel label={c.incident_label} value={incident} onChange={setIncidentId} options={choix.map((i) => ({ value: i.id, label: `${i.id} · ${i.titre}` }))} />
        )}
      </ComposerStep>
      <ComposerStep index={2} title={c.kind_label} done={kind !== null}>
        <ChoiceTiles<IcsKind>
          label={c.kind_label}
          hideLabel
          columns="grid-cols-1 sm:grid-cols-2"
          tiles={ICS_KINDS.map((k) => ({ value: k, code: tpl(c.code, { kind: k }), title: m.ics[`f${k}`], sub: c.kinds_hint[k] }))}
          value={kind ?? ""}
          onChange={setKind}
        />
      </ComposerStep>
      <ComposerStep index={3} last title={c.period_label} optional={m.console.compose.optional} done={!!period.trim()}>
        <TextField hideLabel label={c.period_label} value={period} maxLength={ICS_LIMITS.period} placeholder={c.period_ph} hint={c.period_hint} onChange={setPeriod} />
      </ComposerStep>
    </ComposerModal>
  );
}
