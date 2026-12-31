"use client";

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { dispoLabel, svgToLL } from "@/lib/helpers";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { HOSPITAL_KINDS, kindDef } from "@/lib/hospitals";
import { WardsEditor, autosumServices, type WardsEditorValue } from "@/components/health/WardsEditor";
import { ARGOS_WARD_REFERENCE } from "@/lib/types";
import type { HospitalKind, UnitReadiness } from "@/lib/types";
import { EMPTY_LOCATION, LocationCascade, locationLL, locationProvince, type LocationValue } from "@/components/org/LocationCascade";
import { CapabilityPicker } from "@/components/units/CapabilityPicker";
import type { Capability } from "@/lib/reco";
import { CORPS, CORPS_ICONS, type Corps } from "@/lib/corps";
import {
  COMPOSE_INPUT,
  COMPOSE_LABEL,
  ChoiceTiles,
  Composer,
  ComposerPreview,
  ComposerStep,
  DISPO_SIGNAL,
  Insignia,
  NodeCard,
  PointPicker,
  Preflight,
  RangeMeter,
  SidePicker,
  Stepper,
  readinessSignal,
  type PreflightItem,
} from "@/components/console";
import { HOSPITAL_KIND_ICONS, LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { loadOfOccupancy } from "@/lib/soins";
import { SUPPLY_SIGNAL } from "@/components/abris/signals";
import { BuildingTiles, ComposedPlan, KindTiles, PlanButton, TypologyNumbers, useKindName } from "@/components/abris/TypologyFields";
import { SiteComposer } from "@/components/abris/composeur/SiteComposer";
import { ShelterPreview } from "@/components/abris/maquette/ShelterPreview";
import { blankConfig, layoutTotals, withLayout, type LayoutDraft } from "@/lib/maquette";
import { NEW_TYPOLOGY, placesOf, typologyFields, type Typology } from "@/lib/shelter-typology";
import { distKmExact, proposeNear, resolvePoint, type ResolvedPlace } from "@/lib/geo";
import { SHELTER_NEAR, SHELTER_RINGS_KM, incidentChoices } from "@/lib/shelter-incident";
import { ChipPicker, LeadPicker } from "@/components/console";
import type { LeadChoice } from "@/lib/leads";
import { SHELTER_NEEDS, shelterNeedsText, type ShelterNeed } from "@/lib/shelter-needs";
import { sideOfHospital, sideOfUnit, type Side } from "@/lib/sides";
import { useHeldSides } from "@/lib/useHeldSides";

// ============================================================================
// IRIS — création des entités du réseau (unité, hôpital, abri)
//
// Les trois fenêtres parlent la langue de la console qu'elles alimentent
// (ADR 0033) : des étapes numérotées sur un rail, l'aperçu de la carte telle
// qu'elle apparaîtra dans OPSnet, Hospinet ou Abris, et la liste de ce qui
// manque avant de créer. Création via l'API (droits appliqués par le serveur,
// mutation auditée), puis rechargement du domaine. La position vient du
// référentiel (région, province, commune) ou d'un point posé sur la carte
// (`PointPicker`, ADR 0034), qui remplit à son tour la cascade. Chaque fiche
// peut nommer d'emblée son commandant, son directeur ou son responsable, un
// compte de la plateforme (`LeadPicker`, ADR 0035).
// ============================================================================

const labelCls = COMPOSE_LABEL;
const inputCls = COMPOSE_INPUT;
const aideCls = "mt-1 text-xs leading-snug text-fg-3";

const DISPOS: UnitReadiness[] = ["ready", "standby", "deployed"];

/**
 * Un champ et son libellé : le `label` englobe la saisie, il la nomme sans
 * identifiant à apparier. `aide` s'écrit dessous et se lit avec le libellé.
 */
function Field({ label, aide, className = "", children }: { label: string; aide?: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
      {aide && <span className={`block ${aideCls}`}>{aide}</span>}
    </label>
  );
}

/** La création a été refusée : le dire, plutôt que de laisser le bouton sans effet. */
function Refus() {
  const c = useModules().capacite;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
      <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
      {c.modals.failed}
    </p>
  );
}

/** Pied du compositeur : l'action sur toute la largeur, annuler dessous. */
function Actions({ onClose, onSubmit, disabled, busy, label, busyLabel }: { onClose: () => void; onSubmit: () => void; disabled: boolean; busy: boolean; label: string; busyLabel: string }) {
  const t = useDict();
  return (
    <div className="flex flex-col gap-2">
      <button type="button" className="btn-primaire w-full justify-center text-sm" onClick={onSubmit} disabled={disabled || busy}>
        <Icon path={UI_ICONS.plus} size={15} />
        {busy ? busyLabel : label}
      </button>
      <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm" onClick={onClose} disabled={busy}>
        {t.cancel}
      </button>
    </div>
  );
}

/**
 * Callback commun aux trois modales : l'identifiant de l'entité créée.
 * Le formulaire de compte s'en sert pour affecter aussitôt l'entité qu'il
 * vient de faire créer — sans deviner « la dernière de la liste ».
 */
type Created = (id: string) => void;

/**
 * Le lieu d'une fiche : la cascade, la localité saisie et le point posé sur
 * la carte. Poser le point remplit la cascade (et la localité) d'après lui ;
 * changer la cascade à la main retire le point, qui ne dirait plus le même
 * lieu.
 */
function usePlace() {
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [ville, setVille] = useState("");
  const [pin, setPin] = useState<[number, number] | null>(null);
  const onLoc = (next: LocationValue) => {
    setLoc(next);
    setPin(null);
    if (next.city) setVille(next.city);
  };
  // Stable : la proposition d'un abri près de son incident l'appelle depuis un effet.
  const onPick = useCallback((ll: [number, number], place: ResolvedPlace) => {
    setPin(ll);
    setLoc({ region: place.region ?? "", province: place.province ?? "", city: place.city ?? "" });
    if (place.city) setVille(place.city);
  }, []);
  const derived = locationLL(loc, provinces, cities) ?? null;
  const reset = () => {
    setLoc(EMPTY_LOCATION);
    setVille("");
    setPin(null);
  };
  return { loc, onLoc, ville, setVille, pin, setPin, onPick, derived, ll: pin ?? derived, reset };
}

/**
 * « Ajouter une unité » (Super Admin / Admin).
 *
 * Le commandant n'est pas un texte libre : c'est un compte de la plateforme,
 * choisi dans la liste (ADR 0035), et le serveur en tire le libellé. Il est
 * facultatif — la personne qui n'a pas encore de compte s'attache en créant
 * son compte. Le corps est demandé : une unité nouvelle se range d'emblée
 * dans OPSnet.
 */
export function AddUnitModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: Created }) {
  const t = useDict();
  const mods = useModules();
  const c = mods.capacite;
  const k = mods.console;
  const kc = k.compose;
  const o = k.opsnet;
  const { n, pct } = useFormat();
  const provinces = useArgos((s) => s.provinces);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const [corps, setCorps] = useState<Corps | "">("");
  const lieuState = usePlace();
  const { loc, onLoc, ville, setVille } = lieuState;
  const [eff, setEff] = useState(200);
  const [dispo, setDispo] = useState<UnitReadiness>("ready");
  const [readiness, setReadiness] = useState(85);
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [lead, setLead] = useState<LeadChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La fenêtre reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);

  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: !!nom.trim() },
    { key: "corps", label: kc.check_corps, ok: !!corps },
    { key: "place", label: kc.check_place, ok: !!loc.province },
    { key: "locality", label: kc.check_locality, ok: !!ville.trim() },
    { key: "strength", label: kc.check_strength, ok: eff > 0 },
    { key: "caps", label: kc.s_caps, ok: capabilities.length > 0, optional: true },
    { key: "lead", label: k.lead.title.unit, ok: !!lead, optional: true },
  ];
  const canSubmit = checks.every((x) => x.ok || x.optional);

  const submit = async () => {
    if (!canSubmit || busy || !corps) return;
    setBusy(true);
    setRefus(false);
    try {
      const p = locationProvince(loc, provinces);
      if (!p) return;
      const res = await api.createUnit({
        nom: nom.trim(),
        ville: ville.trim(),
        eff,
        dispo,
        readiness,
        corps,
        ...(capabilities.length ? { capabilities } : {}),
        ...(lead ? { lead: lead.matricule } : {}),
        x: p.x,
        y: p.y,
        ll: lieuState.ll ?? svgToLL(p.x, p.y),
      });
      if (res.error) {
        setRefus(true);
        return;
      }
      const created = res.data;
      await loadDomain();
      showToast(t.toast_unit);
      setNom(""); setCorps(""); lieuState.reset(); setCapabilities([]); setLead(null);
      if (created?.id) onCreated?.(created.id);
      onClose();
    } catch {
      // Liaison coupée : la requête n'a pas abouti, la saisie reste en place.
      setRefus(true);
    } finally {
      setBusy(false);
    }
  };

  const lieu = [ville.trim(), loc.province].filter(Boolean).join(" · ");
  const sig = readinessSignal(readiness);

  return (
    <Modal open={open} title={t.add_unit} onClose={onClose} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_unit}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_unit}
                place={lieu || kc.place_pending}
                status={{ label: dispoLabel(dispo, t), signal: DISPO_SIGNAL[dispo] }}
                insignia={corps ? <Insignia size="xs" code={k.corps[corps].short} title={k.corps[corps].long} /> : undefined}
                side={corps ? sideOfUnit({ corps }) : undefined}
                meter={{ label: o.card_readiness, value: readiness, signal: sig, display: pct(readiness) }}
                stats={[
                  { label: o.stat_eff, value: n(eff) },
                  { label: o.stat_engaged, value: n(0) },
                  { label: o.stat_caps, value: n(capabilities.length) },
                ]}
              />
            </ComposerPreview>
            <Preflight items={checks} />
            {refus && <Refus />}
            <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.lbl_create} busyLabel={c.modals.creating} />
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_unit_hint} done={!!(nom.trim() && corps)}>
          <Field label={t.h_name}>
            <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={c.modals.unit_name_ph} maxLength={120} />
          </Field>
          <ChoiceTiles
            label={k.corps_label}
            columns="grid-cols-2 sm:grid-cols-3"
            tiles={CORPS.map((v) => ({ value: v, code: k.corps[v].short, icon: CORPS_ICONS[v], title: k.corps[v].long, sub: mods.moyens.side[sideOfUnit({ corps: v })] }))}
            value={corps}
            onChange={setCorps}
          />
        </ComposerStep>
        <ComposerStep index={2} title={kc.s_place} hint={kc.s_place_hint} done={!!(loc.province && ville.trim())}>
          <LocationCascade value={loc} onChange={onLoc} />
          {/* La cascade porte déjà un champ « Ville » : celui-ci est la saisie libre qu'elle remplit. */}
          <Field label={c.modals.locality} aide={c.modals.city_help}>
            <input className={inputCls} value={ville} onChange={(e) => setVille(e.target.value)} />
          </Field>
          <PointPicker value={lieuState.pin} fallback={lieuState.derived} onPick={lieuState.onPick} onClear={() => lieuState.setPin(null)} title={nom.trim() || undefined} />
        </ComposerStep>
        <ComposerStep index={3} title={kc.s_force} hint={kc.s_force_hint} done={eff > 0}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Stepper label={t.ops_strength} value={eff} onChange={setEff} min={1} step={10} presets={[50, 100, 250, 500]} />
            <RangeMeter label={o.card_readiness} value={readiness} onChange={setReadiness} signal={sig} />
          </div>
          <ChoiceTiles
            label={kc.posture}
            compact
            columns="grid-cols-1 sm:grid-cols-3"
            tiles={DISPOS.map((v) => ({ value: v, title: dispoLabel(v, t), sub: kc.posture_sub[v], signal: DISPO_SIGNAL[v] }))}
            value={dispo}
            onChange={setDispo}
          />
        </ComposerStep>
        <ComposerStep index={4} title={kc.s_caps} hint={kc.s_caps_hint} optional={kc.optional} done={capabilities.length > 0}>
          <CapabilityPicker value={capabilities} onChange={setCapabilities} console />
        </ComposerStep>
        <ComposerStep index={5} last title={k.lead.step.unit} hint={k.lead.hint} optional={kc.optional} done={!!lead}>
          <LeadPicker kind="unit" value={lead} onChange={setLead} showHint={false} />
        </ComposerStep>
      </Composer>
    </Modal>
  );
}

/** « Ajouter un hôpital » (Super Admin / Admin) : la même console que l'unité. */
export function AddHospitalModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: Created }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const k = m.console;
  const kc = k.compose;
  const net = m.soins.net;
  const { n, pct } = useFormat();
  const provinces = useArgos((s) => s.provinces);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const lieuState = usePlace();
  const { loc, onLoc, ville, setVille } = lieuState;
  const [kind, setKind] = useState<HospitalKind | "">("");
  const [staff, setStaff] = useState(250);
  const [amb, setAmb] = useState(10);
  const [heli, setHeli] = useState(1);
  const [lead, setLead] = useState<LeadChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La fenêtre reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);

  // Valeurs par défaut = les 5 services flagués `default` du référentiel ARGOS (~50% part marché hospitalier).
  const defaultSvcs = (): WardsEditorValue[] =>
    ARGOS_WARD_REFERENCE.filter((r) => r.default)
      .map((r): WardsEditorValue => {
        // Presets réalistes pour un hôpital 200 lits :
        const presets: Record<string, [number, number]> = {
          rea:       [16, 11],
          chirurgie: [56, 46],
          medecine:  [64, 50],
          urgences:  [36, 28],
          pediatrie: [28, 20],
        };
        const [total, occ] = presets[r.key] ?? [10, 4];
        return { key: r.key, name: r.label, total, occ };
      });

  const [svcs, setSvcs] = useState<WardsEditorValue[]>(defaultSvcs());

  const { lits, occ, rea, reaOcc } = useMemo(() => autosumServices(svcs), [svcs]);
  const servicesOk = lits > 0 && svcs.every((s) => s.occ <= s.total);
  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: !!nom.trim() },
    { key: "kind", label: kc.check_kind, ok: !!kind },
    { key: "place", label: kc.check_place, ok: !!loc.province },
    { key: "locality", label: kc.check_locality, ok: !!ville.trim() },
    { key: "beds", label: kc.check_beds, ok: servicesOk },
    { key: "lead", label: k.lead.title.hospital, ok: !!lead, optional: true },
  ];
  const canSubmit = checks.every((x) => x.ok || x.optional);

  const submit = async () => {
    if (!canSubmit || busy || !kind) return;
    setBusy(true);
    setRefus(false);
    try {
      const p = locationProvince(loc, provinces);
      if (!p) return;
      const res = await api.createHospital({
        nom: nom.trim(),
        ville: ville.trim(),
        kind,
        type: kindDef(kind).long,
        region: p.region,
        province: p.v,
        lits,
        rea,
        staff,
        amb,
        heli,
        ...(lead ? { lead: lead.matricule } : {}),
        x: p.x,
        y: p.y,
        ll: lieuState.ll ?? svgToLL(p.x, p.y),
      });
      if (res.error) {
        setRefus(true);
        return;
      }
      // Services de soins et taux d'occupation ne font PAS partie du contrat de
      // CRÉATION d'un établissement : l'API valide en `forbidNonWhitelisted`, les
      // envoyer ici faisait échouer la requête en 400. Les services ont leur
      // propre sous-ressource — on crée l'établissement, puis ses services.
      const created = res.data;
      // Un service refusé n'annule pas l'établissement : il est compté, et dit.
      let refuses = 0;
      if (created?.id) {
        for (const svc of svcs) {
          const ward = await api.createWard(created.id, { nom: svc.name, lits: svc.total, occ: svc.occ, statut: "open" });
          if (ward.error) refuses++;
        }
        // Les lits occupés et le personnel saisis ici sont la PREMIÈRE
        // déclaration de l'établissement : sans elle, la fiche s'ouvrirait
        // « occupation non déclarée » alors que l'aperçu montrait la charge.
        // Un refus ne défait rien : l'établissement existe, il déclarera.
        await api.updateHospital(created.id, { occ, reaOcc, staff, amb, heli });
      }
      await loadDomain();
      showToast(refuses > 0 ? tpl(c.modals.wards_partial, { n: refuses }) : t.toast_hosp);
      setNom(""); setKind(""); setSvcs(defaultSvcs()); lieuState.reset(); setLead(null);
      if (created?.id) onCreated?.(created.id);
      onClose();
    } catch {
      // Liaison coupée : la requête n'a pas abouti, la saisie reste en place.
      setRefus(true);
    } finally {
      setBusy(false);
    }
  };

  const occupation = lits > 0 ? Math.round((100 * occ) / lits) : null;
  const charge = loadOfOccupancy(occupation);
  const sig = LOAD_SIGNAL[charge];
  const lieu = [ville.trim(), loc.region].filter(Boolean).join(" · ");
  const sur = (total: number) => tpl(k.of, { t: n(total) });

  return (
    <Modal open={open} title={t.add_hosp} onClose={onClose} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_hospital}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_hospital}
                place={lieu || kc.place_pending}
                status={{ label: net.load[charge], signal: sig }}
                insignia={kind ? <Insignia size="xs" code={net.kinds[kind].code} title={net.kinds[kind].name} /> : undefined}
                side={kind ? sideOfHospital({ kind }) : undefined}
                meter={{ label: net.card_occupancy, value: occupation, signal: sig, display: occupation === null ? undefined : pct(occupation) }}
                stats={[
                  { label: net.stat_free_beds, value: n(Math.max(0, lits - occ)), sub: sur(lits), signal: lits > 0 && lits - occ <= 0 ? "crit" : undefined },
                  { label: net.stat_icu_free, value: n(Math.max(0, rea - reaOcc)), sub: sur(rea), signal: rea > 0 && rea - reaOcc <= 0 ? "crit" : undefined },
                  { label: net.stat_staff, value: n(staff) },
                ]}
              />
            </ComposerPreview>
            <Preflight items={checks} />
            {refus && <Refus />}
            <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.lbl_create} busyLabel={c.modals.creating} />
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_hospital_hint} done={!!(nom.trim() && kind)}>
          <Field label={t.h_name}>
            <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={c.modals.hospital_name_ph} maxLength={160} />
          </Field>
          <ChoiceTiles
            label={t.hn_filter_kind}
            tiles={HOSPITAL_KINDS.filter((d) => !d.campagne).map((d) => ({
              value: d.kind,
              code: net.kinds[d.kind].code,
              icon: HOSPITAL_KIND_ICONS[d.kind],
              title: m.sante.kind_long[d.kind],
            }))}
            value={kind}
            onChange={setKind}
          />
        </ComposerStep>
        <ComposerStep index={2} title={kc.s_place} hint={kc.s_place_hint} done={!!(loc.province && ville.trim())}>
          <LocationCascade value={loc} onChange={onLoc} />
          {/* La cascade porte déjà un champ « Ville » : celui-ci est la saisie libre qu'elle remplit. */}
          <Field label={c.modals.locality} aide={c.modals.city_help}>
            <input className={inputCls} value={ville} onChange={(e) => setVille(e.target.value)} />
          </Field>
          <PointPicker value={lieuState.pin} fallback={lieuState.derived} onPick={lieuState.onPick} onClear={() => lieuState.setPin(null)} title={nom.trim() || undefined} />
        </ComposerStep>
        <ComposerStep index={3} title={kc.s_beds} hint={kc.s_beds_hint} done={servicesOk}>
          <WardsEditor value={svcs} onChange={setSvcs} />
        </ComposerStep>
        <ComposerStep index={4} title={kc.s_means} hint={kc.s_means_hint} done={staff > 0}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <Stepper label={t.staff} value={staff} onChange={setStaff} step={10} presets={[100, 250, 500, 1000]} />
            <Stepper label={t.lbl_amb} value={amb} onChange={setAmb} presets={[5, 10, 20]} />
            <Stepper label={t.lbl_heli} value={heli} onChange={setHeli} presets={[0, 1, 2]} />
          </div>
        </ComposerStep>
        <ComposerStep index={5} last title={k.lead.step.hospital} hint={k.lead.hint} optional={kc.optional} done={!!lead}>
          <LeadPicker kind="hospital" value={lead} onChange={setLead} showHint={false} />
        </ComposerStep>
      </Composer>
    </Modal>
  );
}

/**
 * « Ouvrir un abri » (Abris), dans la même console.
 *
 * La COMMUNE, et non une province, parce que c'est elle qui donne sa position à
 * l'abri : l'affecteur résout le chef-lieu dans le référentiel souverain plutôt
 * que d'inventer des coordonnées. Une commune absente du référentiel n'empêche
 * pas d'ouvrir l'abri — elle le prive seulement du classement par trajet, ce
 * que l'écran dit.
 *
 * Les répartitions par âge ne sont pas demandées : un abri qu'on ouvre n'a pas
 * encore de recensement, et un champ pré-rempli se lirait comme un dénombrement.
 */
export function AddShelterModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: Created }) {
  const t = useDict();
  const m = useModules();
  const k = m.console;
  const kc = k.compose;
  const a = m.entites.ab;
  const { n, pct } = useFormat();
  const uid = useId();
  const cities = useArgos((s) => s.cities);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const lieuState = usePlace();
  const { loc, onLoc, ville, setVille } = lieuState;
  const provinces = useArgos((s) => s.provinces);
  const incidents = useArgos((s) => s.incidents);
  // L'opération servie (ADR 0036), facultative : un abri peut n'en servir
  // aucune. Choisie, elle propose la localité voisine, hors de la zone
  // touchée, une fois par incident — un point déplacé ensuite reste où il est.
  const choix = incidentChoices(incidents);
  const [incidentId, setIncidentId] = useState("");
  const [proposedFor, setProposedFor] = useState<string | null>(null);
  const incident = choix.find((i) => i.id === incidentId) ?? null;
  const incidentLL = (incident?.ll as [number, number] | undefined) ?? null;
  const proposal = useMemo(
    () => (incidentLL && (cities.length || provinces.length) ? proposeNear(incidentLL, { cities, provinces }, SHELTER_NEAR) : null),
    [incidentLL, cities, provinces],
  );
  const { onPick } = lieuState;
  useEffect(() => {
    if (!incident || !proposal || proposedFor === incident.id) return;
    setProposedFor(incident.id);
    onPick(proposal.ll, resolvePoint(proposal.ll, { provinces, cities }));
  }, [incident, proposal, proposedFor, provinces, cities, onPick]);
  // Typologie : un camp de tentes DÉDUIT sa capacité (tentes × personnes par
  // tente) ; un bâtiment en dur la saisit et dit sa nature ; un hybride ajoute
  // l'un à l'autre. Un plan composé (ADR 0054) prend le pas : le type et les
  // places viennent alors de ses composants.
  const [typo, setTypo] = useState<Typology>(NEW_TYPOLOGY);
  const [layout, setLayout] = useState<LayoutDraft | null>(null);
  const [composing, setComposing] = useState(false);
  const composed = useMemo(() => (layout ? layoutTotals(layout.parts) : null), [layout]);
  const kind = composed?.kind ?? typo.kind ?? "dur";
  const places = composed ? composed.beds : placesOf(typo);
  const kindName = useKindName();
  // Le côté de qui l'ouvre ; l'Administration choisit, civil sauf mention contraire.
  const held = useHeldSides();
  const [chosenSide, setChosenSide] = useState<Side>("civil");
  const side = held.includes(chosenSide) ? chosenSide : held[0];
  const [staff, setStaff] = useState(0);
  const [supplies, setSupplies] = useState<"ok" | "low" | "critical">("ok");
  const [needItems, setNeedItems] = useState<ShelterNeed[]>([]);
  const [needs, setNeeds] = useState("");
  const [lead, setLead] = useState<LeadChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La fenêtre reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);

  const connue = useMemo(
    () => cities.some((c) => c.v.trim().toLocaleLowerCase("fr") === ville.trim().toLocaleLowerCase("fr")),
    [cities, ville],
  );
  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: !!nom.trim() },
    { key: "locality", label: kc.check_locality, ok: !!ville.trim() },
    { key: "capacity", label: kc.check_capacity, ok: places > 0 },
    { key: "place", label: kc.check_place, ok: !!loc.province, optional: true },
    { key: "lead", label: k.lead.title.shelter, ok: !!lead, optional: true },
  ];
  const canSubmit = checks.every((x) => x.ok || x.optional);

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    setRefus(false);
    try {
      const ll = lieuState.ll;
      const res = await api.createShelter({
        nom: nom.trim(),
        ville: ville.trim(),
        kind,
        side,
        ...(layout ? { layout, ...(kind === "tentes" ? {} : { building: typo.building }) } : typologyFields(typo)),
        ...(loc.region ? { region: loc.region as never } : {}),
        ...(loc.province ? { province: loc.province } : {}),
        ...(ll ? { ll } : {}),
        staff,
        supplies,
        ...(needItems.length ? { needItems } : {}),
        ...(needs.trim() ? { needs: needs.trim() } : {}),
        ...(lead ? { lead: lead.matricule } : {}),
        ...(incidentId ? { incidentId } : {}),
      });
      if (res.error) {
        setRefus(true);
        return;
      }
      const created = res.data;
      await loadDomain();
      showToast(t.ops_shelter_created);
      setNom(""); setNeeds(""); setNeedItems([]); setLead(null); setIncidentId(""); setProposedFor(null); setChosenSide("civil"); setTypo(NEW_TYPOLOGY); setLayout(null); lieuState.reset();
      if (created?.id) onCreated?.(created.id);
      onClose();
    } catch {
      // Liaison coupée : la requête n'a pas abouti, la saisie reste en place.
      setRefus(true);
    } finally {
      setBusy(false);
    }
  };

  const villesId = `${uid}-villes`;
  const aideVilleId = `${uid}-ville-aide`;
  const fam = a.family[kind];
  const lieu = [ville.trim(), loc.province, incident?.id].filter(Boolean).join(" · ");
  const besoins = shelterNeedsText({ needs, needItems }, m.console.needs.items);
  const op = k.shelter_op;
  const ll = lieuState.ll;
  const same = (p: [number, number] | null, q: [number, number] | null | undefined) => !!p && !!q && Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
  const context = incident && incidentLL ? { ll: incidentLL, label: `${incident.id} · ${incident.titre}`, ringsKm: SHELTER_RINGS_KM } : null;
  const pointNote =
    incident && proposal && same(lieuState.pin, proposal.ll)
      ? proposal.towards
        ? tpl(kc.mobile_proposed, { km: n(proposal.km), city: proposal.towards })
        : tpl(kc.mobile_proposed_bare, { km: n(proposal.km) })
      : incidentLL && ll
        ? tpl(kc.point_from_context, { km: n(Math.round(distKmExact(incidentLL, ll) * 10) / 10), label: incident?.id ?? "" })
        : undefined;
  // Ce que la maquette et le configurateur lisent de la saisie en cours.
  const typed = blankConfig({ nom: nom.trim(), kind: typo.kind, ...typologyFields(typo), capacity: placesOf(typo), staff, supplies, needItems });
  const shown = layout ? withLayout(typed, layout) : typed;

  return (
    <>
    <Modal open={open} title={t.ops_add_shelter} onClose={onClose} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_shelter}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_shelter}
                place={lieu || kc.place_pending}
                status={{ label: a.saturation.ok, signal: "ok" }}
                insignia={<Insignia size="xs" code={fam.code} title={fam.long} />}
                side={side}
                meter={{ label: a.card_occupancy, value: 0, signal: "ok", display: pct(0) }}
                stats={[
                  { label: a.stat_free, value: n(places), sub: tpl(k.of, { t: n(places) }) },
                  { label: a.stat_children, value: "—" },
                  { label: a.stat_staffing, value: staff > 0 ? n(staff) : "—" },
                ]}
                note={
                  supplies === "critical"
                    ? { label: besoins ? tpl(a.note_rupture, { needs: besoins }) : a.note_rupture_bare, signal: "crit" }
                    : supplies === "low"
                      ? { label: besoins ? tpl(a.note_low, { needs: besoins }) : a.note_low_bare, signal: "warn" }
                      : undefined
                }
              />
            </ComposerPreview>
            <Preflight items={checks} />
            {refus && <Refus />}
            <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.ops_open_shelter} busyLabel={t.trk_saving} />
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_shelter_hint} done={!!nom.trim()}>
          <Field label={t.ops_shelter_name}>
            <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} />
          </Field>
          {layout ? (
            <div>
              <p className={labelCls}>{m.shelters.kind}</p>
              <p className="text-sm font-semibold text-fg">{kindName(kind)}</p>
              <p className={aideCls}>{m.composeur.capacity_from_plan}</p>
            </div>
          ) : (
            <KindTiles value={typo} onChange={setTypo} />
          )}
          <SidePicker value={side} onChange={setChosenSide} />
        </ComposerStep>
        <ComposerStep index={2} title={kc.s_place} hint={kc.s_place_hint} done={!!ville.trim()}>
          {/* Sans opération à montrer (un responsable d'abri ne lit pas les
              incidents), le champ n'apparaît pas : l'abri s'ouvre hors opération. */}
          {choix.length > 0 && (
            <Field label={op.label} aide={incident ? op.rings : op.hint}>
              <select
                className={inputCls}
                value={incidentId}
                onChange={(e) => {
                  setIncidentId(e.target.value);
                  setProposedFor(null);
                }}
              >
                <option value="">{op.none_option}</option>
                {choix.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.id} — {i.titre}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <LocationCascade value={loc} onChange={onLoc} />
          <div>
            <Field label={t.ops_shelter_city}>
              {/* Saisie libre AVEC liste de suggestions : le référentiel aide sans
                  interdire — une commune absente doit rester ouvrable. */}
              <input className={inputCls} value={ville} onChange={(e) => setVille(e.target.value)} list={villesId} maxLength={60} aria-describedby={aideVilleId} />
            </Field>
            <datalist id={villesId}>
              {cities.map((c) => (
                <option key={c.v} value={c.v} />
              ))}
            </datalist>
            <p id={aideVilleId} className={aideCls}>
              {ville.trim() === "" ? t.ops_city_help : connue ? t.ops_city_known : t.ops_city_unknown}
            </p>
          </div>
          <PointPicker
            value={lieuState.pin}
            fallback={lieuState.derived}
            onPick={lieuState.onPick}
            onClear={() => lieuState.setPin(null)}
            title={nom.trim() || undefined}
            context={context}
            note={pointNote}
          />
        </ComposerStep>
        <ComposerStep index={3} title={kc.s_capacity} hint={layout ? kc.s_capacity_plan_hint : { tentes: kc.s_capacity_tents_hint, dur: kc.s_capacity_hard_hint, hybride: kc.s_capacity_hybrid_hint }[kind]} done={places > 0}>
          {layout ? (
            <>
              {kind !== "tentes" && <BuildingTiles value={typo.building} onChange={(building) => setTypo((v) => ({ ...v, building }))} />}
              <ComposedPlan
                layout={layout}
                actions={
                  <>
                    <PlanButton composed onClick={() => setComposing(true)} />
                    <button type="button" className="btn-discret px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={() => setLayout(null)}>
                      <Icon path={UI_ICONS.refresh} size={14} />
                      {m.composeur.back_auto}
                    </button>
                  </>
                }
              />
            </>
          ) : (
            <>
              <TypologyNumbers value={typo} onChange={setTypo} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <PlanButton composed={false} onClick={() => setComposing(true)} />
                <p className="min-w-0 flex-1 basis-52 text-xs leading-snug text-fg-3">{m.composeur.compose_hint}</p>
              </div>
            </>
          )}
          {/* La maquette n'existe que fenêtre ouverte : un contexte graphique ne reste pas pris derrière elle. */}
          {open && places > 0 && (
            <ShelterPreview
              config={shown}
              ll={ll}
            />
          )}
        </ComposerStep>
        <ComposerStep index={4} title={kc.s_supply} hint={kc.s_supply_hint} done={staff > 0}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Stepper label={t.ops_staff} value={staff} onChange={setStaff} presets={[5, 10, 20]} />
          </div>
          <ChoiceTiles
            label={t.ops_supplies}
            compact
            columns="grid-cols-1 sm:grid-cols-3"
            tiles={(["ok", "low", "critical"] as const).map((v) => ({ value: v, title: m.shelters[`sup_${v}` as const], signal: SUPPLY_SIGNAL[v] }))}
            value={supplies}
            onChange={setSupplies}
          />
          <ChipPicker
            legend={m.console.needs.legend}
            options={SHELTER_NEEDS.map((v) => ({ value: v, label: m.console.needs.items[v] }))}
            value={needItems}
            onChange={setNeedItems}
          />
          <Field label={m.console.needs.remark} aide={m.console.needs.hint}>
            <input className={inputCls} value={needs} onChange={(e) => setNeeds(e.target.value)} maxLength={200} placeholder={m.console.needs.remark_ph} />
          </Field>
        </ComposerStep>
        <ComposerStep index={5} last title={k.lead.step.shelter} hint={k.lead.hint} optional={kc.optional} done={!!lead}>
          <LeadPicker kind="shelter" value={lead} onChange={setLead} showHint={false} />
        </ComposerStep>
      </Composer>
    </Modal>
    {open && composing && <SiteComposer name={nom.trim()} config={typed} saved={layout} ll={ll} onClose={() => setComposing(false)} onUse={setLayout} />}
    </>
  );
}
