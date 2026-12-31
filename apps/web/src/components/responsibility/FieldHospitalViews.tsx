"use client";

// Vues « Ma responsabilité » pour l'HÔPITAL DE CAMPAGNE (ADR 0040) : tableau de
// bord et gestion, sur la fiche du compte (`/field-hospitals/:fid/record`),
// qu'il soit rattaché à un établissement ou autonome. La supervision ouvre les
// mêmes. Écriture cantonnée côté API (@RequireScope("field_hospital")).

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatTile } from "@/components/ui/StatTile";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { occLevel } from "@/components/health/parts/shared";
import {
  CARE_SPECIALTIES, FIELD_LIMITS, FIELD_STATUSES, fieldChangeBody, fieldDraftOf, fieldOccupancy, fieldProblem,
  type FieldDraft, type FieldHospitalView, type FieldStatus,
} from "@/lib/field-hospitals";
import { FieldHistory, FieldStatusPill, failureText } from "@/components/field-hospitals/FieldParts";
import { ChipList, ChipPicker, ChoiceTiles, Stepper } from "@/components/console";
import type { FieldResult } from "@/lib/store/slices/field-hospitals";
import type { components } from "@/lib/api-client/openapi";
import { FIELD, FormError, Gauge, HINT, IncidentRows, LABEL, Loading, NoResponsibility, RespHeader, Section, type LoadLevel } from "@/components/responsibility/Shared";

type FieldRecord = components["schemas"]["FieldRecordView"];

const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };
const STATUS_ICON: Record<FieldStatus, string> = { op: UI_ICONS.check, partial: UI_ICONS.clock, closed: UI_ICONS.close };

/**
 * La fiche de cet hôpital de campagne. Le flux temps réel relit le réseau
 * ouvert (`fieldHosps`) à chaque changement : la fiche se relit avec lui.
 */
function useFieldRecord(fid: string) {
  const [record, setRecord] = useState<FieldRecord | null>(null);
  const [absent, setAbsent] = useState(false);
  const network = useArgos((s) => s.fieldHosps);
  const reload = useCallback(async () => {
    try {
      const res = await api.getFieldRecord(fid);
      if (res.data) setRecord(res.data);
      else if (res.response.status === 404 || res.response.status === 403) setAbsent(true);
    } catch {
      /* serveur muet : la dernière fiche lue reste affichée */
    }
  }, [fid]);
  useEffect(() => {
    void reload();
  }, [reload, network]);
  return { record, absent, setRecord };
}

function subtitleOf(r: FieldRecord, f: ReturnType<typeof useModules>["capacite"]["fieldHosp"]): string {
  return `${f.kind[r.field.kind]} · ${r.field.hid ? tpl(f.attached_to, { nom: r.hospitalName || r.field.hid }) : f.standalone}`;
}

/** Tableau de bord ; `children` : ce qui attend un geste, entre l'identité et les chiffres. */
export function FieldHospitalDashboard({ fid, children }: { fid: string; children?: ReactNode }) {
  const m = useModules();
  const t = useDict();
  const f = m.capacite.fieldHosp;
  const s = m.sante;
  const care = m.console.care;
  const fmt = useFormat();
  const incidents = useArgos((st) => st.incidents);
  const { record, absent } = useFieldRecord(fid);

  if (absent) return <NoResponsibility unassigned />;
  if (!record) return <Loading>{children}</Loading>;
  const h = record.field;
  const pct = Math.round(fieldOccupancy(h));
  const level = occLevel(pct);
  const libres = Math.max(0, h.cap - h.occ);
  const ouvert = h.statut !== "closed";
  const encours = incidents.filter((i) => !i.archived && i.st !== "closed");

  return (
    <section className="flex flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.triage}
        title={h.nom}
        subtitle={subtitleOf(record, f)}
        badge={<FieldStatusPill status={h.statut} />}
        meta={<li className="text-fg-2">{tpl(f.reported, { name: h.reportedByName || "—", when: fmt.dayTime(h.reportedAt) })}</li>}
      />

      {children}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.resp.beds_free} value={ouvert ? fmt.n(libres) : "—"} sub={tpl(s.rs_of_total, { t: fmt.n(h.cap) })} icon={KPI_ICONS.beds} tint={ouvert ? LEVEL_TINT[level] : "gray"} />
        <StatTile label={f.f_occ} value={fmt.n(h.occ)} icon={UI_ICONS.heart} tint="gray" />
        <StatTile label={care.legend} value={fmt.n(h.specialties.length)} icon={NAV_ICONS.hospitals} tint="gray" />
        <StatTile label={t.since} value={fmt.date(h.deployedAt)} icon={UI_ICONS.clock} tint="gray" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={m.resp.load}>
          <Gauge label={f.occupancy} value={h.occ} total={h.cap} pct={pct} level={level} height="h-2.5" />
          <div>
            <p className="surtitre mb-1.5">{care.legend}</p>
            <ChipList items={h.specialties.map((x) => care.items[x])} empty={care.none} />
          </div>
          {h.note && <p dir="auto" className="text-[13px] leading-relaxed text-fg-2">{h.note}</p>}
        </Section>
        <Section title={m.resp.incidents} count={encours.length}>
          {encours.length === 0 ? <EmptyState label={m.resp.no_incident} /> : <IncidentRows items={encours} />}
        </Section>
      </div>

      <Panel title={f.history}>
        <FieldHistory card={h} />
      </Panel>
    </section>
  );
}

/** Gestion : l'occupation d'abord (le geste de chaque heure), puis la fiche. */
export function FieldHospitalManagement({ fid }: { fid: string }) {
  const m = useModules();
  const { record, absent, setRecord } = useFieldRecord(fid);
  if (absent) return <NoResponsibility unassigned />;
  if (!record) return <Loading />;
  return (
    <section className="flex flex-col gap-4">
      <RespHeader back icon={NAV_ICONS.triage} title={m.resp.manage_title} subtitle={`${record.field.nom} — ${subtitleOf(record, m.capacite.fieldHosp)}`} />
      <OccupancyPanel record={record} onSaved={setRecord} />
      <RecordPanel key={`${record.field.id}-${record.field.statut}`} record={record} onSaved={setRecord} />
    </section>
  );
}

/** Un envoi, sa réponse ou la phrase du refus. */
function useSave(fid: string, onSaved: (r: FieldRecord) => void) {
  const f = useModules().capacite.fieldHosp;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reloadNetwork = useArgos((s) => s.reloadFieldNetwork);
  const save = async (body: Parameters<typeof api.updateFieldRecord>[1]): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.updateFieldRecord(fid, body);
      if (!res.data) {
        const status = res.response.status;
        const reason = status === 409 ? "conflict" : status === 400 ? "invalid" : status === 404 ? "missing" : "denied";
        const message = (res.error as { message?: unknown } | undefined)?.message;
        const refus: Extract<FieldResult, { ok: false }> = { ok: false, reason, ...(typeof message === "string" ? { message } : {}) };
        setError(failureText(refus, f));
        return false;
      }
      onSaved(res.data);
      void reloadNetwork();
      return true;
    } catch {
      setError(f.err_network);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, save };
}

function OccupancyPanel({ record, onSaved }: { record: FieldRecord; onSaved: (r: FieldRecord) => void }) {
  const m = useModules();
  const f = m.capacite.fieldHosp;
  const fmt = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const h = record.field;
  const { busy, error, setError, save } = useSave(h.id, onSaved);
  const [occ, setOcc] = useState(h.occ);
  // Une déclaration arrivée d'un autre poste remplace la saisie.
  useEffect(() => setOcc(h.occ), [h.occ, h.reportedAt]);
  const pct = h.cap > 0 ? Math.round((occ / h.cap) * 100) : 0;
  if (h.statut === "closed") return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await save({ occ })) showToast(tpl(f.reported_toast, { nom: h.nom, n: fmt.n(occ) }));
  };

  return (
    <Panel title={f.occupancy} subtitle={tpl(f.reported, { name: h.reportedByName || "—", when: fmt.dayTime(h.reportedAt) })}>
      <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
        <div className="grid items-end gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
          <Stepper label={f.f_occ} value={occ} min={0} max={h.cap} onChange={(v) => { setOcc(v); setError(null); }} />
          <Gauge label={f.occupancy} value={occ} total={h.cap} pct={pct} level={occLevel(pct)} height="h-2.5" />
        </div>
        <FormError>{error}</FormError>
        <div className="flex justify-end">
          <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy || !record.canEdit} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {f.report}
          </button>
        </div>
      </form>
    </Panel>
  );
}

function RecordPanel({ record, onSaved }: { record: FieldRecord; onSaved: (r: FieldRecord) => void }) {
  const m = useModules();
  const f = m.capacite.fieldHosp;
  const care = m.console.care;
  const showToast = useArgos((s) => s.showToast);
  const network = useArgos((s) => s.fieldHosps);
  const h: FieldHospitalView = record.field;
  const { busy, error, setError, save } = useSave(h.id, onSaved);
  const [draft, setDraft] = useState<FieldDraft>(() => fieldDraftOf({ defaultKind: h.kind, defaultLl: h.ll }, h));
  const edit = (patch: Partial<FieldDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(null);
  };
  const replie = h.statut === "closed";
  // L'occupation se déclare au-dessus : la fiche garde celle du serveur.
  const saisie: FieldDraft = { ...draft, occ: String(h.occ) };
  const taken = network.map((x) => x.nom).filter((n) => n !== h.nom);
  const problem = fieldProblem(saisie, taken);
  const change = fieldChangeBody(h, saisie);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!change || problem) return;
    if (await save(replie ? { statut: saisie.statut } : change)) {
      const toast = change.statut === "closed" ? f.closed_toast : replie ? f.reopened_toast : f.saved_toast;
      showToast(tpl(toast, { nom: change.nom ?? h.nom }));
    }
  };

  return (
    <Panel title={m.resp.capacities}>
      <form className="flex flex-col gap-5" onSubmit={(e) => void submit(e)} noValidate>
        <div>
          <ChoiceTiles<FieldStatus>
            label={f.f_status}
            value={draft.statut}
            onChange={(statut) => edit({ statut })}
            columns="grid-cols-1 sm:grid-cols-3"
            compact
            tiles={FIELD_STATUSES.map((v) => ({ value: v, title: f.status[v], icon: STATUS_ICON[v] }))}
          />
          <p className={HINT}>{f.hint_status}</p>
        </div>
        {!replie && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{f.f_name}</span>
                <input dir="auto" className={FIELD} value={draft.nom} maxLength={FIELD_LIMITS.name} onChange={(e) => edit({ nom: e.target.value })} />
              </label>
              <Stepper label={f.f_cap} value={Number(draft.cap) || 0} min={1} max={FIELD_LIMITS.beds} onChange={(v) => edit({ cap: String(v) })} />
            </div>
            <ChipPicker
              legend={care.legend}
              options={CARE_SPECIALTIES.map((v) => ({ value: v, label: care.items[v] }))}
              value={draft.specialties}
              onChange={(specialties) => edit({ specialties })}
            />
            <label className="block">
              <span className={LABEL}>{f.f_note}</span>
              <textarea dir="auto" rows={2} className={`${FIELD} resize-y`} value={draft.note} maxLength={FIELD_LIMITS.note} onChange={(e) => edit({ note: e.target.value })} />
            </label>
          </>
        )}
        {change && problem && <p className={HINT}>{f[problem]}</p>}
        <FormError>{error}</FormError>
        <div className="flex justify-end">
          <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy || !change || !!problem || !record.canEdit} aria-busy={busy}>
            {f.save}
          </button>
        </div>
      </form>
    </Panel>
  );
}
