"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { dispoLabel, svgToLL } from "@/lib/helpers";
import { labelValue, tpl } from "@/lib/i18n/format";
import { HOSPITAL_KINDS, kindDef, kindLabel } from "@/lib/hospitals";
import { HealthGlyph } from "@/components/health/HealthGlyph";
import { WardsEditor, autosumServices, type WardsEditorValue } from "@/components/health/WardsEditor";
import { ARGOS_WARD_REFERENCE } from "@/lib/types";
import type { HospitalKind, UnitReadiness } from "@/lib/types";
import type { ShelterBuilding, ShelterKind } from "@/lib/data/modules";
import { EMPTY_LOCATION, LocationCascade, locationLL, locationProvince, type LocationValue } from "@/components/org/LocationCascade";
import { useNombre } from "@/components/opsnet/OpsnetParts";
import { CapabilityPicker } from "@/components/units/CapabilityPicker";
import type { Capability } from "@/lib/reco";
import { CORPS, type Corps } from "@/lib/corps";

// ============================================================================
// ARGOS — modales de création d'entités organisationnelles (unité, hôpital, abri)
// Création via l'API (RBAC org:*:manage appliqué serveur, mutation auditée),
// puis rechargement du domaine. La position vient d'une province de référence
// (coordonnées SVG → géographiques, comme le wizard incident).
// ============================================================================

const labelCls = "mb-1 block text-xs font-medium text-fg-2";
// 16 px sur téléphone : sous cette taille, iOS zoome à la mise au point.
const inputCls = "input-champ text-base md:text-sm";
const aideCls = "mt-1 text-xs leading-snug text-fg-3";
/** Choix exclusif présenté en boutons : l'or marque la sélection. */
const choixCls = (actif: boolean) =>
  `flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
    actif ? "border-accent bg-accent-fill/10 text-accent" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
  }`;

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

/** Pied d'une modale de création : annuler, en retrait, puis l'action. */
function Actions({ onClose, onSubmit, disabled, busy, label, busyLabel }: { onClose: () => void; onSubmit: () => void; disabled: boolean; busy: boolean; label: string; busyLabel: string }) {
  const t = useDict();
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose} disabled={busy}>
        {t.cancel}
      </button>
      <button type="button" className="btn-primaire text-sm" onClick={onSubmit} disabled={disabled || busy}>
        {busy ? busyLabel : label}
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
 * Modale « Ajouter une unité » (Super Admin / Admin).
 *
 * Plus de champ « commandant » : le commandant est le compte responsable
 * d'unité AFFECTÉ à l'unité, pas un texte saisi ici. Un texte libre et un
 * compte affecté auraient fini par se contredire.
 */
export function AddUnitModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: Created }) {
  const t = useDict();
  const mods = useModules();
  const c = mods.capacite;
  const k = mods.console;
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const [corps, setCorps] = useState<Corps | "">("");
  const [ville, setVille] = useState("");
  const [eff, setEff] = useState(200);
  const [dispo, setDispo] = useState<UnitReadiness>("ready");
  const [readiness, setReadiness] = useState(85);
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La modale reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);

  // Choisir une ville dans la cascade remplit le champ ville ; il reste
  // modifiable pour une localité absente du référentiel.
  const onLoc = (next: LocationValue) => {
    setLoc(next);
    if (next.city) setVille(next.city);
  };
  const canSubmit = !!(nom.trim() && ville.trim() && loc.province && eff > 0);

  const submit = async () => {
    if (!canSubmit || busy) return;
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
        ...(corps ? { corps } : {}),
        ...(capabilities.length ? { capabilities } : {}),
        x: p.x,
        y: p.y,
        ll: locationLL(loc, provinces, cities) ?? svgToLL(p.x, p.y),
      });
      if (res.error) {
        setRefus(true);
        return;
      }
      const created = res.data;
      await loadDomain();
      showToast(t.toast_unit);
      setNom(""); setCorps(""); setVille(""); setLoc(EMPTY_LOCATION); setCapabilities([]);
      if (created?.id) onCreated?.(created.id);
      onClose();
    } catch {
      // Liaison coupée : la requête n'a pas abouti, la saisie reste en place.
      setRefus(true);
    } finally {
      setBusy(false);
    }
  };

  const dispoOptions: UnitReadiness[] = ["ready", "standby", "deployed"];

  return (
    <Modal open={open} title={t.add_unit} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <Field label={t.h_name}>
          <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={c.modals.unit_name_ph} />
        </Field>
        <Field label={k.corps_label} aide={k.corps_hint}>
          <select className={inputCls} value={corps} onChange={(e) => setCorps(e.target.value as Corps | "")}>
            <option value="">{k.corps_choose}</option>
            {CORPS.map((v) => (
              <option key={v} value={v}>{`${k.corps[v].short} · ${k.corps[v].long}`}</option>
            ))}
          </select>
        </Field>
        <LocationCascade value={loc} onChange={onLoc} />
        {/* La cascade porte déjà un champ « Ville » : celui-ci est la saisie libre qu'elle remplit. */}
        <Field label={c.modals.locality} aide={c.modals.city_help}>
          <input className={inputCls} value={ville} onChange={(e) => setVille(e.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label={t.ops_strength}>
            <input type="number" min={1} inputMode="numeric" className={inputCls} value={eff} onChange={(e) => setEff(Math.max(1, Number(e.target.value) || 1))} />
          </Field>
          <Field label={t.ops_status}>
            <select className={inputCls} value={dispo} onChange={(e) => setDispo(e.target.value as UnitReadiness)}>
              {dispoOptions.map((v) => (
                <option key={v} value={v}>{dispoLabel(v, t)}</option>
              ))}
            </select>
          </Field>
          <Field label={`${t.ops_readiness} (%)`}>
            <input type="number" min={0} max={100} inputMode="numeric" className={inputCls} value={readiness} onChange={(e) => setReadiness(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
          </Field>
        </div>
        <CapabilityPicker value={capabilities} onChange={setCapabilities} />
        {refus && <Refus />}
        <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.lbl_create} busyLabel={c.modals.creating} />
      </div>
    </Modal>
  );
}

/** Modale « Ajouter un hôpital » (Super Admin / Admin). */
export function AddHospitalModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: Created }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const [ville, setVille] = useState("");
  const [kind, setKind] = useState<HospitalKind>("mil");
  const [staff, setStaff] = useState(250);
  const [amb, setAmb] = useState(10);
  const [heli, setHeli] = useState(1);
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La modale reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);
  const onLoc = (next: LocationValue) => {
    setLoc(next);
    if (next.city) setVille(next.city);
  };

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

  const { lits, rea } = useMemo(() => autosumServices(svcs), [svcs]);
  const canSubmit = !!(nom.trim() && ville.trim() && loc.province && lits > 0 && svcs.every((s) => s.occ <= s.total));

  const submit = async () => {
    if (!canSubmit || busy) return;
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
        x: p.x,
        y: p.y,
        ll: locationLL(loc, provinces, cities) ?? svgToLL(p.x, p.y),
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
      }
      await loadDomain();
      showToast(refuses > 0 ? tpl(c.modals.wards_partial, { n: refuses }) : t.toast_hosp);
      setNom(""); setVille(""); setSvcs(defaultSvcs()); setLoc(EMPTY_LOCATION);
      if (created?.id) onCreated?.(created.id);
      onClose();
    } catch {
      // Liaison coupée : la requête n'a pas abouti, la saisie reste en place.
      setRefus(true);
    } finally {
      setBusy(false);
    }
  };

  const num = (v: string, min = 0) => Math.max(min, Number(v) || 0);

  return (
    <Modal open={open} title={t.add_hosp} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <Field label={t.h_name}>
          <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={c.modals.hospital_name_ph} />
        </Field>
        <fieldset>
          <legend className={labelCls}>{t.hn_filter_kind}</legend>
          <div className="flex flex-wrap gap-2">
            {HOSPITAL_KINDS.filter((k) => !k.campagne).map((k) => (
              <button key={k.kind} type="button" onClick={() => setKind(k.kind)} aria-pressed={kind === k.kind} className={choixCls(kind === k.kind)}>
                <HealthGlyph kind={k.kind} size={16} />
                {kindLabel(k.kind, m.sante)}
              </button>
            ))}
          </div>
        </fieldset>
        <LocationCascade value={loc} onChange={onLoc} />
        {/* La cascade porte déjà un champ « Ville » : celui-ci est la saisie libre qu'elle remplit. */}
        <Field label={c.modals.locality} aide={c.modals.city_help}>
          <input className={inputCls} value={ville} onChange={(e) => setVille(e.target.value)} />
        </Field>

        <WardsEditor value={svcs} onChange={setSvcs} />

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label={t.staff}>
            <input type="number" min={0} inputMode="numeric" className={inputCls} value={staff} onChange={(e) => setStaff(num(e.target.value))} />
          </Field>
          <Field label={t.lbl_amb}>
            <input type="number" min={0} inputMode="numeric" className={inputCls} value={amb} onChange={(e) => setAmb(num(e.target.value))} />
          </Field>
          <Field label={t.lbl_heli}>
            <input type="number" min={0} inputMode="numeric" className={inputCls} value={heli} onChange={(e) => setHeli(num(e.target.value))} />
          </Field>
        </div>
        {refus && <Refus />}
        <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.lbl_create} busyLabel={c.modals.creating} />
      </div>
    </Modal>
  );
}

/**
 * Modale « Ouvrir un abri » (OPSnet).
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
  const n = useNombre();
  const uid = useId();
  const cities = useArgos((s) => s.cities);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);

  const [nom, setNom] = useState("");
  const [ville, setVille] = useState("");
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const provinces = useArgos((s) => s.provinces);
  const onLoc = (next: LocationValue) => {
    setLoc(next);
    if (next.city) setVille(next.city);
  };
  // Typologie : un camp de tentes DÉDUIT sa capacité (tentes × personnes par
  // tente) ; un bâtiment en dur la saisit et dit sa nature. Deux chiffres pour
  // la même chose se contrediraient au premier ravitaillement.
  const [kind, setKind] = useState<ShelterKind>("dur");
  const [building, setBuilding] = useState<ShelterBuilding>("dedie");
  const [tents, setTents] = useState(20);
  const [perTent, setPerTent] = useState(6);
  const [capacity, setCapacity] = useState(300);
  const derived = tents * perTent;
  const [staff, setStaff] = useState(0);
  const [supplies, setSupplies] = useState<"ok" | "low" | "critical">("ok");
  const [needs, setNeeds] = useState("");
  const [busy, setBusy] = useState(false);
  const [refus, setRefus] = useState(false);
  // La modale reste montée une fois fermée : un refus ne doit pas resurgir à la réouverture.
  useEffect(() => {
    if (open) setRefus(false);
  }, [open]);

  const connue = useMemo(
    () => cities.some((c) => c.v.trim().toLocaleLowerCase("fr") === ville.trim().toLocaleLowerCase("fr")),
    [cities, ville],
  );
  const canSubmit = !!(nom.trim() && ville.trim() && (kind === "tentes" ? tents > 0 && perTent > 0 : capacity > 0));

  const submit = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    setRefus(false);
    try {
      const ll = locationLL(loc, provinces, cities);
      const res = await api.createShelter({
        nom: nom.trim(),
        ville: ville.trim(),
        kind,
        ...(kind === "tentes" ? { tents, perTent } : { building, capacity }),
        ...(loc.region ? { region: loc.region as never } : {}),
        ...(loc.province ? { province: loc.province } : {}),
        ...(ll ? { ll } : {}),
        staff,
        supplies,
        ...(needs.trim() ? { needs: needs.trim() } : {}),
      });
      if (res.error) {
        setRefus(true);
        return;
      }
      const created = res.data;
      await loadDomain();
      showToast(t.ops_shelter_created);
      setLoc(EMPTY_LOCATION);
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

  return (
    <Modal open={open} title={t.ops_add_shelter} onClose={onClose} size="md">
      <div className="flex flex-col gap-4">
        <Field label={t.ops_shelter_name}>
          <input className={inputCls} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} />
        </Field>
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
        <fieldset>
          <legend className={labelCls}>{m.shelters.kind}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["dur", "tentes"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={choixCls(kind === k)}>
                {k === "dur" ? m.shelters.kind_hard : m.shelters.kind_tent}
              </button>
            ))}
          </div>
        </fieldset>
        {kind === "dur" ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label={m.shelters.building}>
              <select className={inputCls} value={building} onChange={(e) => setBuilding(e.target.value as ShelterBuilding)}>
                <option value="dedie">{m.shelters.b_dedie}</option>
                <option value="ecole">{m.shelters.b_ecole}</option>
                <option value="college">{m.shelters.b_college}</option>
                <option value="lycee">{m.shelters.b_lycee}</option>
                <option value="autre">{m.shelters.b_autre}</option>
              </select>
            </Field>
            <Field label={t.ops_capacity}>
              <input type="number" min={1} inputMode="numeric" className={inputCls} value={capacity} onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 0))} />
            </Field>
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={m.shelters.tents}>
                <input type="number" min={1} inputMode="numeric" className={inputCls} value={tents} onChange={(e) => setTents(Math.max(1, Number(e.target.value) || 0))} />
              </Field>
              <Field label={m.shelters.per_tent}>
                <input type="number" min={1} inputMode="numeric" className={inputCls} value={perTent} onChange={(e) => setPerTent(Math.max(1, Number(e.target.value) || 0))} />
              </Field>
            </div>
            <p className={`${aideCls} flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5`}>
              <span>{m.shelters.tent_hint}</span>
              <span className="shrink-0 font-semibold tabular-nums text-fg">{labelValue(t, m.shelters.derived, n(derived))}</span>
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t.ops_staff}>
            <input type="number" min={0} inputMode="numeric" className={inputCls} value={staff} onChange={(e) => setStaff(Math.max(0, Number(e.target.value) || 0))} />
          </Field>
          <Field label={t.ops_supplies}>
            <select className={inputCls} value={supplies} onChange={(e) => setSupplies(e.target.value as "ok" | "low" | "critical")}>
              <option value="ok">{m.shelters.sup_ok}</option>
              <option value="low">{m.shelters.sup_low}</option>
              <option value="critical">{m.shelters.sup_critical}</option>
            </select>
          </Field>
        </div>
        <Field label={t.ops_needs}>
          <input className={inputCls} value={needs} onChange={(e) => setNeeds(e.target.value)} maxLength={200} placeholder={t.ops_needs_ph} />
        </Field>
        {refus && <Refus />}
        <Actions onClose={onClose} onSubmit={() => void submit()} disabled={!canSubmit} busy={busy} label={t.ops_open_shelter} busyLabel={t.trk_saving} />
      </div>
    </Modal>
  );
}
