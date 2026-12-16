"use client";

// Vues « Ma responsabilité » pour l'HÔPITAL MILITAIRE : tableau de bord + gestion.
// Extraites des pages pour être réutilisables — la supervision (/capacite/supervision)
// affiche les MÊMES tableaux de bord, sur une entité choisie plutôt que sur
// l'entité affectée. Écriture cantonnée côté API (@RequireScope("hospital")).

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { icuOccupancyPct, isReported, occupancyPct } from "@/lib/hospitals";
import { whenShort } from "@/lib/victims";
import { labelValue, tpl } from "@/lib/i18n/format";
import {
  FIELD, FormError, Gauge, HINT, IconButton, IncidentRows, LABEL, LOAD_TONE, Loading, RespHeader, ROW, Section,
  WARD_STATUSES, WARD_TONES, type LoadLevel, type Ward,
} from "@/components/responsibility/Shared";
import { occLabelKey, occLevel } from "@/components/health/parts/shared";
import type { Hospital } from "@/lib/types";
import { StatTile } from "@/components/ui/StatTile";
import { useFormat } from "@/lib/i18n/useFormat";
import { FieldHospitalsPanel } from "@/components/field-hospitals/FieldHospitalsPanel";
import { MembersPanel, VehiclesPanel, useHolderRoster } from "@/components/roster/RosterPanels";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";

/** Teinte de tuile au palier de charge. */
const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };

/** L'établissement visé : celui de la session, ou celui choisi en supervision. */
function useHospital(hid: string): Hospital | null {
  const hospitals = useArgos((s) => s.hospitals);
  return hospitals.find((h) => h.id === hid) ?? null;
}

/**
 * Tableau de bord de l'établissement. `children` s'insère entre l'identité et
 * les chiffres : la page y place ce qui attend un geste (ordres, compte rendu).
 */
export function HospitalDashboard({ hid, children }: { hid: string; children?: ReactNode }) {
  const m = useModules();
  const t = useDict();
  const s = m.sante;
  const fmt = useFormat();
  const hosp = useHospital(hid);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const incidents = useArgos((st) => st.incidents);
  const [wards, setWards] = useState<Ward[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getWards(hid);
      if (res.data) setWards(res.data);
    } finally {
      setLoading(false);
    }
  }, [hid]);

  useEffect(() => {
    void load();
  }, [load]);

  // L'établissement peut ne pas être encore chargé dans le store.
  if (!hosp) return <Loading>{children}</Loading>;

  // Tant que l'établissement n'a rien déclaré (`reportedAt`), ses chiffres
  // valent zéro et ne disent rien : « non renseigné », pas des lits libres.
  const declare = isReported(hosp);
  const occPct = occupancyPct(hosp) ?? 0;
  const reaPct = icuOccupancyPct(hosp) ?? 0;
  const nr = t.hosp_not_reported;
  const myFields = fieldHosps.filter((f) => f.hid === hid);
  // Incidents ayant explicitement engagé cet établissement.
  const myIncidents = incidents.filter((i) => !i.archived && i.responders?.hospitals?.includes(hid));
  const declaredAt = whenShort(hosp.reportedAt);

  return (
    <section className="flex flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.hospitals}
        title={hosp.nom}
        subtitle={`${hosp.ville}${hosp.type ? ` · ${hosp.type}` : ""}`}
        badge={declare ? <Pill tone={LOAD_TONE[occLevel(occPct)]} label={m.hospinet[occLabelKey(occPct)]} /> : <Pill tone="gray" label={nr} />}
        sitrep={{ kind: "hospital", entityId: hid }}
        meta={
          // Des chiffres jamais déclarés laissent l'établissement hors des
          // capacités du réseau : c'est le premier retard à rattraper.
          declare && declaredAt ? (
            <li className="text-fg-2">{tpl(s.rs_declared_at, { d: declaredAt })}</li>
          ) : declare ? null : (
            <li className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-400">
              <Icon path={UI_ICONS.alert} size={13} />
              {s.rs_not_declared}
            </li>
          )
        }
      />

      {children}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={m.resp.beds_free}
          value={declare ? hosp.lits - hosp.occ : "—"}
          sub={declare ? tpl(s.rs_of_total, { t: hosp.lits }) : nr}
          icon={KPI_ICONS.beds}
          tint={declare ? LEVEL_TINT[occLevel(occPct)] : "gray"}
        />
        <StatTile
          label={m.resp.icu_free}
          value={declare ? hosp.rea - hosp.reaOcc : "—"}
          sub={declare ? tpl(s.rs_of_total, { t: hosp.rea }) : nr}
          icon={UI_ICONS.heart}
          tint={declare ? LEVEL_TINT[occLevel(reaPct)] : "gray"}
        />
        <StatTile label={m.resp.staff} value={declare ? hosp.staff : "—"} sub={declare ? undefined : nr} icon={KPI_ICONS.personnel} tint="gray" />
        {/* Ambulances en valeur, hélicoptères en complément : « 24 + 3 » ne
            tenait pas sur une ligne dans une tuile étroite. */}
        <StatTile label={m.hospinet.ambulances} value={declare ? hosp.amb : "—"} sub={declare ? tpl(s.rs_heli_n, { n: hosp.heli }) : nr} icon={UI_ICONS.ambulance} tint="gray" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={m.resp.load}>
          {declare ? (
            <>
              <Gauge label={m.resp.beds_overall} value={hosp.occ} total={hosp.lits} pct={occPct} level={occLevel(occPct)} height="h-2.5" />
              <Gauge label={m.resp.icu} value={hosp.reaOcc} total={hosp.rea} pct={reaPct} level={occLevel(reaPct)} height="h-2.5" />
            </>
          ) : (
            <EmptyState label={nr} />
          )}
        </Section>

        <Section title={m.resp.field_hosp} count={myFields.length}>
          {myFields.length === 0 ? (
            <EmptyState label={m.resp.no_field} />
          ) : (
            myFields.map((f) => {
              const pct = f.cap > 0 ? Math.round((f.occ / f.cap) * 100) : 0;
              return (
                <Gauge
                  key={f.id}
                  label={
                    <>
                      <bdi>{f.nom}</bdi> <span className="font-normal text-fg-3">· {tpl(m.capacite.fieldHosp.since, { when: fmt.date(f.deployedAt) })}</span>
                    </>
                  }
                  value={f.occ}
                  total={f.cap}
                  pct={pct}
                  level={occLevel(pct)}
                />
              );
            })
          )}
        </Section>
      </div>

      <Section title={m.resp.wards} count={loading ? undefined : wards.length}>
        {loading ? (
          <EmptyState label={m.resp.loading} />
        ) : wards.length === 0 ? (
          <EmptyState label={m.resp.no_ward} />
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {wards.map((w) => {
              const pct = w.lits > 0 ? Math.round((w.occ / w.lits) * 100) : 0;
              return (
                <li key={w.id} className="flex flex-col gap-2 rounded-xl border border-line bg-surface-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="break-words text-[13px] font-semibold leading-snug text-fg">{w.nom}</h3>
                      <p className="truncate text-xs text-fg-3">{w.chef ?? "—"}</p>
                    </div>
                    <span className="shrink-0">
                      <Pill tone={WARD_TONES[w.statut]} label={m.resp.ward_status[w.statut]} />
                    </span>
                  </div>
                  <Gauge label={t.occupancy} value={w.occ} total={w.lits} pct={pct} level={occLevel(pct)} />
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={m.resp.incidents} count={myIncidents.length}>
        {myIncidents.length === 0 ? <EmptyState label={m.resp.no_incident} /> : <IncidentRows items={myIncidents} />}
      </Section>
    </section>
  );
}

export function HospitalManagement({ hid }: { hid: string }) {
  const m = useModules();
  const t = useDict();
  const hosp = useHospital(hid);
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const fieldCount = useArgos((s) => s.fieldHosps.filter((f) => f.hid === hid).length);

  const [wards, setWards] = useState<Ward[]>([]);
  const [editing, setEditing] = useState<Ward | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Ward | null>(null);
  // Le personnel nominatif et les véhicules de l'établissement (ADR 0032).
  useHolderRoster("hospital", hid);

  const loadWards = useCallback(async () => {
    const res = await api.getWards(hid);
    if (res.data) setWards(res.data);
  }, [hid]);

  useEffect(() => {
    void loadWards();
  }, [loadWards]);

  if (!hosp) return <Loading />;

  const removeWard = async (w: Ward) => {
    const res = await api.deleteWard(hid, w.id);
    if (res.error) { showToast(m.resp.err_denied); return; }
    showToast(m.resp.ward_deleted);
    setConfirmDel(null);
    void loadWards();
  };

  return (
    <section className="flex flex-col gap-4">
      <RespHeader back icon={NAV_ICONS.hospitals} title={m.resp.manage_title} subtitle={`${hosp.nom} — ${hosp.ville}`} />

      <CapacityForm hid={hid} onSaved={() => { showToast(m.resp.saved); void loadDomain(); }} />

      {/* Personnel nominatif : le responsable inscrit, met à jour et mute ses
          soignants ; les équipes formables se lisent au-dessus de la liste. */}
      <Section title={m.soins.my_staff}>
        <div className="flex flex-col gap-4">
          <StaffingSummary kind="hospital" />
          <MembersPanel />
        </div>
      </Section>

      <Section title={m.soins.my_vehicles}>
        <div className="flex flex-col gap-4">
          <FleetSummary hospital={hosp} />
          <VehiclesPanel />
        </div>
      </Section>

      {/* Hôpitaux de campagne : le serveur dit ce que le compte peut faire
          (déployer, déclarer l'occupation, replier) pour CET établissement. */}
      <Section title={m.resp.field_hosp} count={fieldCount}>
        <FieldHospitalsPanel hospitalId={hid} />
      </Section>

      <Section
        title={m.resp.wards}
        count={wards.length}
        actions={
          <button type="button" className="btn-secondaire cible-tactile px-3 py-1.5 text-[13px]" onClick={() => setAdding(true)}>
            <Icon path={UI_ICONS.plus} size={14} />
            {m.resp.add_ward}
          </button>
        }
      >
        {wards.length === 0 ? (
          <EmptyState label={m.resp.no_ward} />
        ) : (
          <ul className="flex flex-col gap-2">
            {wards.map((w) => {
              const pct = w.lits > 0 ? Math.round((w.occ / w.lits) * 100) : 0;
              return (
                // Bases souples : des largeurs figées débordaient sous 375 px.
                <li key={w.id} className={ROW}>
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 break-words text-[13px] font-semibold text-fg">{w.nom}</span>
                      <Pill tone={WARD_TONES[w.statut]} label={m.resp.ward_status[w.statut]} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-fg-3">{w.chef ?? "—"}</p>
                  </div>
                  <div className="min-w-0 flex-1 basis-40 sm:max-w-[220px] sm:flex-none sm:basis-[220px]">
                    <Gauge label={t.occupancy} value={w.occ} total={w.lits} pct={pct} level={occLevel(pct)} />
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <IconButton icon={UI_ICONS.edit} label={labelValue(t, m.resp.edit, w.nom)} onClick={() => setEditing(w)} />
                    <IconButton icon={UI_ICONS.trash} label={labelValue(t, m.resp.delete, w.nom)} danger onClick={() => setConfirmDel(w)} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      {(adding || editing) && (
        <WardForm
          hid={hid}
          ward={editing ?? undefined}
          onClose={() => { setAdding(false); setEditing(null); }}
          onDone={() => { setAdding(false); setEditing(null); void loadWards(); }}
        />
      )}

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} size="sm" title={m.resp.delete_ward_title}>
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-fg-2">
            {m.resp.delete_ward_text} <strong className="font-semibold text-fg">{confirmDel?.nom}</strong> ?
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => setConfirmDel(null)}>{m.resp.cancel}</button>
            <button type="button" className="btn-danger cible-tactile text-sm" onClick={() => confirmDel && void removeWard(confirmDel)}>
              {m.resp.delete}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

/** Capacités de l'établissement — PATCH /hospitals/:id (route cantonnée). */
function CapacityForm({ hid, onSaved }: { hid: string; onSaved: () => void }) {
  const m = useModules();
  const hosp = useHospital(hid);
  const showToast = useArgos((s) => s.showToast);
  const [form, setForm] = useState(() => ({
    lits: hosp?.lits ?? 0, occ: hosp?.occ ?? 0,
    rea: hosp?.rea ?? 0, reaOcc: hosp?.reaOcc ?? 0,
    staff: hosp?.staff ?? 0, amb: hosp?.amb ?? 0, heli: hosp?.heli ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const num = (k: keyof typeof form) => (v: string) => {
    setError(null);
    setForm((f) => ({ ...f, [k]: Math.max(0, parseInt(v, 10) || 0) }));
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (form.occ > form.lits) { setError(m.resp.err_occ); return; }
    if (form.reaOcc > form.rea) { setError(m.resp.err_rea); return; }
    setBusy(true);
    try {
      const res = await api.updateHospital(hid, form);
      if (res.error) { showToast(m.resp.err_denied); return; }
      onSaved();
    } finally {
      setBusy(false);
    }
  };

  // Trois groupes qui se lisent ensemble : un total et ce qui en est occupé.
  const groups: [keyof typeof form, string][][] = [
    [["lits", m.resp.f_beds], ["occ", m.resp.f_occ]],
    [["rea", m.resp.f_icu], ["reaOcc", m.resp.f_icu_occ]],
    [["staff", m.resp.f_staff], ["amb", m.resp.f_amb], ["heli", m.resp.f_heli]],
  ];

  return (
    <Panel title={m.resp.capacities} subtitle={m.sante.rs_figures}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void save(e)} noValidate>
        <p className={`${HINT} mt-0`}>{m.sante.rs_figures_hint}</p>
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-[2fr_2fr_3fr]">
          {groups.map((g, i) => (
            <div key={i} className={`grid gap-3 ${g.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
              {g.map(([k, label]) => (
                <label key={k} className="block min-w-0">
                  <span className={`${LABEL} truncate`} title={label}>{label}</span>
                  <input className={`${FIELD} px-3 tabular-nums`} type="number" min={0} inputMode="numeric" value={form[k]} onChange={(e) => num(k)(e.target.value)} />
                </label>
              ))}
            </div>
          ))}
        </div>
        <FormError>{error}</FormError>
        <div className="flex justify-end">
          <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy}>
            {busy ? m.resp.saving : m.resp.save}
          </button>
        </div>
      </form>
    </Panel>
  );
}

/** Création / modification d'un service de soins. */
function WardForm({ hid, ward, onClose, onDone }: { hid: string; ward?: Ward; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);
  const editing = !!ward;
  const [nom, setNom] = useState(ward?.nom ?? "");
  const [lits, setLits] = useState(ward?.lits ?? 0);
  const [occ, setOcc] = useState(ward?.occ ?? 0);
  const [statut, setStatut] = useState<Ward["statut"]>(ward?.statut ?? "open");
  const [chef, setChef] = useState(ward?.chef ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) { setError(m.resp.err_name); return; }
    if (occ > lits) { setError(m.resp.err_occ); return; }
    setBusy(true);
    try {
      const body = { nom: nom.trim(), lits, occ, statut, chef: chef.trim() || undefined };
      const res = editing && ward ? await api.updateWard(hid, ward.id, body) : await api.createWard(hid, body);
      if (res.error) { showToast(m.resp.err_denied); return; }
      showToast(editing ? m.resp.ward_saved : m.resp.ward_created);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={editing ? m.resp.edit_ward : m.resp.add_ward}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <label className="block">
          <span className={LABEL}>{m.resp.f_ward_name}</span>
          <input className={FIELD} placeholder={m.resp.f_ward_name_ph} value={nom} onChange={(e) => { setNom(e.target.value); setError(null); }} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className={LABEL}>{m.resp.f_beds}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={lits} onChange={(e) => { setLits(Math.max(0, parseInt(e.target.value, 10) || 0)); setError(null); }} />
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.f_occ}</span>
            <input className={`${FIELD} tabular-nums`} type="number" min={0} inputMode="numeric" value={occ} onChange={(e) => { setOcc(Math.max(0, parseInt(e.target.value, 10) || 0)); setError(null); }} />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={LABEL}>{m.resp.f_status}</span>
            <select className={FIELD} value={statut} onChange={(e) => setStatut(e.target.value as Ward["statut"])}>
              {WARD_STATUSES.map((st) => <option key={st} value={st}>{m.resp.ward_status[st]}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={LABEL}>{m.resp.f_chief}</span>
            <input className={FIELD} placeholder={m.resp.f_chief_ph} value={chef} onChange={(e) => setChef(e.target.value)} />
          </label>
        </div>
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
