"use client";

// ============================================================================
// IRIS — un site mortuaire fixe de plus, dans le compositeur de la console
//
// La même fenêtre que la création d'une unité, d'un établissement ou d'un
// abri (ADR 0033, 0034) : des étapes sur un rail, l'aperçu de la carte telle
// qu'elle apparaîtra dans le service morgue, ce qui manque avant de créer.
// La morgue suit la logique des hôpitaux : un échelon (institut régional ou
// chambre mortuaire de ville), un établissement de rattachement s'il y en a
// un (sa position, sa région et sa ville sont alors proposées), la cascade
// région → province → commune et le point posé sur la carte.
// ============================================================================

import { useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { ResolvedPlace } from "@/lib/geo";
import { EMPTY_LOCATION, LocationCascade, locationLL, locationProvince, type LocationValue } from "@/components/org/LocationCascade";
import { MORGUE_TYPES, type MorgueLevel, type MorgueType } from "@/lib/types";
import {
  COMPOSE_INPUT,
  COMPOSE_LABEL,
  ChoiceTiles,
  Composer,
  ComposerPreview,
  ComposerStep,
  Insignia,
  LeadPicker,
  NodeCard,
  PointPicker,
  Preflight,
  SidePicker,
  Stepper,
  type PreflightItem,
} from "@/components/console";
import type { LeadChoice } from "@/lib/leads";
import { MORGUE_LEVEL_ICONS, MORGUE_TYPE_ICONS } from "@/components/morgue/morgueConsole";
import { sideOfHospital, sideOfMorgue, type Side } from "@/lib/sides";
import { useHeldSides } from "@/lib/useHeldSides";

export function MorgueField({ label, aide, children }: { label: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className={COMPOSE_LABEL}>{label}</span>
      {children}
      {aide && <span className="mt-1 block text-xs leading-snug text-fg-3">{aide}</span>}
    </label>
  );
}

/** Pied du compositeur : le refus s'il y en a un, l'action, annuler. */
export function MorgueActions({
  error,
  onClose,
  onSubmit,
  disabled,
  busy,
  label,
  busyLabel,
}: {
  error: string | null;
  onClose: () => void;
  onSubmit: () => void;
  disabled: boolean;
  busy: boolean;
  label: string;
  busyLabel: string;
}) {
  const t = useDict();
  return (
    <>
      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
          <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <button type="button" className="btn-primaire w-full justify-center text-sm" onClick={onSubmit} disabled={disabled || busy} aria-busy={busy}>
          <Icon path={UI_ICONS.plus} size={15} />
          {busy ? busyLabel : label}
        </button>
        <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm" onClick={onClose} disabled={busy}>
          {t.cancel}
        </button>
      </div>
    </>
  );
}

export function AddMorgueModal({ onClose, onDone, onCreated }: { onClose: () => void; onDone: () => void; onCreated?: (id: string) => void }) {
  const m = useModules();
  const mo = m.morgue;
  const k = m.console;
  const kc = k.compose;
  const km = k.morgues;
  const { n, pct } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const hospitals = useArgos((s) => s.hospitals);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const [nom, setNom] = useState("");
  const [level, setLevel] = useState<MorgueLevel>("city");
  const [type, setType] = useState<MorgueType>("hospital");
  /** Choisi à la main ; tant qu'il ne l'est pas, il suit l'établissement qui abrite la morgue. */
  const [chosenSide, setChosenSide] = useState<Side | null>(null);
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  /** Un point posé sur la carte prime sur l'établissement et la commune. */
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [hospitalId, setHospitalId] = useState("");
  const [capacity, setCapacity] = useState(30);
  const [staff, setStaff] = useState(6);
  const [lead, setLead] = useState<LeadChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const held = useHeldSides();
  // Les établissements de la région choisie d'abord ; tous si aucune région.
  const candidats = useMemo(
    () => hospitals.filter((h) => held.includes(sideOfHospital(h))).sort((a, b) => Number((b.region ?? "") === loc.region) - Number((a.region ?? "") === loc.region) || a.nom.localeCompare(b.nom, "fr")),
    [hospitals, held, loc.region],
  );
  const hosp = hospitals.find((h) => h.id === hospitalId) ?? null;
  const natural = chosenSide ?? sideOfMorgue({ kind: "fixed", hospitalId }, hospitals);
  const side = held.includes(natural) ? natural : held[0];
  const p = locationProvince(loc, provinces);
  const region = loc.region || hosp?.region || "";
  const ville = loc.city || hosp?.ville || "";
  const derived = locationLL(loc, provinces, cities) ?? hosp?.ll ?? null;
  const ll = pin ?? derived;

  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: nom.trim().length >= 2 },
    { key: "place", label: kc.check_locality, ok: !!region && !!ville },
    { key: "position", label: kc.check_position, ok: !!ll },
    { key: "capacity", label: kc.check_capacity, ok: capacity > 0 },
    { key: "lead", label: k.lead.title.morgue, ok: !!lead, optional: true },
  ];
  const pret = checks.every((c) => c.ok || c.optional);

  const choisirEtablissement = (id: string) => {
    setHospitalId(id);
    setError(null);
    const h = hospitals.find((x) => x.id === id);
    // Rattachée, la morgue part du lieu de son établissement : la cascade le reprend s'il est vide.
    if (h && !loc.region) {
      const province = h.province ?? "";
      const commune = cities.some((c) => c.v === h.ville) ? h.ville : "";
      setLoc({ region: h.region ?? "", province, city: commune });
    }
  };

  const submit = async () => {
    if (!pret || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.createMorgue({
        nom: nom.trim(),
        type,
        level,
        side,
        region,
        province: p?.v ?? hosp?.province,
        ville,
        hospitalId: hospitalId || undefined,
        capacity,
        staff,
        ...(ll ? { ll } : {}),
        ...(lead ? { lead: lead.matricule } : {}),
      });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(mo.err_denied);
        return;
      }
      showToast(mo.added);
      // Les listes qui proposent les sites (affectation d'un responsable, wizard) se rechargent.
      await reloadMorgues();
      const created = res.data;
      if (created?.id) onCreated?.(created.id);
      onDone();
    } catch {
      setError(m.capacite.fieldHosp.err_network);
    } finally {
      setBusy(false);
    }
  };

  const lieu = [ville, p?.v ?? hosp?.province].filter(Boolean).join(" · ");

  return (
    <Modal open onClose={() => !busy && onClose()} title={mo.add_title} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_morgue}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_morgue}
                place={lieu || kc.place_pending}
                status={{ label: km.load.free, signal: "ok" }}
                insignia={<Insignia size="xs" code={km.code[level]} title={level === "regional" ? mo.level_regional : mo.level_city} />}
                side={side}
                meter={{ label: km.card_occupancy, value: 0, signal: "ok", display: pct(0) }}
                stats={[
                  { label: km.stat_free, value: n(capacity), sub: tpl(k.of, { t: n(capacity) }) },
                  { label: km.stat_to_identify, value: "—" },
                  { label: km.stat_staff, value: staff > 0 ? n(staff) : "—" },
                ]}
                note={hosp ? { label: `${mo.attached} ${hosp.nom}`, signal: "info" } : undefined}
              />
            </ComposerPreview>
            <Preflight items={checks} />
            <MorgueActions error={error} onClose={onClose} onSubmit={() => void submit()} disabled={!pret} busy={busy} label={mo.add_btn} busyLabel={m.resp.saving} />
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_morgue_hint} done={nom.trim().length >= 2}>
          <MorgueField label={mo.a_name}>
            <input className={COMPOSE_INPUT} dir="auto" placeholder={mo.a_name_ph} value={nom} maxLength={120} onChange={(e) => { setNom(e.target.value); setError(null); }} />
          </MorgueField>
          <ChoiceTiles
            label={mo.a_level}
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={(["regional", "city"] as const).map((v) => ({
              value: v,
              code: km.code[v],
              icon: MORGUE_LEVEL_ICONS[v],
              title: v === "regional" ? mo.level_regional : mo.level_city,
              sub: kc.level_sub[v],
            }))}
            value={level}
            onChange={setLevel}
          />
          <ChoiceTiles
            label={mo.a_type}
            columns="grid-cols-2 sm:grid-cols-4"
            tiles={MORGUE_TYPES.map((v) => ({ value: v, icon: MORGUE_TYPE_ICONS[v], title: mo.types[v] }))}
            value={type}
            onChange={setType}
          />
        </ComposerStep>

        <ComposerStep index={2} title={kc.s_attach} hint={kc.s_attach_morgue_hint} done={true} optional={kc.optional}>
          <MorgueField label={mo.a_hospital} aide={mo.a_hospital_hint}>
            <select className={COMPOSE_INPUT} value={hospitalId} onChange={(e) => choisirEtablissement(e.target.value)}>
              <option value="">{mo.a_hospital_none}</option>
              {candidats.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.nom}
                  {h.ville ? ` · ${h.ville}` : ""}
                </option>
              ))}
            </select>
          </MorgueField>
          <SidePicker value={side} onChange={setChosenSide} />
        </ComposerStep>

        <ComposerStep index={3} title={kc.s_place} hint={kc.s_morgue_place_hint} done={!!region && !!ville && !!ll}>
          <LocationCascade
            value={loc}
            onChange={(next) => {
              setLoc(next);
              setPin(null);
            }}
          />
          <PointPicker
            value={pin}
            fallback={derived}
            onPick={(point: [number, number], place: ResolvedPlace) => {
              setPin(point);
              setLoc({ region: place.region ?? "", province: place.province ?? "", city: place.city ?? "" });
            }}
            onClear={() => setPin(null)}
            title={nom.trim() || undefined}
          />
        </ComposerStep>

        <ComposerStep index={4} title={kc.s_morgue_capacity} hint={kc.s_morgue_capacity_hint} done={capacity > 0}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Stepper label={mo.d_capacity} value={capacity} onChange={setCapacity} min={1} max={5000} presets={[12, 30, 60, 120]} />
            <Stepper label={mo.d_staff} value={staff} onChange={setStaff} min={0} max={500} presets={[2, 4, 6, 10]} />
          </div>
        </ComposerStep>

        <ComposerStep index={5} last title={k.lead.step.morgue} hint={k.lead.hint} optional={kc.optional} done={!!lead}>
          <LeadPicker kind="morgue" value={lead} onChange={setLead} showHint={false} />
        </ComposerStep>
      </Composer>
    </Modal>
  );
}
