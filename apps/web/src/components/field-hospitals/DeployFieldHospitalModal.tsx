"use client";

// ============================================================================
// IRIS — déployer un hôpital de campagne, dans le compositeur de la console
//
// La même fenêtre que la création d'une unité, d'un établissement ou d'un
// abri (ADR 0033) : des étapes sur un rail, l'aperçu de la carte telle
// qu'elle apparaîtra dans Hospinet, et ce qui manque avant de déployer.
//
// RATTACHÉ OU AUTONOME (ADR 0034). Un hôpital de campagne soulage d'ordinaire
// un établissement et évacue vers lui ; il peut aussi être monté seul, sans
// établissement (un séisme loin de tout hôpital). Ouvert depuis la fiche d'un
// établissement, le rattachement est fixé ; depuis Hospinet, on le choisit.
//
// LA POSITION. Rattaché, il part de la position de son établissement ; la
// cascade (région, province, commune) ou le point posé sur la carte la
// corrige au site de déploiement. Autonome, il faut un lieu.
// ============================================================================

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { UI_ICONS } from "@/lib/icons";
import { hospKind } from "@/lib/hospitals";
import type { ResolvedPlace } from "@/lib/geo";
import { EMPTY_LOCATION, LocationCascade, locationLL, type LocationValue } from "@/components/org/LocationCascade";
import {
  COMPOSE_INPUT,
  COMPOSE_LABEL,
  ChoiceTiles,
  Composer,
  ComposerPreview,
  ComposerStep,
  ChipPicker,
  Insignia,
  LeadPicker,
  NodeCard,
  OperationSelect,
  PointPicker,
  Preflight,
  Stepper,
  useServesSomething,
  type PreflightItem,
  type Signal,
} from "@/components/console";
import type { LeadChoice } from "@/lib/leads";
import { HOSPITAL_KIND_ICONS } from "@/components/soins/hospinetConsole";
import { CARE_SPECIALTIES, FIELD_LIMITS, fieldOccupancy, type CareSpecialty, type FieldKind } from "@/lib/field-hospitals";
import { failureText } from "@/components/field-hospitals/FieldParts";
import { loadOfOccupancy } from "@/lib/soins";
import { LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { sideOfHospital } from "@/lib/sides";
import { useHeldSides } from "@/lib/useHeldSides";

type Attach = "hospital" | "none";
type Statut = "op" | "partial";

const STATUT_SIGNAL: Record<Statut, Signal> = { op: "ok", partial: "warn" };
const fold = (v: string) => v.trim().replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();

function Field({ label, aide, children }: { label: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className={COMPOSE_LABEL}>{label}</span>
      {children}
      {aide && <span className="mt-1 block text-xs leading-snug text-fg-3">{aide}</span>}
    </label>
  );
}

/**
 * `hospitalId` : `undefined`, le rattachement se choisit ; une chaîne, il
 * est fixé à cet établissement ; `null`, il est fixé « autonome ».
 */
export function DeployFieldHospitalModal({
  open,
  onClose,
  hospitalId,
  onDeployed,
}: {
  open: boolean;
  onClose: () => void;
  hospitalId?: string | null;
  onDeployed?: (created: { id?: string; hid: string }) => void;
}) {
  const t = useDict();
  const m = useModules();
  const kc = m.console.compose;
  const f = m.capacite.fieldHosp;
  const net = m.soins.net;
  const { n, pct } = useFormat();
  const hospitals = useArgos((s) => s.hospitals);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const network = useArgos((s) => s.fieldHosps);
  const deployFieldFor = useArgos((s) => s.deployFieldFor);
  const showToast = useArgos((s) => s.showToast);

  const fixe = hospitalId !== undefined;
  const [attach, setAttach] = useState<Attach>(hospitalId === null ? "none" : "hospital");
  const [hid, setHid] = useState<string>(hospitalId ?? "");
  const [nom, setNom] = useState("");
  const [kind, setKind] = useState<FieldKind | "">("");
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [cap, setCap] = useState(50);
  const [occ, setOcc] = useState(0);
  const [statut, setStatut] = useState<Statut>("partial");
  const [note, setNote] = useState("");
  const [specialties, setSpecialties] = useState<CareSpecialty[]>([]);
  const [lead, setLead] = useState<LeadChoice | null>(null);
  const [incidentId, setIncidentId] = useState("");
  const serves = useServesSomething();
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // Une fenêtre rouverte repart d'une saisie neuve, au rattachement demandé.
  useEffect(() => {
    if (!open) return;
    setAttach(hospitalId === null ? "none" : "hospital");
    setHid(hospitalId ?? "");
    setErreur(null);
  }, [open, hospitalId]);

  // Chaque côté déploie les siens : un compte civil sous un hôpital civil, un militaire sous un militaire.
  const held = useHeldSides();
  const kinds = (["mil_field", "civ_field"] as const).filter((v) => held.includes(sideOfHospital({ kind: v })));
  const parent = attach === "hospital" ? hospitals.find((h) => h.id === hid) ?? null : null;
  // Le réseau par défaut suit l'établissement : militaire sous un hôpital militaire.
  const kindDefaut: FieldKind = parent ? (hospKind(parent).startsWith("mil") ? "mil_field" : "civ_field") : kinds[0];
  const kindRetenu: FieldKind = kind || kindDefaut;

  const derived = locationLL(loc, provinces, cities) ?? (parent?.ll as [number, number] | undefined) ?? null;
  const ll = pin ?? derived;

  const hopitaux = useMemo(
    () => hospitals.filter((h) => held.includes(sideOfHospital(h))).sort((a, b) => (a.region ?? "").localeCompare(b.region ?? "", "fr") || a.nom.localeCompare(b.nom, "fr")),
    [hospitals, held],
  );
  const parRegion = useMemo(() => {
    const out = new Map<string, typeof hopitaux>();
    for (const h of hopitaux) out.set(h.region ?? "", [...(out.get(h.region ?? "") ?? []), h]);
    return [...out.entries()];
  }, [hopitaux]);

  const pris = useMemo(() => new Set(network.map((h) => fold(h.nom))), [network]);
  const doublon = !!nom.trim() && pris.has(fold(nom));
  const attachOk = attach === "none" || !!parent;
  const occOk = occ <= cap;

  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: !!nom.trim() && !doublon },
    { key: "attach", label: kc.check_attach, ok: attachOk },
    ...(serves ? [{ key: "serves", label: m.console.shelter_op.label, ok: !!incidentId, optional: true }] : []),
    { key: "position", label: kc.check_position, ok: !!ll },
    { key: "occupancy", label: kc.check_occupancy, ok: occOk && cap >= 1 },
    { key: "specialties", label: m.console.care.legend, ok: specialties.length > 0, optional: true },
    { key: "lead", label: m.console.lead.title.field_hospital, ok: !!lead, optional: true },
  ];
  const pret = checks.every((c) => c.ok || c.optional);

  const reset = () => {
    setNom("");
    setKind("");
    setLoc(EMPTY_LOCATION);
    setPin(null);
    setCap(50);
    setOcc(0);
    setStatut("partial");
    setNote("");
    setSpecialties([]);
    setLead(null);
    setIncidentId("");
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };

  const deployer = async () => {
    if (!pret || busy || !ll) return;
    setBusy(true);
    setErreur(null);
    const cible = attach === "hospital" ? hid : null;
    const res = await deployFieldFor(cible, {
      nom: nom.trim().replace(/\s+/g, " "),
      kind: kindRetenu,
      cap,
      occ,
      statut,
      ll,
      ...(note.trim() ? { note: note.trim().replace(/\s+/g, " ") } : {}),
      ...(specialties.length ? { specialties } : {}),
      ...(lead ? { lead: lead.matricule } : {}),
      ...(incidentId ? { incidentId } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setErreur(failureText(res, f));
      return;
    }
    showToast(tpl(f.deployed_toast, { nom: nom.trim() }));
    onDeployed?.({ id: res.id, hid: cible ?? "" });
    reset();
    onClose();
  };

  const onPick = (p: [number, number], place: ResolvedPlace) => {
    setPin(p);
    setLoc({ region: place.region ?? "", province: place.province ?? "", city: place.city ?? "" });
  };

  const code = net.kinds[kindRetenu].code;
  const lieu = [loc.city || loc.province, parent ? parent.nom : attach === "none" ? kc.standalone_place : "", incidentId].filter(Boolean).join(" · ");
  const taux = fieldOccupancy({ cap, occ });
  const charge = LOAD_SIGNAL[loadOfOccupancy(taux)];

  return (
    <Modal open={open} title={kc.deploy_field} onClose={fermer} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_field}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_field}
                place={lieu || kc.place_pending}
                status={{ label: f.status[statut], signal: STATUT_SIGNAL[statut] }}
                insignia={<Insignia size="xs" code={code} title={net.kinds[kindRetenu].name} />}
                side={sideOfHospital({ kind: kindRetenu })}
                meter={{ label: net.card_occupancy, value: taux, signal: charge, display: pct(taux) }}
                stats={[
                  { label: net.stat_free_beds, value: n(Math.max(0, cap - occ)), sub: tpl(m.console.of, { t: n(cap) }) },
                  { label: f.f_occ, value: n(occ) },
                  { label: f.f_kind, value: f.kind[kindRetenu] },
                ]}
                note={doublon ? { label: f.duplicate, signal: "crit" } : !occOk ? { label: f.over, signal: "crit" } : undefined}
              />
            </ComposerPreview>
            <Preflight items={checks} />
            {erreur && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3 py-2.5 text-[13px] font-medium leading-snug text-red-700 dark:text-danger-400">
                <Icon path={UI_ICONS.alert} size={15} className="mt-0.5 shrink-0" />
                {erreur}
              </p>
            )}
            <div className="flex flex-col gap-2">
              <button type="button" className="btn-primaire w-full justify-center text-sm" onClick={() => void deployer()} disabled={!pret || busy} aria-busy={busy}>
                <Icon path={UI_ICONS.plus} size={15} />
                {busy ? kc.deploying : f.deploy_btn}
              </button>
              <button type="button" className="btn-discret cible-tactile w-full justify-center text-sm" onClick={fermer} disabled={busy}>
                {t.cancel}
              </button>
            </div>
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_field_hint} done={!!nom.trim() && !doublon}>
          <Field label={f.f_name} aide={doublon ? <span className="text-red-700 dark:text-danger-400">{f.duplicate}</span> : f.hint_name}>
            <input className={COMPOSE_INPUT} dir="auto" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={FIELD_LIMITS.name} autoComplete="off" />
          </Field>
          {kinds.length > 1 && <ChoiceTiles
            label={f.f_kind}
            columns="grid-cols-2"
            tiles={kinds.map((v) => ({ value: v, code: net.kinds[v].code, icon: HOSPITAL_KIND_ICONS[v], title: net.kinds[v].short }))}
            value={kindRetenu}
            onChange={setKind}
          />}
        </ComposerStep>

        <ComposerStep index={2} title={kc.s_attach} hint={kc.s_attach_field_hint} done={attachOk}>
          {!fixe && (
            <ChoiceTiles
              hideLabel label={kc.s_attach}
              columns="grid-cols-1 sm:grid-cols-2"
              tiles={[
                { value: "hospital" as const, icon: HOSPITAL_KIND_ICONS.civ, title: kc.attach_hospital, sub: kc.attach_hospital_sub },
                { value: "none" as const, icon: HOSPITAL_KIND_ICONS.mil_field, title: kc.attach_none, sub: kc.attach_none_sub },
              ]}
              value={attach}
              onChange={(v) => {
                setAttach(v);
                setErreur(null);
              }}
            />
          )}
          {attach === "hospital" &&
            (fixe ? (
              <p className="flex items-center gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-sm text-fg">
                <Icon path={HOSPITAL_KIND_ICONS[parent ? hospKind(parent) : "civ"]} size={16} className="shrink-0 text-sec" />
                <bdi className="font-medium">{parent?.nom ?? hid}</bdi>
                {parent?.ville && <span className="text-fg-3">· {parent.ville}</span>}
              </p>
            ) : (
              <Field label={kc.attach_pick}>
                <select
                  className={COMPOSE_INPUT}
                  value={hid}
                  onChange={(e) => {
                    setHid(e.target.value);
                    setKind("");
                    setErreur(null);
                  }}
                >
                  <option value="">{kc.attach_choose}</option>
                  {parRegion.map(([region, list]) => (
                    <optgroup key={region || "—"} label={region || "—"}>
                      {list.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.nom}
                          {h.ville ? ` · ${h.ville}` : ""}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
            ))}
          {fixe && attach === "none" && (
            <p className="rounded-lg border border-line bg-surface-2/50 px-3 py-2.5 text-sm text-fg-2">{kc.attach_none_sub}</p>
          )}
        </ComposerStep>

        {serves && (
          <ComposerStep index={3} title={m.console.shelter_op.label} hint={m.console.field_op.hint} optional={kc.optional} done={!!incidentId}>
            <OperationSelect value={incidentId} onChange={setIncidentId} none={m.console.field_op.none_option} />
          </ComposerStep>
        )}

        <ComposerStep index={serves ? 4 : 3} title={kc.s_place} hint={kc.s_field_place_hint} done={!!ll}>
          <LocationCascade
            value={loc}
            onChange={(next) => {
              setLoc(next);
              setPin(null);
            }}
          />
          <PointPicker value={pin} fallback={derived} onPick={onPick} onClear={() => setPin(null)} title={nom.trim() || undefined} />
        </ComposerStep>

        <ComposerStep index={serves ? 5 : 4} title={kc.s_field_beds} hint={kc.s_field_beds_hint} done={occOk && cap >= 1}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Stepper label={f.f_cap} value={cap} onChange={(v) => setCap(v)} min={1} max={FIELD_LIMITS.beds} step={10} presets={[20, 50, 100, 200]} />
            <Stepper label={f.f_occ} value={occ} onChange={(v) => setOcc(v)} min={0} max={FIELD_LIMITS.beds} />
          </div>
          {!occOk && <p className="text-xs text-red-700 dark:text-danger-400">{f.over}</p>}
          <ChoiceTiles
            label={f.f_status}
            compact
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={(["partial", "op"] as const).map((v) => ({ value: v, title: f.status[v], sub: kc.field_status_sub[v], signal: STATUT_SIGNAL[v] }))}
            value={statut}
            onChange={setStatut}
          />
          <ChipPicker
            legend={m.console.care.legend}
            options={CARE_SPECIALTIES.map((v) => ({ value: v, label: m.console.care.items[v] }))}
            value={specialties}
            onChange={setSpecialties}
          />
          <p className="-mt-2 text-xs leading-snug text-fg-3">{m.console.care.hint}</p>
          <Field label={kc.s_note}>
            <textarea className={`${COMPOSE_INPUT} resize-y`} dir="auto" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={FIELD_LIMITS.note} />
          </Field>
        </ComposerStep>

        <ComposerStep index={serves ? 6 : 5} last title={m.console.lead.step.field_hospital} hint={m.console.lead.hint} optional={kc.optional} done={!!lead}>
          <LeadPicker kind="field_hospital" value={lead} onChange={setLead} showHint={false} />
        </ComposerStep>
      </Composer>
    </Modal>
  );
}
