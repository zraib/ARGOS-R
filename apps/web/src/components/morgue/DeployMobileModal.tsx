"use client";

// ============================================================================
// IRIS — déployer une morgue mobile, dans le compositeur de la console
//
// Un conteneur réfrigéré posé sur le terrain : à l'emplacement d'un incident
// (le cas ordinaire, sa position est proposée) ou ailleurs, par la cascade
// région → province → commune et le point posé sur la carte (ADR 0034). La
// même fenêtre que les autres créations : étapes, aperçu, contrôle.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import type { ResolvedPlace } from "@/lib/geo";
import { EMPTY_LOCATION, LocationCascade, locationLL, type LocationValue } from "@/components/org/LocationCascade";
import {
  COMPOSE_INPUT,
  ChoiceTiles,
  Composer,
  ComposerPreview,
  ComposerStep,
  Insignia,
  NodeCard,
  PointPicker,
  Preflight,
  Stepper,
  type PreflightItem,
} from "@/components/console";
import { MORGUE_TYPE_ICONS } from "@/components/morgue/morgueConsole";
import { MorgueActions, MorgueField } from "@/components/morgue/AddMorgueModal";

type MobileType = "truck" | "field" | "temporary";
const MOBILE_TYPES: readonly MobileType[] = ["truck", "field", "temporary"];

export function DeployMobileModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const mo = m.morgue;
  const k = m.console;
  const kc = k.compose;
  const km = k.morgues;
  const { n, pct } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const incidents = useArgos((s) => s.incidents);
  const provinces = useArgos((s) => s.provinces);
  const cities = useArgos((s) => s.cities);
  const actifs = incidents.filter((i) => !i.archived);
  const [nom, setNom] = useState("");
  const [type, setType] = useState<MobileType>("truck");
  const [capacity, setCapacity] = useState(24);
  const [staff, setStaff] = useState(4);
  const [incidentId, setIncidentId] = useState(actifs[0]?.id ?? "");
  const [site, setSite] = useState("");
  const [loc, setLoc] = useState<LocationValue>(EMPTY_LOCATION);
  const [pin, setPin] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const incident = actifs.find((i) => i.id === incidentId) ?? null;
  // Sans point posé : la commune choisie, sinon l'emplacement de l'incident.
  const derived = locationLL(loc, provinces, cities) ?? incident?.ll ?? null;
  const ll = pin ?? derived;

  const checks: PreflightItem[] = [
    { key: "name", label: kc.check_name, ok: nom.trim().length >= 2 },
    { key: "site", label: kc.check_site, ok: !!site.trim() },
    { key: "position", label: kc.check_position, ok: !!ll },
    { key: "capacity", label: kc.check_capacity, ok: capacity > 0 },
  ];
  const pret = checks.every((c) => c.ok);

  const submit = async () => {
    if (!pret || busy || !ll) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.deployMobileMorgue({ nom: nom.trim(), type, capacity, staff, site: site.trim(), ll, incidentId: incidentId || undefined });
      const code = res.response?.status;
      if (res.error || (code !== undefined && code >= 400)) {
        setError(mo.err_denied);
        return;
      }
      showToast(mo.deployed);
      await reloadMorgues();
      onDone();
    } catch {
      setError(m.capacite.fieldHosp.err_network);
    } finally {
      setBusy(false);
    }
  };

  const lieu = [site.trim(), incident?.id].filter(Boolean).join(" · ");

  return (
    <Modal open onClose={() => !busy && onClose()} title={mo.deploy} size="2xl">
      <Composer
        eyebrow={kc.eyebrow_mobile}
        aside={
          <>
            <ComposerPreview>
              <NodeCard
                id={kc.new_id}
                title={nom.trim() || kc.unnamed_mobile}
                place={lieu || kc.place_pending}
                status={{ label: km.load.free, signal: "ok" }}
                insignia={<Insignia size="xs" code={km.code.mobile} title={mo.level_mobile} />}
                meter={{ label: km.card_occupancy, value: 0, signal: "ok", display: pct(0) }}
                stats={[
                  { label: km.stat_free, value: n(capacity), sub: tpl(k.of, { t: n(capacity) }) },
                  { label: km.stat_unidentified, value: "—" },
                  { label: km.stat_staff, value: staff > 0 ? n(staff) : "—" },
                ]}
                note={incident ? { label: `${mo.d_incident} : ${incident.id}`, signal: "info" } : undefined}
              />
            </ComposerPreview>
            <Preflight items={checks} />
            <MorgueActions error={error} onClose={onClose} onSubmit={() => void submit()} disabled={!pret} busy={busy} label={mo.deploy_btn} busyLabel={kc.deploying} />
          </>
        }
      >
        <ComposerStep index={1} title={kc.s_identity} hint={kc.s_identity_mobile_hint} done={nom.trim().length >= 2}>
          <MorgueField label={mo.d_name}>
            <input className={COMPOSE_INPUT} dir="auto" placeholder={mo.d_name_ph} value={nom} maxLength={80} onChange={(e) => { setNom(e.target.value); setError(null); }} />
          </MorgueField>
          <ChoiceTiles
            label={mo.a_type}
            columns="grid-cols-1 sm:grid-cols-3"
            tiles={MOBILE_TYPES.map((v) => ({ value: v, icon: MORGUE_TYPE_ICONS[v], title: mo.types[v] }))}
            value={type}
            onChange={setType}
          />
        </ComposerStep>

        <ComposerStep index={2} title={kc.s_mobile_place} hint={kc.s_mobile_place_hint} done={!!site.trim() && !!ll}>
          <MorgueField label={kc.mobile_incident} aide={incident && !pin ? kc.mobile_from_incident : undefined}>
            <select
              className={COMPOSE_INPUT}
              value={incidentId}
              onChange={(e) => {
                setIncidentId(e.target.value);
                setPin(null);
              }}
            >
              <option value="">{kc.mobile_incident_none}</option>
              {actifs.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id} — {i.titre}
                </option>
              ))}
            </select>
          </MorgueField>
          <MorgueField label={mo.d_site}>
            <input className={COMPOSE_INPUT} dir="auto" placeholder={mo.d_site_ph} value={site} maxLength={120} onChange={(e) => { setSite(e.target.value); setError(null); }} />
          </MorgueField>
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

        <ComposerStep index={3} last title={kc.s_morgue_capacity} hint={kc.s_morgue_capacity_hint} done={capacity > 0}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Stepper label={mo.d_capacity} value={capacity} onChange={setCapacity} min={1} max={500} presets={[12, 24, 40, 60]} />
            <Stepper label={mo.d_staff} value={staff} onChange={setStaff} min={0} max={100} presets={[2, 4, 6, 8]} />
          </div>
        </ComposerStep>
      </Composer>
    </Modal>
  );
}
