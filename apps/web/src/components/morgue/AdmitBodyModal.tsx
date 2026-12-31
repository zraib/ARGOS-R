"use client";

// ============================================================================
// IRIS — enregistrer un corps arrivé à la morgue sans avoir été annoncé
//
// Rien n'est obligatoire : un corps s'enregistre sous une référence
// provisoire, l'identité vient après. Celui qu'un hôpital ou le terrain a
// annoncé se « réceptionne » depuis la liste, il ne se ressaisit pas ici.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { UI_ICONS } from "@/lib/icons";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import type { MorgueSite } from "@/lib/types";

type Sex = "m" | "f" | "unknown";

export function AdmitBodyModal({ site, onClose, onDone }: { site: MorgueSite; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const b = m.poste.body;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents).filter((i) => !i.archived);
  const [reference, setReference] = useState("");
  const [incidentId, setIncidentId] = useState(site.deployment?.incidentId ?? "");
  const [foundAt, setFoundAt] = useState("");
  const [sex, setSex] = useState<Sex>("unknown");
  const [ageRange, setAgeRange] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api
      .admitBody(site.id, {
        reference: reference.trim() || undefined,
        incidentId: incidentId || undefined,
        foundAt: foundAt.trim() || undefined,
        sex,
        ageRange: ageRange.trim() || undefined,
      })
      .catch(() => null);
    setBusy(false);
    if (!res?.data) {
      const message = (res as { error?: { message?: unknown } } | null)?.error?.message;
      setError(typeof message === "string" ? message : m.resp.err_denied);
      return;
    }
    showToast(m.resp.g_admitted);
    onDone();
  };

  return (
    <ComposerModal
      title={b.admit}
      eyebrow={b.admit_eyebrow.replace("{name}", site.nom)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.resp.g_admit_btn}
      submitIcon={UI_ICONS.plus}
      busy={busy}
      error={error}
      checks={[]}
      preview={
        <ComposerSummary
          code={reference.trim() || undefined}
          title={m.victims.unidentified}
          facts={[
            { label: m.resp.g_incident, value: incidentId || m.resp.g_incident_none },
            { label: m.resp.g_found_at, value: <span dir="auto">{foundAt.trim() || "—"}</span> },
            { label: m.resp.g_sex, value: m.resp.dvi_sex[sex] },
            { label: m.resp.g_age, value: ageRange.trim() || "—" },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={b.step_ref} hint={b.step_ref_hint} done={!!(reference.trim() || incidentId || foundAt.trim())}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-ref`} className={COMPOSE_LABEL}>{m.resp.g_reference}</label>
            <input id={`${uid}-ref`} dir="ltr" className={`${COMPOSE_INPUT} font-mono placeholder:font-sans`} placeholder={m.resp.g_reference_ph} value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{m.resp.g_incident}</label>
            <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">{m.resp.g_incident_none}</option>
              {incidents.map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-found`} className={COMPOSE_LABEL}>{m.resp.g_found_at}</label>
          <input id={`${uid}-found`} dir="auto" className={COMPOSE_INPUT} placeholder={m.resp.g_found_at_ph} value={foundAt} onChange={(e) => setFoundAt(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} last title={b.step_seen} hint={b.step_seen_hint} optional={m.console.compose.optional} done={sex !== "unknown" || ageRange.trim() !== ""}>
        <ChoiceTiles<Sex>
          label={m.resp.g_sex}
          compact
          columns="grid-cols-3"
          value={sex}
          onChange={setSex}
          tiles={(["unknown", "f", "m"] as const).map((v) => ({ value: v, title: m.resp.dvi_sex[v] }))}
        />
        <div>
          <label htmlFor={`${uid}-age`} className={COMPOSE_LABEL}>{m.resp.g_age}</label>
          <input id={`${uid}-age`} dir="ltr" className={COMPOSE_INPUT} placeholder="40-55" value={ageRange} onChange={(e) => setAgeRange(e.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
