"use client";

// ============================================================================
// IRIS — un mort part vers une morgue (ADR 0070)
//
// La même fenêtre d'où qu'il parte : un hôpital, un hôpital de campagne, un
// point de tri. Un blessé suivi au tri garde son opération et son étiquette, et
// son lit se libère ; un patient arrivé autrement se dit, avec l'opération où il
// a été blessé. Déjà nommé au bilan, il passe des blessés aux morts sans être
// compté deux fois. Le dossier s'ouvre à la morgue, réception à confirmer.
// ============================================================================

import { useEffect, useId, useMemo, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, SIDE_ICONS } from "@/components/console";
import { EMPTY_IDENTITY, IdentityFields, identityBody, identityDraftOf, type IdentityDraft } from "@/components/morgue/IdentityFields";
import { MorgueChoice } from "@/components/morgue/MorgueChoice";
import { useMortuaryRegistry } from "@/components/morgue/useMortuaryRegistry";
import { pickOrDefault } from "@/components/responsibility/formState";
import { triageFailure } from "@/components/triage/useTriageGesture";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { destinations, nearestSites } from "@/lib/morgue";
import type { Side } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { BedSiteKind, TriageVictim } from "@/lib/triage";
import type { IncidentVictim } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { fromLocalInput, namedAs, personName, whenShort } from "@/lib/victims";

/** L'établissement d'où part le corps. */
export interface DeathPlace {
  kind: BedSiteKind;
  id: string;
  nom: string;
}

/** Les personnes d'un bilan qui n'ont pas encore de morgue ; celles de l'établissement d'abord. */
function useKnown(incidentId: string, hospitalId: string | undefined): IncidentVictim[] {
  const [read, setRead] = useState<{ id: string; list: IncidentVictim[] }>({ id: "", list: [] });
  useEffect(() => {
    if (!incidentId) return;
    let alive = true;
    void api
      .getVictims(incidentId)
      .then((res) => alive && Array.isArray(res.data) && setRead({ id: incidentId, list: res.data }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [incidentId]);
  return useMemo(() => {
    if (read.id !== incidentId) return [];
    const here = (v: IncidentVictim) => Number(!!hospitalId && v.hospitalId === hospitalId);
    return read.list.filter((v) => !v.recordId && !v.namesHidden).sort((a, b) => here(b) - here(a));
  }, [read, incidentId, hospitalId]);
}

/** Où est le corps : l'établissement, sinon le lieu de l'opération dont le point de tri dépend. */
function useWhere(place: DeathPlace | undefined, incidentId: string) {
  const hospitals = useArgos((s) => s.hospitals);
  const fields = useArgos((s) => s.fieldHosps);
  const incidents = useArgos((s) => s.incidents);
  if (place?.kind === "hospital") {
    const h = hospitals.find((x) => x.id === place.id);
    return { ll: h?.ll, region: h?.region, hospitalId: place.id };
  }
  const inc = incidents.find((i) => i.id === incidentId);
  if (place) {
    const f = fields.find((x) => x.id === place.id);
    return { ll: f?.ll ?? inc?.ll, region: inc?.region, hospitalId: f?.hid || undefined };
  }
  return { ll: inc?.ll, region: inc?.region };
}

/**
 * `victim` : la fiche de tri d'où le geste part. Sans elle, `place` dit
 * l'établissement, et `patients` ses blessés suivis au tri.
 */
export function DeathModal({
  place,
  victim: fixed,
  patients = [],
  defaultIncident = "",
  onClose,
  onDone,
}: {
  place?: DeathPlace;
  victim?: TriageVictim;
  patients?: readonly TriageVictim[];
  defaultIncident?: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const m = useModules();
  const p = m.pertes.morgue;
  const d = m.deces;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  const sites = useArgos((s) => s.morgues);
  const entrustBody = useArgos((s) => s.entrustBody);
  const { records } = useMortuaryRegistry();
  const military = useAccountSide() === "military";

  const [tagId, setTagId] = useState("");
  const tag = fixed ?? patients.find((v) => v.id === tagId);
  const open = incidents.filter((i) => !i.archived);
  const [chosen, setChosen] = useState(defaultIncident);
  const incidentId = tag ? (tag.incidentId ?? "") : chosen;

  const from: DeathPlace | undefined = place ?? (tag?.stage === "hospital" ? tag.admitted : undefined);
  const known = useKnown(incidentId, from?.kind === "hospital" ? from.id : undefined);
  const [knownId, setKnownId] = useState("");
  const person = known.find((v) => v.id === knownId);

  const { ll, ...prefer } = useWhere(from, incidentId);
  const choices = destinations(nearestSites(ll, sites, records, prefer));
  // La valeur affichée et la valeur envoyée restent la même si la liste arrive après l'ouverture.
  const [picked, setPicked] = useState("");
  const mid = pickOrDefault(picked, choices.map((c) => c.site.id), choices[0]?.site.id);
  const site = sites.find((s) => s.id === mid);

  const [identity, setIdentity] = useState<IdentityDraft>(EMPTY_IDENTITY);
  const [side, setSide] = useState<Side>("civil");
  const [deathAt, setDeathAt] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = personName({ lastName: identity.lastName, firstName: identity.firstName });

  const pickKnown = (id: string) => {
    setKnownId(id);
    setIdentity(identityDraftOf(known.find((v) => v.id === id) ?? {}));
  };
  const pickOperation = (next: () => void) => {
    next();
    if (person) pickKnown("");
  };

  const send = async (): Promise<string | null> => {
    const body = { mid, ...identityBody(identity), victimId: person?.id, deathAt: fromLocalInput(deathAt), note: note.trim() || undefined };
    if (tag) {
      const res = await entrustBody(tag.id, body);
      return res.ok ? null : triageFailure(res, m.conduite.triage);
    }
    if (!place) return m.morgue.err_denied;
    const told = { ...body, incidentId: incidentId || undefined, ...((person ? person.military : side === "military") ? { military: true } : {}) };
    const res = await (place.kind === "hospital" ? api.declareHospitalDeath(place.id, told) : api.declareFieldDeath(place.id, told)).catch(() => null);
    if (res?.response.ok) return null;
    const message = (res?.error as { message?: unknown } | undefined)?.message;
    return res?.response.status === 409 && typeof message === "string" ? message : res ? m.morgue.err_denied : m.conduite.triage.err_network;
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const refused = await send();
    setBusy(false);
    if (refused) return setError(refused);
    showToast(tpl(d.done, { name: site?.nom ?? mid }));
    onDone();
  };

  const asksWhere = !fixed;
  const step = asksWhere ? 1 : 0;
  const whose = tag?.tag ?? name;

  return (
    <ComposerModal
      title={tag?.color === "black" ? d.entrust : d.declare}
      eyebrow={tpl(p.death_eyebrow, { name: tag && !place ? tag.tag : (from?.nom ?? tag?.pointName ?? "") })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={tag?.color === "black" ? d.entrust : tag ? d.declare_patient : d.declare}
      busy={busy}
      error={error}
      checks={[{ key: "site", label: p.check_site, ok: !!mid }]}
      preview={
        <ComposerSummary
          title={name ?? (whose || m.victims.unidentified)}
          facts={[
            { label: p.to, value: <span dir="auto">{site?.nom ?? "—"}</span> },
            { label: p.from, value: <span dir="auto">{from?.nom ?? tag?.pointName ?? "—"}</span> },
            { label: m.victims.death_at, value: whenShort(fromLocalInput(deathAt)) ?? m.victims.time_unknown },
            { label: m.resp.g_incident, value: incidentId ? <bdi dir="ltr">{incidentId}</bdi> : m.resp.g_incident_none },
          ]}
        />
      }
    >
      {asksWhere && (
        <ComposerStep index={1} title={patients.length > 0 ? d.patient : d.operation} hint={patients.length > 0 ? d.patient_hint : d.operation_hint} done={!!tag || !!incidentId}>
          {patients.length > 0 && (
            <div>
              <label htmlFor={`${uid}-tag`} className={COMPOSE_LABEL}>{d.patient}</label>
              <select id={`${uid}-tag`} className={COMPOSE_INPUT} value={tagId} onChange={(e) => pickOperation(() => setTagId(e.target.value))}>
                <option value="">{d.patient_other}</option>
                {patients.map((v) => (
                  <option key={v.id} value={v.id}>{[v.tag, m.conduite.triage.names[v.color], v.note].filter(Boolean).join(" · ")}</option>
                ))}
              </select>
            </div>
          )}
          {!tag && (
            <div>
              <label htmlFor={`${uid}-inc`} className={COMPOSE_LABEL}>{d.operation}</label>
              <select id={`${uid}-inc`} className={COMPOSE_INPUT} value={chosen} onChange={(e) => pickOperation(() => setChosen(e.target.value))}>
                <option value="">{m.resp.g_incident_none}</option>
                {open.map((i) => (
                  <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>
                ))}
              </select>
            </div>
          )}
        </ComposerStep>
      )}
      <ComposerStep index={step + 1} title={p.death_step_who} hint={d.who_hint} done={!!name || !!person}>
        {known.length > 0 && (
          <div>
            <label htmlFor={`${uid}-known`} className={COMPOSE_LABEL}>{d.known}</label>
            <select id={`${uid}-known`} className={COMPOSE_INPUT} value={knownId} onChange={(e) => pickKnown(e.target.value)}>
              <option value="">{d.known_new}</option>
              {known.map((v) => (
                <option key={v.id} value={v.id}>{[namedAs(v, m.victims), m.pertes.person.kinds[v.kind], v.id].join(" · ")}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-fg-3">{d.known_hint}</p>
          </div>
        )}
        {military && !tag && !person && (
          <ChoiceTiles<Side>
            label={m.pertes.military.who}
            columns="grid-cols-2"
            value={side}
            onChange={setSide}
            tiles={[
              { value: "civil", icon: SIDE_ICONS.civil, title: m.pertes.military.civil },
              { value: "military", icon: SIDE_ICONS.military, title: m.pertes.military.mark },
            ]}
          />
        )}
        <IdentityFields value={identity} onChange={setIdentity} disabled={busy} />
      </ComposerStep>
      <ComposerStep index={step + 2} title={p.death_step_when} done={deathAt !== "" || note.trim() !== ""} optional={m.console.compose.optional}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-at`} className={COMPOSE_LABEL}>{m.victims.death_at}</label>
            <input id={`${uid}-at`} type="datetime-local" className={COMPOSE_INPUT} value={deathAt} onChange={(e) => setDeathAt(e.target.value)} />
          </div>
          <div className="min-w-0">
            <label htmlFor={`${uid}-note`} className={COMPOSE_LABEL}>{m.morgue.h_note}</label>
            <input id={`${uid}-note`} dir="auto" className={COMPOSE_INPUT} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
      </ComposerStep>
      <ComposerStep index={step + 3} last title={p.step_where} hint={p.step_where_hint} done={!!mid}>
        <MorgueChoice choices={choices} value={mid} onChange={setPicked} />
      </ComposerStep>
    </ComposerModal>
  );
}
