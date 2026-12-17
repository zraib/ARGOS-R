"use client";

// Vues « Ma responsabilité » pour l'ABRI : tableau de bord + gestion.
// Écriture via PATCH /shelters/:id, route cantonnée (@RequireScope("shelter")).
// Le tableau de bord porte aussi le personnel qui tient l'abri et ses
// véhicules (ADR 0032).

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { StatTile } from "@/components/ui/StatTile";
import {
  FIELD, FormError, Gauge, HINT, LABEL, Loading, RespHeader, Section, loadLevel, type LoadLevel,
} from "@/components/responsibility/Shared";
import { RosterSection } from "@/components/entites/RosterSection";
import { ChipList, ChipPicker } from "@/components/console";
import { SHELTER_NEEDS, needsRemark, orderedNeeds, type ShelterNeed } from "@/lib/shelter-needs";
import { shelterOperation, shelterOperationText } from "@/lib/shelter-incident";

/** Abri tel que servi par l'API (GET /shelters). */
export interface Shelter {
  id: string;
  nom: string;
  ville: string;
  capacity: number;
  occupants: number;
  staff: number;
  supplies: "ok" | "low" | "critical";
  /** Remarque libre : ce que la liste des besoins ne dit pas (ADR 0035). */
  needs: string;
  /** Besoins choisis dans la liste, dans son ordre. */
  needItems?: ShelterNeed[];
  /** L'opération dont l'abri accueille les sinistrés (ADR 0036), ou `incidentElsewhere` si elle est tue. */
  incidentId?: string;
  incidentElsewhere?: boolean;
  adults: number;
  children: number;
  elderly: number;
}

export const SUPPLY_LEVELS = ["ok", "low", "critical"] as const;

const SUPPLY_TONES: Record<Shelter["supplies"], Tone> = { ok: "green", low: "amber", critical: "red" };
const SUPPLY_TINT: Record<Shelter["supplies"], "green" | "amber" | "danger"> = { ok: "green", low: "amber", critical: "danger" };
const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };

/** Charge l'abri affecté depuis l'API (les abris ne sont pas dans le store). */
function useShelter(sid: string): { shelter: Shelter | null; reload: () => void } {
  const [shelter, setShelter] = useState<Shelter | null>(null);
  const load = useCallback(async () => {
    const res = await api.getShelters();
    const list = (res.data ?? []) as unknown as Shelter[];
    setShelter(list.find((s) => s.id === sid) ?? null);
  }, [sid]);
  useEffect(() => {
    void load();
  }, [load]);
  return { shelter, reload: () => void load() };
}

/**
 * Tableau de bord de l'abri. `children` s'insère entre l'identité et les
 * chiffres : la page y place ce qui attend un geste (ordres, compte rendu).
 */
export function ShelterDashboard({ sid, children }: { sid: string; children?: ReactNode }) {
  const t = useDict();
  const m = useModules();
  const { n: nf, pct: pourcent } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const { shelter } = useShelter(sid);
  if (!shelter) return <Loading>{children}</Loading>;

  const pct = shelter.capacity > 0 ? Math.round((shelter.occupants / shelter.capacity) * 100) : 0;
  const demo: [string, number][] = [
    [m.resp.s_adults, shelter.adults],
    [m.resp.s_children, shelter.children],
    [m.resp.s_elderly, shelter.elderly],
  ];
  const total = demo.reduce((a, [, n]) => a + n, 0);

  return (
    <section className="flex flex-col gap-4">
      <RespHeader
        icon={NAV_ICONS.shelters}
        title={shelter.nom}
        subtitle={shelter.ville}
        badge={<Pill tone={SUPPLY_TONES[shelter.supplies]} label={labelValue(t, m.resp.s_supplies, m.resp.supply[shelter.supplies])} />}
        sitrep={{ kind: "shelter", entityId: sid }}
      />

      {children}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label={m.resp.s_places_free}
          value={nf(shelter.capacity - shelter.occupants)}
          sub={tpl(m.sante.rs_of_total, { t: nf(shelter.capacity) })}
          icon={KPI_ICONS.beds}
          tint={LEVEL_TINT[loadLevel(pct)]}
        />
        <StatTile label={m.resp.s_occupants} value={nf(shelter.occupants)} icon={KPI_ICONS.personnel} tint="gray" />
        <StatTile label={m.resp.s_staff} value={nf(shelter.staff)} icon={UI_ICONS.users} tint="gray" />
        <StatTile label={m.resp.s_supplies} value={<span className="text-lg">{m.resp.supply[shelter.supplies]}</span>} icon={UI_ICONS.package} tint={SUPPLY_TINT[shelter.supplies]} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={m.resp.s_occupancy}>
          <Gauge label={m.resp.s_occupants} value={shelter.occupants} total={shelter.capacity} pct={pct} height="h-2.5" />
        </Section>

        <Section title={m.resp.s_demography}>
          {demo.map(([label, n]) => {
            const share = total > 0 ? Math.round((n / total) * 100) : 0;
            return (
              <div key={label}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="font-medium text-fg">{label}</span>
                  <span className="tabular-nums text-fg-2">
                    {nf(n)} · <span className="font-semibold text-fg">{pourcent(share)}</span>
                  </span>
                </div>
                {/* Une part de population n'est pas un état : teinte neutre d'information. */}
                <ProgressBar value={share} fill="bg-blue-500" height="h-2" />
              </div>
            );
          })}
        </Section>
      </div>

      <Section title={m.resp.s_needs}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface-2 px-3 py-2.5">
          <Pill tone={SUPPLY_TONES[shelter.supplies]} label={m.resp.supply[shelter.supplies]} />
          <div className="min-w-0 flex-1 basis-40">
            {(orderedNeeds(shelter.needItems).length > 0 || !needsRemark(shelter.needs)) && (
              <ChipList items={orderedNeeds(shelter.needItems).map((x) => m.console.needs.items[x])} empty={m.console.needs.none} />
            )}
            {needsRemark(shelter.needs) && (
              <p dir="auto" className="mt-1.5 text-[13px] text-fg [text-align:match-parent]">{needsRemark(shelter.needs)}</p>
            )}
          </div>
        </div>
      </Section>

      {/* L'opération servie (ADR 0036) : la rattacher se fait depuis la fiche de l'abri. */}
      {(shelter.incidentId || shelter.incidentElsewhere) && (
        <Section title={m.console.shelter_op.label}>
          <p dir="auto" className="rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-[13px] font-medium text-fg [text-align:match-parent]">
            {shelterOperationText(shelterOperation(shelter, incidents), m.console.shelter_op)}
          </p>
        </Section>
      )}

      {/* Les équipes qui tiennent l'abri et ses véhicules (ADR 0032). */}
      <RosterSection kind="shelter" id={sid} />
    </section>
  );
}

export function ShelterManagement({ sid }: { sid: string }) {
  const m = useModules();
  const { shelter, reload } = useShelter(sid);
  const showToast = useArgos((s) => s.showToast);
  const [form, setForm] = useState<Partial<Shelter> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!shelter) return <Loading />;
  const f = form ?? shelter;
  const set = (patch: Partial<Shelter>) => { setError(null); setForm({ ...f, ...patch }); };
  const num = (v: string) => Math.max(0, parseInt(v, 10) || 0);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const capacity = f.capacity ?? 0;
    const occupants = f.occupants ?? 0;
    if (occupants > capacity) { setError(m.resp.err_occupants); return; }
    setBusy(true);
    try {
      const res = await api.updateShelter(sid, {
        capacity, occupants, staff: f.staff ?? 0, supplies: f.supplies ?? "ok",
        needs: needsRemark(f.needs), needItems: orderedNeeds(f.needItems), adults: f.adults ?? 0, children: f.children ?? 0, elderly: f.elderly ?? 0,
      });
      if (res.error) { showToast(m.resp.err_denied); return; }
      showToast(m.resp.saved);
      setForm(null);
      reload();
    } finally {
      setBusy(false);
    }
  };

  const numField = (key: keyof Shelter, label: string) => (
    <label key={key} className="block min-w-0">
      <span className={`${LABEL} truncate`} title={label}>{label}</span>
      <input
        className={`${FIELD} px-3 tabular-nums`}
        type="number"
        min={0}
        inputMode="numeric"
        value={(f[key] as number) ?? 0}
        onChange={(e) => set({ [key]: num(e.target.value) } as Partial<Shelter>)}
      />
    </label>
  );
  const group = (title: string, body: ReactNode) => (
    <fieldset className="min-w-0">
      <legend className="surtitre mb-2">{title}</legend>
      {body}
    </fieldset>
  );

  return (
    <section className="flex flex-col gap-4">
      <RespHeader back icon={NAV_ICONS.shelters} title={m.resp.manage_shelter} subtitle={`${shelter.nom} — ${shelter.ville}`} />

      <Panel title={m.sante.rs_figures} subtitle={shelter.nom}>
        <form className="flex flex-col gap-5" onSubmit={(e) => void save(e)} noValidate>
          <p className={`${HINT} mt-0`}>{m.sante.rs_figures_hint}</p>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">
            {group(
              m.resp.s_capacity_block,
              <div className="grid grid-cols-3 gap-3">
                {numField("capacity", m.resp.s_capacity)}
                {numField("occupants", m.resp.s_occupants)}
                {numField("staff", m.resp.s_staff)}
              </div>,
            )}
            {group(
              m.resp.s_demography,
              <div className="grid grid-cols-3 gap-3">
                {numField("adults", m.resp.s_adults)}
                {numField("children", m.resp.s_children)}
                {numField("elderly", m.resp.s_elderly)}
              </div>,
            )}
          </div>
          {group(
            m.resp.s_needs,
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className={LABEL}>{m.resp.s_supplies}</span>
                <select className={FIELD} value={f.supplies ?? "ok"} onChange={(e) => set({ supplies: e.target.value as Shelter["supplies"] })}>
                  {SUPPLY_LEVELS.map((lvl) => <option key={lvl} value={lvl}>{m.resp.supply[lvl]}</option>)}
                </select>
              </label>
              <div className="sm:col-span-3">
                <ChipPicker
                  legend={m.console.needs.legend}
                  options={SHELTER_NEEDS.map((v) => ({ value: v, label: m.console.needs.items[v] }))}
                  value={orderedNeeds(f.needItems)}
                  onChange={(needItems) => set({ needItems })}
                />
              </div>
              <label className="block sm:col-span-3">
                <span className={LABEL}>{m.console.needs.remark}</span>
                <input className={FIELD} placeholder={m.console.needs.remark_ph} value={needsRemark(f.needs)} onChange={(e) => set({ needs: e.target.value })} />
              </label>
            </div>,
          )}

          <FormError>{error}</FormError>
          <div className="flex justify-end">
            <button type="submit" className="btn-primaire text-sm max-sm:w-full" disabled={busy}>
              {busy ? m.resp.saving : m.resp.save}
            </button>
          </div>
        </form>
      </Panel>
    </section>
  );
}
