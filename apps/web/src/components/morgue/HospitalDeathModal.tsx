"use client";

import { useId, useState } from "react";
import { COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { EMPTY_IDENTITY, IdentityFields, identityBody, type IdentityDraft } from "@/components/morgue/IdentityFields";
import { MorgueChoice } from "@/components/morgue/MorgueChoice";
import { pickOrDefault } from "@/components/responsibility/formState";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { destinations, nearestSites } from "@/lib/morgue";
import { useArgos, useModules } from "@/lib/store";
import type { Hospital, MorgueSite, MortuaryRecord } from "@/lib/types";
import { fromLocalInput, personName, whenShort } from "@/lib/victims";

/**
 * Décès en établissement : l'hôpital annonce le départ du corps vers une
 * morgue. Le dossier s'ouvre là-bas, réception et identité à confirmer.
 */
export function HospitalDeathModal({ hospital, sites, records, onClose, onDone }: { hospital: Hospital; sites: readonly MorgueSite[]; records: readonly MortuaryRecord[]; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const p = m.pertes.morgue;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  // La chambre mortuaire de l'établissement d'abord, puis la régionale, puis le plus proche.
  const choices = destinations(nearestSites(hospital.ll, sites, records, { hospitalId: hospital.id, region: hospital.region }));
  // La valeur affichée et la valeur envoyée restent la même si la liste arrive après l'ouverture.
  const [picked, setPicked] = useState("");
  const mid = pickOrDefault(picked, choices.map((c) => c.site.id), choices[0]?.site.id);
  const [identity, setIdentity] = useState<IdentityDraft>(EMPTY_IDENTITY);
  const [deathAt, setDeathAt] = useState("");
  const [incidentId, setIncidentId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const site = sites.find((s) => s.id === mid);
  const name = personName({ lastName: identity.lastName, firstName: identity.firstName });

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api
      .declareHospitalDeath(hospital.id, {
        mid,
        ...identityBody(identity),
        deathAt: fromLocalInput(deathAt),
        incidentId: incidentId || undefined,
        note: note.trim() || undefined,
      })
      .catch(() => null);
    setBusy(false);
    if (!res || res.error || !res.response.ok) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      setError(res?.response?.status === 409 && typeof message === "string" ? message : m.morgue.err_denied);
      return;
    }
    showToast(`${m.morgue.h_declared} ${site?.nom ?? mid}.`);
    onDone();
  };

  return (
    <ComposerModal
      title={m.morgue.h_death_title}
      eyebrow={tpl(p.death_eyebrow, { name: hospital.nom })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.morgue.h_death}
      busy={busy}
      error={error}
      checks={[{ key: "site", label: p.check_site, ok: !!mid }]}
      preview={
        <ComposerSummary
          title={name ?? m.victims.unidentified}
          facts={[
            { label: p.to, value: <span dir="auto">{site?.nom ?? "—"}</span> },
            { label: m.victims.death_at, value: whenShort(fromLocalInput(deathAt)) ?? m.victims.time_unknown },
            { label: m.resp.g_incident, value: incidentId ? <bdi dir="ltr">{incidentId}</bdi> : m.resp.g_incident_none },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={p.death_step_who} hint={p.death_step_who_hint} done={!!name}>
        <IdentityFields value={identity} onChange={setIdentity} disabled={busy} />
      </ComposerStep>
      <ComposerStep index={2} title={p.death_step_when} done={deathAt !== "" || incidentId !== ""}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-at`} className={COMPOSE_LABEL}>{m.victims.death_at}</label>
            <input id={`${uid}-at`} type="datetime-local" className={COMPOSE_INPUT} value={deathAt} onChange={(e) => setDeathAt(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{m.morgue.h_incident}</label>
            <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">{m.resp.g_incident_none}</option>
              {incidents.filter((i) => !i.archived).map((i) => (
                <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{m.morgue.h_note}</label>
          <input id={`${uid}-note`} dir="auto" className={COMPOSE_INPUT} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={p.step_where} hint={p.step_where_hint} done={!!mid}>
        <MorgueChoice choices={choices} value={mid} onChange={setPicked} />
      </ComposerStep>
    </ComposerModal>
  );
}
