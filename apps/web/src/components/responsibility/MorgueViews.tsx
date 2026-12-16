"use client";

// Vues « Ma responsabilité » pour la MORGUE : tableau de bord + registre DVI.
// Écriture via /morgues/:id[/records], routes cantonnées (@RequireScope("morgue")).
// Les invariants du parcours (identité obligatoire, dossier clos) sont tenus par
// l'API : l'écran les reflète pour éviter de proposer l'impossible.

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useArgos, useModules } from "@/lib/store";
import { useFormat } from "@/lib/i18n/useFormat";
import { api } from "@/lib/api";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill, type Tone } from "@/components/ui/Pill";
import { Table, TD, TD_MUTED, TR } from "@/components/ui/Table";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import {
  BlockTitle, DT, DVI_TONES, FIELD, FormError, Gauge, HINT, IconButton, LABEL, Loading, MORGUE_SITE_TONES, RespHeader, ROW, Section,
  choiceCls, loadLevel, type LoadLevel,
} from "@/components/responsibility/Shared";
import { MembersPanel, VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { DVI_SAMPLES, DVI_STATUSES, type DviSample, type DviStatus, type MorgueSite, type MortuaryRecord } from "@/lib/types";
import { IdentifyModal } from "@/components/morgue/IdentifyModal";
import { SignatureField } from "@/components/morgue/SignatureField";
import { personName, whenShort } from "@/lib/victims";
import { StatTile } from "@/components/ui/StatTile";

export type { MorgueSite, MortuaryRecord, DviStatus, DviSample };
export { DVI_SAMPLES, DVI_STATUSES };

/** Teinte de pastille par étape du dossier (définie avec les briques partagées). */
const STATUS_TONES: Record<DviStatus, Tone> = DVI_TONES;

const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };

/** Étapes atteignables — miroir de `dvi.rules.ts` côté API. */
const NEXT: Record<DviStatus, readonly DviStatus[]> = {
  unidentified: ["in_progress", "identified"],
  in_progress: ["identified", "unidentified"],
  identified: ["released", "in_progress"],
  released: [],
};

function useMorgue(mid: string) {
  const [site, setSite] = useState<MorgueSite | null>(null);
  const [records, setRecords] = useState<MortuaryRecord[]>([]);
  const load = useCallback(async () => {
    const [sites, recs] = await Promise.all([api.getMorgues(), api.getMortuaryRecords(mid)]);
    const list = (sites.data ?? []) as unknown as MorgueSite[];
    setSite(list.find((s) => s.id === mid) ?? null);
    setRecords(recs.data ?? []);
  }, [mid]);
  useEffect(() => {
    void load();
  }, [load]);
  return { site, records, reload: () => void load() };
}

// --- tableau de bord --------------------------------------------------------

/**
 * Tableau de bord du site mortuaire. `children` s'insère entre l'identité et
 * les chiffres : la page y place ce qui attend un geste (ordres, compte rendu).
 */
export function MorgueDashboard({ mid, children }: { mid: string; children?: ReactNode }) {
  const m = useModules();
  const { n: nf, pct: pourcent } = useFormat();
  const { site, records } = useMorgue(mid);
  if (!site) return <Loading>{children}</Loading>;

  const open = records.filter((r) => r.status !== "released");
  const byStatus = (s: DviStatus) => records.filter((r) => r.status === s).length;
  const pct = site.capacity > 0 ? Math.round((open.length / site.capacity) * 100) : 0;
  const echelon = site.kind === "mobile" ? m.morgue.level_mobile : site.level === "regional" ? m.morgue.level_regional : m.morgue.level_city;
  const samplesOf = (r: MortuaryRecord) => (r.samples.length > 0 ? r.samples.map((s) => m.resp.dvi_sample[s]).join(" · ") : "—");

  return (
    <section className="flex flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.morgue}
        title={site.nom}
        subtitle={`${echelon} · ${site.ville}${site.region ? ` · ${site.region}` : ""}`}
        badge={<Pill tone={MORGUE_SITE_TONES[site.statut]} label={m.resp.morgue_statut[site.statut]} />}
        sitrep={{ kind: "morgue", entityId: mid }}
      />

      {children}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={m.resp.g_places_free}
          value={site.capacity - open.length}
          sub={tpl(m.sante.rs_of_total, { t: site.capacity })}
          icon={KPI_ICONS.beds}
          tint={LEVEL_TINT[loadLevel(pct)]}
        />
        <StatTile label={m.resp.g_unidentified} value={nf(byStatus("unidentified"))} icon={UI_ICONS.users} tint={byStatus("unidentified") > 0 ? "amber" : "gray"} />
        <StatTile label={m.resp.g_in_progress} value={nf(byStatus("in_progress"))} icon={UI_ICONS.clock} tint={byStatus("in_progress") > 0 ? "blue" : "gray"} />
        <StatTile label={m.resp.g_released} value={nf(byStatus("released"))} icon={UI_ICONS.check} tint="gray" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={m.resp.g_occupancy}>
          <Gauge label={m.resp.g_bodies_present} value={open.length} total={site.capacity} pct={pct} height="h-2.5" />
        </Section>

        <Section title={m.resp.g_progress}>
          {DVI_STATUSES.map((st) => {
            const n = byStatus(st);
            const share = records.length > 0 ? Math.round((n / records.length) * 100) : 0;
            return (
              <div key={st}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="font-medium text-fg">{m.resp.dvi_status[st]}</span>
                  <span className="tabular-nums text-fg-2">
                    {nf(n)} · <span className="font-semibold text-fg">{pourcent(share)}</span>
                  </span>
                </div>
                {/* Une part du registre n'est pas un état : teinte neutre. */}
                <ProgressBar value={share} fill="bg-fg-3" height="h-2" />
              </div>
            );
          })}
        </Section>
      </div>

      <section className="flex flex-col gap-3">
        <BlockTitle title={m.resp.g_register} count={records.length} />
        {records.length === 0 ? (
          <EmptyState carte label={m.resp.g_no_record} />
        ) : (
          <>
            {/* Tableau : à partir de md, les cinq colonnes redeviennent lisibles. */}
            <div className="hidden md:block">
              <Table caption={m.resp.g_register} headers={[m.resp.g_reference, m.resp.g_status, m.resp.g_identity, m.resp.g_samples, m.resp.g_found_at]}>
                {records.map((r) => (
                  <tr key={r.id} className={TR}>
                    <td className={`${TD} font-mono text-xs text-fg`}>{r.reference}</td>
                    <td className={TD}><Pill tone={STATUS_TONES[r.status]} label={m.resp.dvi_status[r.status]} /></td>
                    <td className={`${TD} text-[13px] text-fg`}>{r.identifiedAs ?? "—"}</td>
                    <td className={TD_MUTED}>{samplesOf(r)}</td>
                    <td className={TD_MUTED}>{r.foundAt ?? "—"}</td>
                  </tr>
                ))}
              </Table>
            </div>

            {/* Sous md : une carte par dossier — mêmes données que le tableau
                (le défilement horizontal d'une table de 640 px n'est pas une réponse). */}
            <ul className="flex flex-col gap-2 md:hidden">
              {records.map((r) => (
                <li key={r.id} className="carte p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 truncate font-mono text-[13px] font-semibold text-fg">{r.reference}</span>
                    <span className="shrink-0"><Pill tone={STATUS_TONES[r.status]} label={m.resp.dvi_status[r.status]} /></span>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                    <div className="col-span-2 min-w-0">
                      <dt className={DT}>{m.resp.g_identity}</dt>
                      <dd className="truncate text-fg">{r.identifiedAs ?? "—"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className={DT}>{m.resp.g_samples}</dt>
                      <dd className="text-fg">{samplesOf(r)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className={DT}>{m.resp.g_found_at}</dt>
                      <dd className="text-fg">{r.foundAt ?? "—"}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </section>
  );
}

// --- gestion ----------------------------------------------------------------

export function MorgueManagement({ mid }: { mid: string }) {
  const m = useModules();
  const { site, records, reload } = useMorgue(mid);
  const showToast = useArgos((s) => s.showToast);
  const [admitting, setAdmitting] = useState(false);
  const [editing, setEditing] = useState<MortuaryRecord | null>(null);
  const [identifying, setIdentifying] = useState<MortuaryRecord | null>(null);
  // Le personnel nominatif et les véhicules du site (ADR 0032).
  useHolderRoster("morgue", mid);
  if (!site) return <Loading />;
  const receptionner = async (r: MortuaryRecord) => {
    const res = await api.receiveBody(mid, r.id);
    if (res.error) { showToast(m.resp.err_denied); return; }
    showToast(m.morgue.received);
    reload();
  };

  return (
    <section className="flex flex-col gap-4">
      <RespHeader back icon={NAV_ICONS.morgue} title={m.resp.manage_morgue} subtitle={`${site.nom} — ${site.ville}`} />

      <SiteForm site={site} onSaved={() => { showToast(m.resp.saved); reload(); }} />

      {/* Personnel nominatif du site : légistes, techniciens d'identification,
          agents, accompagnement des familles ; les équipes DVI formables. */}
      <Section title={m.soins.my_staff}>
        <div className="flex flex-col gap-4">
          <StaffingSummary kind="morgue" />
          <MembersPanel />
        </div>
      </Section>

      <Section title={m.soins.my_vehicles}>
        <div className="flex flex-col gap-4">
          <FleetSummary />
          <VehiclesPanel />
        </div>
      </Section>

      <Section
        title={m.resp.g_register}
        count={records.length}
        actions={
          <button type="button" className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]" onClick={() => setAdmitting(true)}>
            <Icon path={UI_ICONS.plus} size={14} />
            {m.resp.g_admit}
          </button>
        }
      >
        {records.length === 0 ? (
          <EmptyState label={m.resp.g_no_record} />
        ) : (
          <ul className="flex flex-col gap-2">
            {records.map((r) => (
              // Bases souples : des largeurs figées débordaient sous 375 px.
              <li key={r.id} className={ROW}>
                <div className="min-w-0 flex-1 basis-48">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-semibold text-fg">{r.reference}</span>
                    <Pill tone={STATUS_TONES[r.status]} label={m.resp.dvi_status[r.status]} />
                    {r.pendingReceipt && <Pill tone="amber" label={m.morgue.pending_badge} />}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-fg-2">
                    <span className="font-medium text-fg">{personName(r) ?? r.identifiedAs ?? m.resp.g_unknown}</span> · {r.foundAt ?? "—"} · {m.victims.death_at.toLowerCase()} {whenShort(r.deathAt) ?? m.victims.time_unknown}
                    {r.releasedTo ? ` · ${m.resp.g_released_to} ${r.releasedTo}` : ""}
                  </p>
                </div>
                <p className="min-w-0 flex-1 basis-32 text-xs text-fg-3 sm:flex-none sm:basis-[140px]">
                  {r.samples.length > 0 ? r.samples.map((s) => m.resp.dvi_sample[s]).join(" · ") : "—"}
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  {r.pendingReceipt && (
                    <button type="button" onClick={() => void receptionner(r)} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
                      <Icon path={UI_ICONS.check} size={14} />
                      {m.morgue.receive}
                    </button>
                  )}
                  {!r.pendingReceipt && r.status !== "released" && (
                    <button type="button" onClick={() => setIdentifying(r)} className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]">
                      {m.morgue.identify}
                    </button>
                  )}
                  <IconButton
                    icon={UI_ICONS.edit}
                    label={`${r.status === "released" ? m.resp.g_closed : m.resp.edit} : ${r.reference}`}
                    disabled={r.status === "released"}
                    onClick={() => setEditing(r)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {admitting && <AdmitForm mid={mid} onClose={() => setAdmitting(false)} onDone={() => { setAdmitting(false); reload(); }} />}
      {editing && <RecordForm mid={mid} record={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
      {identifying && <IdentifyModal record={identifying} onClose={() => setIdentifying(null)} onDone={() => { setIdentifying(null); reload(); }} />}
    </section>
  );
}

/** Capacité et effectif du site. */
function SiteForm({ site, onSaved }: { site: MorgueSite; onSaved: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  // « Plein » se constate, ne se saisit pas : le formulaire ne propose que les statuts déclarables.
  const [form, setForm] = useState<{ capacity: number; staff: number; statut: "op" | "partial" | "closed" }>({ capacity: site.capacity, staff: site.staff, statut: site.statut === "full" ? "op" : site.statut });
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.updateMorgue(site.id, form);
      if (res.error) { showToast(m.resp.err_denied); return; }
      onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={m.resp.g_site_block} subtitle={m.sante.rs_figures}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void save(e)} noValidate>
        <p className={`${HINT} mt-0`}>{m.sante.rs_figures_hint}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={LABEL}>{m.resp.g_capacity}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: Math.max(0, parseInt(e.target.value, 10) || 0) }))} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.g_staff}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={form.staff} onChange={(e) => setForm((f) => ({ ...f, staff: Math.max(0, parseInt(e.target.value, 10) || 0) }))} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.g_status}</span>
            <select className={FIELD} value={form.statut} onChange={(e) => setForm((f) => ({ ...f, statut: e.target.value as "op" | "partial" | "closed" }))}>
              {(["op", "partial", "closed"] as const).map((s) => <option key={s} value={s}>{m.resp.morgue_statut[s]}</option>)}
            </select>
          </label>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy}>
            {busy ? m.resp.saving : m.resp.save}
          </button>
        </div>
      </form>
    </Panel>
  );
}

/** Admission d'un corps sous référence provisoire. */
export function AdmitForm({ mid, onClose, onDone }: { mid: string; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const incidents = useArgos((s) => s.incidents);
  const [reference, setReference] = useState("");
  const [incidentId, setIncidentId] = useState("");
  const [foundAt, setFoundAt] = useState("");
  const [sex, setSex] = useState<"m" | "f" | "unknown">("unknown");
  const [ageRange, setAgeRange] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.admitBody(mid, {
        reference: reference.trim() || undefined,
        incidentId: incidentId || undefined,
        foundAt: foundAt.trim() || undefined,
        sex,
        ageRange: ageRange.trim() || undefined,
      });
      if (res.error) { showToast(m.resp.err_denied); return; }
      showToast(m.resp.g_admitted);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={m.resp.g_admit}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>{m.resp.g_reference}</span>
            <input className={`${FIELD} font-mono placeholder:font-sans`} placeholder={m.resp.g_reference_ph} value={reference} onChange={(e) => { setReference(e.target.value); setError(null); }} />
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>{m.resp.g_incident}</span>
            <select className={FIELD} value={incidentId} onChange={(e) => setIncidentId(e.target.value)}>
              <option value="">{m.resp.g_incident_none}</option>
              {incidents.filter((i) => !i.archived).map((i) => <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>)}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className={LABEL}>{m.resp.g_found_at}</span>
            <input className={FIELD} placeholder={m.resp.g_found_at_ph} value={foundAt} onChange={(e) => setFoundAt(e.target.value)} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.g_sex}</span>
            <select className={FIELD} value={sex} onChange={(e) => setSex(e.target.value as "m" | "f" | "unknown")}>
              {(["unknown", "m", "f"] as const).map((s) => <option key={s} value={s}>{m.resp.dvi_sex[s]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.g_age}</span>
            <input className={FIELD} placeholder="40-55" value={ageRange} onChange={(e) => setAgeRange(e.target.value)} />
          </label>
        </div>
        <p className={`${HINT} mt-0`}>{m.resp.g_admit_hint}</p>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy}>
            {busy ? m.resp.saving : m.resp.g_admit_btn}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Évolution d'un dossier : étape, prélèvements, identité, restitution. */
export function RecordForm({ mid, record, onClose, onDone }: { mid: string; record: MortuaryRecord; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const [status, setStatus] = useState<DviStatus>(record.status);
  const [samples, setSamples] = useState<DviSample[]>(record.samples);
  const [identifiedAs, setIdentifiedAs] = useState(record.identifiedAs ?? "");
  const [releasedTo, setReleasedTo] = useState(record.releasedTo ?? "");
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleSample = (s: DviSample) =>
    setSamples((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Miroir des invariants API — l'API reste l'autorité (409 sinon).
    if ((status === "identified" || status === "released") && !identifiedAs.trim()) { setError(m.resp.g_err_identity); return; }
    if (status === "released" && !releasedTo.trim()) { setError(m.resp.g_err_released); return; }
    if (!password) { setPwError(m.morgue.pw_required); return; }
    setBusy(true);
    try {
      const res = await api.updateMortuaryRecord(mid, record.id, {
        status, samples,
        identifiedAs: identifiedAs.trim() || undefined,
        releasedTo: releasedTo.trim() || undefined,
        password,
      });
      // Lire le code AVANT de restreindre le type sur `res.error`.
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        // 409 = invariant DVI refusé par le serveur ; 403 = signature refusée (mot de passe) ou hors périmètre.
        if (code === 403) setPwError(m.morgue.pw_wrong);
        else setError(code === 409 ? m.resp.g_err_transition : m.resp.err_denied);
        return;
      }
      showToast(m.resp.g_record_saved);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  const options: DviStatus[] = [record.status, ...NEXT[record.status]];

  return (
    <Modal open onClose={onClose} title={`${m.resp.g_record} ${record.reference}`}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block">
          <span className={LABEL}>{m.resp.g_status}</span>
          <select className={FIELD} value={status} onChange={(e) => { setStatus(e.target.value as DviStatus); setError(null); }}>
            {options.map((s) => <option key={s} value={s}>{m.resp.dvi_status[s]}</option>)}
          </select>
        </label>

        <fieldset>
          <legend className={LABEL}>{m.resp.g_samples}</legend>
          <div className="flex flex-wrap gap-2">
            {DVI_SAMPLES.map((s) => {
              const on = samples.includes(s);
              return (
                <button key={s} type="button" aria-pressed={on} onClick={() => toggleSample(s)} className={choiceCls(on)}>
                  {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.5} />}
                  {m.resp.dvi_sample[s]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className={LABEL}>{m.resp.g_identity}</span>
          <input className={FIELD} placeholder={m.resp.g_identity_ph} value={identifiedAs} onChange={(e) => { setIdentifiedAs(e.target.value); setError(null); }} />
        </label>

        {status === "released" && (
          <label className="block">
            <span className={LABEL}>{m.resp.g_released_field}</span>
            <input className={FIELD} placeholder={m.resp.g_released_ph} value={releasedTo} onChange={(e) => { setReleasedTo(e.target.value); setError(null); }} />
            <span className={`${HINT} block`}>{m.resp.g_released_hint}</span>
          </label>
        )}

        <SignatureField value={password} onChange={(v) => { setPassword(v); setPwError(null); }} error={pwError} disabled={busy} />

        <FormError>{error}</FormError>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose}>{m.resp.cancel}</button>
          <button type="submit" className="btn-primaire cible-tactile text-sm" disabled={busy}>
            {busy ? m.resp.saving : m.resp.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
