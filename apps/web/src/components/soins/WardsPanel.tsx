"use client";

// ============================================================================
// IRIS — les services d'un hôpital : lits et occupation, tenus par son équipe
//
// Un centre lit l'occupation de chaque service. Le compte qui tient
// l'établissement ouvre, corrige ou ferme un service d'ici : les lits par
// service ne se saisissent nulle part ailleurs.
// ============================================================================

import { useCallback, useEffect, useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, Stepper, TickMeter, loadSignal, type Signal } from "@/components/console";
import { IconButton, WARD_STATUSES, WARD_TONES, type Ward } from "@/components/responsibility/Shared";
import { HOSP_SATURATED, HOSP_TIGHT } from "@/lib/soins";
import { useServiceName } from "@/lib/useServiceName";
import type { Hospital } from "@/lib/types";

const STATUS_SIGNAL: Record<Ward["statut"], Signal> = { open: "ok", saturated: "crit", closed: "idle" };

/** Les services enregistrés de l'établissement, relus après chaque geste. */
export function useWards(hid: string): { wards: Ward[] | null; reload: () => void } {
  const [wards, setWards] = useState<Ward[] | null>(null);
  const [turn, setTurn] = useState(0);
  const loadWards = useArgos((s) => s.loadWards);
  useEffect(() => {
    let vivant = true;
    void api
      .getWards(hid)
      .then((res) => {
        if (vivant) setWards(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (vivant) setWards((w) => w ?? []);
      });
    return () => {
      vivant = false;
    };
  }, [hid, turn]);
  const reload = useCallback(() => {
    setTurn((n) => n + 1);
    void loadWards([hid]);
  }, [hid, loadWards]);
  return { wards, reload };
}

export function WardsPanel({ hospital, wards, reload, canEdit }: { hospital: Hospital; wards: Ward[] | null; reload: () => void; canEdit: boolean }) {
  const t = useDict();
  const m = useModules();
  const net = m.soins.net;
  const w = m.poste.ward;
  const { n, pct } = useFormat();
  const [editing, setEditing] = useState<Ward | "new" | null>(null);
  const [removing, setRemoving] = useState<Ward | null>(null);
  const uid = useId();
  const serviceName = useServiceName();
  if (wards === null) return null;
  return (
    <>
      <section className="carte flex flex-col gap-1 p-4" aria-labelledby={`${uid}-lits`}>
        <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <div className="min-w-0 flex-1 basis-56">
            <h3 id={`${uid}-lits`} className="text-[13px] font-semibold text-fg">{net.tab_beds}</h3>
            <p className="mt-0.5 text-xs text-fg-2">{tpl(net.beds_hint, { s: pct(HOSP_SATURATED), t: pct(HOSP_TIGHT) })}</p>
          </div>
          {canEdit && (
            <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => setEditing("new")}>
              <Icon path={UI_ICONS.plus} size={14} />
              {w.add}
            </button>
          )}
        </header>
        {wards.length === 0 ? (
          <EmptyState label={t.wards_none} />
        ) : (
          <ul className="mt-1 flex flex-col divide-y divide-line">
            {wards.map((s) => {
              const load = s.lits > 0 ? (s.occ / s.lits) * 100 : 0;
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="flex flex-wrap items-center gap-2">
                      <span dir="auto" className="min-w-0 break-words text-[13px] font-medium text-fg">{serviceName(s.nom)}</span>
                      {s.statut !== "open" && <Pill tone={WARD_TONES[s.statut]} label={m.resp.ward_status[s.statut]} size="sm" />}
                    </p>
                    <p className="mt-0.5 text-xs text-fg-3"><bdi>{s.chef ? tpl(w.chief, { name: s.chef }) : w.chief_none}</bdi></p>
                  </div>
                  <div className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                    <TickMeter value={load} signal={loadSignal(load, HOSP_SATURATED, HOSP_TIGHT)} label={serviceName(s.nom)} display={pct(Math.round(load))} size="sm" ticks={30} className="min-w-0 flex-1" />
                    <span className="shrink-0 font-mono text-xs tabular-nums text-fg-2">{n(s.occ)}/{n(s.lits)}</span>
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 gap-1">
                      <IconButton icon={UI_ICONS.edit} label={labelValue(t, m.resp.edit, serviceName(s.nom))} onClick={() => setEditing(s)} />
                      <IconButton icon={UI_ICONS.trash} label={labelValue(t, w.remove, serviceName(s.nom))} danger onClick={() => setRemoving(s)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {editing && <WardModal hospital={hospital} ward={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); reload(); }} />}
      {removing && <RemoveWardModal hid={hospital.id} ward={removing} onClose={() => setRemoving(null)} onDone={() => { setRemoving(null); reload(); }} />}
    </>
  );
}

const messageOf = (error: unknown): string | null => {
  const m = (error as { message?: unknown } | undefined)?.message;
  return typeof m === "string" ? m : null;
};

function WardModal({ hospital, ward, onClose, onDone }: { hospital: Hospital; ward?: Ward; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const w = m.poste.ward;
  const { n } = useFormat();
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const [nom, setNom] = useState(ward?.nom ?? "");
  const [lits, setLits] = useState(ward?.lits ?? 0);
  const [occ, setOcc] = useState(ward?.occ ?? 0);
  const [statut, setStatut] = useState<Ward["statut"]>(ward?.statut ?? "open");
  const [chef, setChef] = useState(ward?.chef ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const same = !!ward && nom.trim() === ward.nom && lits === ward.lits && occ === ward.occ && statut === ward.statut && chef.trim() === (ward.chef ?? "");

  const submit = async () => {
    setBusy(true);
    setError(null);
    const body = { nom: nom.trim(), lits, occ, statut, chef: chef.trim() || undefined };
    const res = await (ward ? api.updateWard(hospital.id, ward.id, body) : api.createWard(hospital.id, body)).catch(() => null);
    setBusy(false);
    if (!res?.data) {
      setError(messageOf((res as { error?: unknown } | null)?.error) ?? m.resp.err_denied);
      return;
    }
    showToast(ward ? m.resp.ward_saved : m.resp.ward_created);
    onDone();
  };

  return (
    <ComposerModal
      title={ward ? w.edit : w.add}
      eyebrow={w.eyebrow.replace("{name}", hospital.nom)}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={m.resp.save}
      busy={busy}
      blocked={same}
      error={error}
      checks={[
        { key: "name", label: w.check_name, ok: nom.trim() !== "" },
        { key: "beds", label: w.check_beds, ok: occ <= lits },
      ]}
      preview={
        <ComposerSummary
          title={nom.trim() || m.resp.f_ward_name_ph}
          marks={<Pill tone={WARD_TONES[statut]} label={m.resp.ward_status[statut]} size="sm" />}
          facts={[
            { label: m.resp.f_beds, value: n(lits) },
            { label: m.resp.f_occ, value: n(occ) },
            { label: m.resp.f_chief, value: <span dir="auto">{chef.trim() || "—"}</span> },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={w.step_name} done={nom.trim() !== ""}>
        <div>
          <label htmlFor={`${uid}-nom`} className={COMPOSE_LABEL}>{m.resp.f_ward_name}</label>
          <input id={`${uid}-nom`} dir="auto" className={COMPOSE_INPUT} placeholder={m.resp.f_ward_name_ph} value={nom} onChange={(e) => setNom(e.target.value)} />
        </div>
      </ComposerStep>
      <ComposerStep index={2} title={w.step_beds} done={lits > 0 && occ <= lits}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Stepper label={m.resp.f_beds} value={lits} onChange={setLits} max={5000} />
          <Stepper label={m.resp.f_occ} value={occ} onChange={setOcc} max={5000} />
        </div>
      </ComposerStep>
      <ComposerStep index={3} last title={w.step_state} done>
        <ChoiceTiles<Ward["statut"]>
          label={m.resp.f_status}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          value={statut}
          onChange={setStatut}
          tiles={WARD_STATUSES.map((v) => ({ value: v, title: m.resp.ward_status[v], signal: STATUS_SIGNAL[v] }))}
        />
        <div>
          <label htmlFor={`${uid}-chef`} className={COMPOSE_LABEL}>{m.resp.f_chief}</label>
          <input id={`${uid}-chef`} dir="auto" className={COMPOSE_INPUT} placeholder={m.resp.f_chief_ph} value={chef} onChange={(e) => setChef(e.target.value)} />
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}

function RemoveWardModal({ hid, ward, onClose, onDone }: { hid: string; ward: Ward; onClose: () => void; onDone: () => void }) {
  const m = useModules();
  const w = m.poste.ward;
  const { n } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api.deleteWard(hid, ward.id).catch(() => null);
    setBusy(false);
    if (!res || !res.response.ok) {
      setError(messageOf((res as { error?: unknown } | null)?.error) ?? m.resp.err_denied);
      return;
    }
    showToast(m.resp.ward_deleted);
    onDone();
  };
  return (
    <ComposerModal title={w.remove} eyebrow={w.eyebrow.replace("{name}", ward.nom)} size="lg" onClose={onClose} onSubmit={() => void submit()} submitLabel={w.remove} submitIcon={UI_ICONS.trash} danger busy={busy} error={error} checks={[]}
      preview={<ComposerSummary title={ward.nom} facts={[{ label: m.resp.f_beds, value: n(ward.lits) }, { label: m.resp.f_occ, value: n(ward.occ) }]} />}
    >
      <ComposerStep index={1} last title={ward.nom} done>
        <p className="text-[13px] leading-relaxed text-fg-2">{w.remove_text}</p>
      </ComposerStep>
    </ComposerModal>
  );
}
