"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Pill, type Tone } from "@/components/ui/Pill";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { nearestSites } from "@/lib/morgue";
import { useCan } from "@/lib/usePermissions";
import { TOLL_KEYS, primaryKey, tollOf, type TollKey } from "@/lib/casualties";
import { fromLocalInput, isAnonymous, namedAs, personName, toLocalInput, victimsOf, whenShort } from "@/lib/victims";
import { EMPTY_IDENTITY, IdentityFields, identityBody, identityDraftOf, inputCls, labelCls, type IdentityDraft } from "@/components/morgue/IdentityFields";
import type { Incident, IncidentVictim, MortuaryRecord, VictimKind } from "@/lib/types";

// ============================================================================
// Le bilan des victimes d'un incident, affiné par les intervenants après la
// déclaration : les COMPTEURS (décédés, blessés, disparus, et les infectés ou
// les contaminés selon la nature de l'incident) et, quand on les
// connaît, les personnes — pour un décédé, l'identification PRÉLIMINAIRE
// (nom, prénom, CNI, sexe, âge, heure du décès), à confirmer par la morgue
// à laquelle on l'affecte : le dossier s'ouvre là-bas, réception à confirmer.
// ============================================================================

const KIND_TONE: Record<VictimKind, Tone> = { dead: "red", injured: "amber", missing: "gray" };

type Draft = IdentityDraft & { kind: VictimKind; note: string; deathAt: string; hospitalId: string; lastSeen: string };
const EMPTY_DRAFT: Draft = { ...EMPTY_IDENTITY, kind: "dead", note: "", deathAt: "", hospitalId: "", lastSeen: "" };

export function VictimsModal({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const m = useModules();
  const hospitals = useArgos((s) => s.hospitals);
  const morgues = useArgos((s) => s.morgues);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);
  const live = useArgos((s) => s.incidents.find((i) => i.id === incident.id)) ?? incident;
  const [victims, setVictims] = useState<IncidentVictim[]>([]);
  const [records, setRecords] = useState<MortuaryRecord[]>([]);
  // Les compteurs suivent la nature de l'incident : un chimique compte ses
  // contaminés ET ses blessés, une épidémie ses infectés.
  const centrale = primaryKey(live.type);
  const champs = TOLL_KEYS.filter((k) => k === "dead" || k === "injured" || k === "missing" || k === centrale);
  const [counts, setCounts] = useState<Record<TollKey, string>>(() => {
    const lu = tollOf(live.type, live.casualties);
    return { dead: String(lu.dead), contaminated: String(lu.contaminated), infected: String(lu.infected), injured: String(lu.injured), missing: String(lu.missing) };
  });
  const [editing, setEditing] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<IncidentVictim | null>(null);
  const [mid, setMid] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uid = useId();

  // Qui affine : l'API le dit (matrice `victims`) ; l'écran masque ce qu'elle refuserait.
  const canWrite = useCan("victims:create");
  // Les trois compteurs appartiennent à la fiche de l'incident : seul qui peut la modifier les enregistre.
  const canCount = useCan("incidents:update");

  const load = useCallback(async () => {
    const [v, r] = await Promise.all([api.getVictims(incident.id), api.getMortuaryRegistry(incident.id)]);
    if (v.data) setVictims(v.data);
    if (Array.isArray(r.data)) setRecords(r.data);
  }, [incident.id]);
  useEffect(() => {
    void load();
  }, [load]);

  const refuse = (res: { error?: unknown; response?: Response }) => {
    const code = res.response?.status;
    if (res.error || (code !== undefined && code >= 400)) {
      setError(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
      return true;
    }
    return false;
  };

  /** Les compteurs : ce que la déclaration a dit, corrigé par ceux qui sont sur place. */
  const saveCounts = async () => {
    setBusy(true);
    setError(null);
    try {
      const n = (s: string) => Math.max(0, parseInt(s, 10) || 0);
      const casualties = {
        dead: n(counts.dead),
        injured: n(counts.injured),
        missing: n(counts.missing),
        ...(centrale === "injured" ? {} : { [centrale]: n(counts[centrale]) }),
      };
      const res = await api.updateIncident(incident.id, { casualties });
      if (refuse(res)) return;
      await loadDomain();
      showToast(m.victims.counts_saved);
    } finally {
      setBusy(false);
    }
  };

  const startAdd = (kind: VictimKind) => {
    setEditing({ ...EMPTY_DRAFT, kind });
    setEditingId(null);
    setError(null);
  };
  const startEdit = (v: IncidentVictim) => {
    setEditing({ ...identityDraftOf(v), kind: v.kind, note: v.note ?? "", deathAt: toLocalInput(v.deathAt), hospitalId: v.hospitalId ?? "", lastSeen: v.lastSeen ?? "" });
    setEditingId(v.id);
    setError(null);
  };
  const saveVictim = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      const body = {
        ...identityBody(editing),
        kind: editing.kind,
        note: editing.note.trim() || undefined,
        deathAt: editing.kind === "dead" ? fromLocalInput(editing.deathAt) : undefined,
        hospitalId: editing.kind === "injured" ? editing.hospitalId || undefined : undefined,
        lastSeen: editing.kind === "missing" ? editing.lastSeen.trim() || undefined : undefined,
      };
      const res = editingId ? await api.updateVictim(incident.id, editingId, body) : await api.addVictim(incident.id, body);
      if (refuse(res)) return;
      setEditing(null);
      setEditingId(null);
      await Promise.all([load(), loadDomain()]);
      showToast(editingId ? m.victims.saved : m.victims.added);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (v: IncidentVictim) => {
    if (!window.confirm(m.victims.remove_confirm)) return;
    const res = await api.removeVictim(incident.id, v.id);
    if (refuse(res)) return;
    await load();
  };
  const startAssign = (v: IncidentVictim) => {
    const choix = nearestSites(live.ll, morgues, records, { region: live.region });
    // La morgue rattachée à la déclaration d'abord, sinon la plus indiquée.
    const declaree = choix.find((c) => live.responders?.morgues?.includes(c.site.id) && c.free > 0);
    setMid((declaree ?? choix.find((c) => c.free > 0) ?? choix[0])?.site.id ?? "");
    setAssigning(v);
    setError(null);
  };
  const assign = async () => {
    if (!assigning || !mid) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.assignVictimMorgue(incident.id, assigning.id, mid);
      if (refuse(res)) return;
      setAssigning(null);
      await Promise.all([load(), loadDomain()]);
      showToast(`${m.victims.assigned} ${morgues.find((s) => s.id === mid)?.nom ?? mid}.`);
    } finally {
      setBusy(false);
    }
  };

  const kindLabel: Record<VictimKind, string> = { dead: m.wizard.dead, injured: m.wizard.injured, missing: m.wizard.missing };
  const siteOf = (id?: string) => morgues.find((s) => s.id === id);
  const recordOf = (v: IncidentVictim) => records.find((r) => r.id === v.recordId);
  const choix = assigning ? nearestSites(live.ll, morgues, records, { region: live.region }) : [];

  const ligne = (v: IncidentVictim) => {
    const rec = recordOf(v);
    const nom = namedAs(v, m.victims);
    const details = [
      v.cni ? `${m.victims.f_cni} ${v.cni}` : null,
      m.resp.dvi_sex[v.sex ?? "unknown"],
      v.age === undefined ? m.victims.age_unknown : `${v.age} ${m.victims.years}`,
      v.kind === "dead" ? `${m.victims.death_at} ${whenShort(v.deathAt) ?? m.victims.time_unknown}` : null,
      v.kind === "injured" && v.hospitalId ? hospitals.find((h) => h.id === v.hospitalId)?.nom : null,
      v.kind === "missing" && v.lastSeen ? `${m.victims.last_seen} ${v.lastSeen}` : null,
    ].filter((x): x is string => !!x);
    return (
      <li key={v.id} className="flex flex-wrap items-start gap-2 rounded-lg border border-line p-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span dir="auto" className={`text-[13px] font-semibold ${isAnonymous(v) ? "italic text-fg-2" : v.namesHidden ? "text-fg-2" : "text-fg"}`} title={v.namesHidden ? m.victims.reserved_hint : undefined}>{nom}</span>
            <span className="font-mono text-[11px] text-fg-3">{v.id}</span>
            {v.kind === "dead" && (
              v.recordId ? (
                <Pill tone={rec?.status === "identified" || rec?.status === "released" ? "green" : rec?.pendingReceipt ? "amber" : "blue"} label={
                  rec?.status === "identified" || rec?.status === "released" ? m.victims.confirmed : rec?.pendingReceipt ? m.morgue.pending_badge : m.victims.at_morgue
                } size="sm" />
              ) : (
                <Pill tone="gray" label={m.victims.no_morgue} size="sm" />
              )
            )}
          </div>
          <div className="mt-0.5 text-xs text-fg-2">{details.join(" · ")}</div>
          {v.kind === "dead" && v.morgueId && (
            <div className="mt-0.5 flex items-center gap-1 text-xs text-fg-2">
              <Icon path={NAV_ICONS.morgue} size={12} className="text-fg-3" />
              {siteOf(v.morgueId)?.nom ?? v.morgueId}
              {rec ? ` · ${rec.reference}` : ""}
            </div>
          )}
          {v.note && <div dir="auto" className="mt-0.5 text-xs italic text-fg-3 [text-align:match-parent]">{v.note}</div>}
        </div>
        {canWrite && (
          <div className="flex shrink-0 flex-wrap items-center gap-1">
            {v.kind === "dead" && !v.recordId && !v.namesHidden && (
              <button type="button" onClick={() => startAssign(v)} className="btn-secondaire cible-tactile px-2.5 py-1 text-xs">
                {m.victims.assign}
              </button>
            )}
            {!v.namesHidden && <button type="button" title={m.resp.edit} aria-label={`${m.resp.edit} — ${v.id}`} onClick={() => startEdit(v)} className="cible-tactile flex items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg">
              <Icon path={UI_ICONS.edit} size={14} />
            </button>}
            {!v.recordId && !v.namesHidden && (
              <button type="button" title={m.resp.delete} aria-label={`${m.resp.delete} — ${v.id}`} onClick={() => void remove(v)} className="cible-tactile flex items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400">
                <Icon path={UI_ICONS.close} size={14} />
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <Modal open onClose={onClose} title={`${m.victims.title} — ${incident.id}`} size="xl">
      <div className="flex flex-col gap-4">
        <p className="text-xs leading-relaxed text-fg-2">{m.victims.hint}</p>

        {/* --- les compteurs ------------------------------------------------- */}
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface-2 p-3">
          {champs.map((k) => (
            <div key={k} className="min-w-[110px] flex-1">
              <label htmlFor={`${uid}-n-${k}`} className={labelCls}>{m.wizard[k]}</label>
              <input id={`${uid}-n-${k}`} type="number" inputMode="numeric" min={0} className={`${inputCls} font-mono`} value={counts[k]} disabled={!canCount} onChange={(e) => setCounts((c) => ({ ...c, [k]: e.target.value }))} />
            </div>
          ))}
          {canCount && (
            <button type="button" className="cible-tactile btn-primaire text-sm" disabled={busy} onClick={() => void saveCounts()}>
              {m.victims.save_counts}
            </button>
          )}
        </div>

        {/* --- les personnes, par nature ------------------------------------- */}
        {(["dead", "injured", "missing"] as VictimKind[]).map((k) => {
          const liste = victimsOf(victims, k);
          return (
            <section key={k} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <Pill tone={KIND_TONE[k]} label={kindLabel[k]} size="sm" />
                <span className="text-xs tabular-nums text-fg-3">{tpl(m.operations.toll.named, { n: liste.length, total: counts[k] || 0 })}</span>
                {k === "dead" && <span className="text-xs text-fg-2">{m.victims.dead_hint}</span>}
                {canWrite && (
                  <button type="button" onClick={() => startAdd(k)} aria-label={`${m.victims.add} — ${kindLabel[k]}`} className="btn-discret cible-tactile ms-auto border border-line px-2 py-1 text-xs">
                    <Icon path={UI_ICONS.plus} size={12} />
                    {m.victims.add}
                  </button>
                )}
              </div>
              {liste.length === 0 ? (
                <p className="text-xs text-fg-3">{m.victims.none}</p>
              ) : (
                <ul className="flex flex-col gap-1.5">{liste.map(ligne)}</ul>
              )}
            </section>
          );
        })}

        {error && !editing && !assigning && <p role="alert" className="text-xs font-semibold text-red-700 dark:text-danger-400">{error}</p>}
      </div>

      {/* --- saisie / correction d'une personne ----------------------------------- */}
      {editing && (
        <Modal open onClose={() => setEditing(null)} title={editingId ? `${m.resp.edit} — ${editingId}` : `${m.victims.add} · ${kindLabel[editing.kind]}`}>
          <div className="flex flex-col gap-4">
            {!editingId && (
              <div className="flex gap-1 rounded-lg bg-surface-2 p-1">
                {(["dead", "injured", "missing"] as VictimKind[]).map((k) => (
                  <button key={k} type="button" onClick={() => setEditing({ ...editing, kind: k })} aria-pressed={editing.kind === k} className={`min-h-9 flex-1 rounded-md px-2 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${editing.kind === k ? "bg-accent-fill text-accent-on" : "text-fg-2 hover:bg-surface-3 hover:text-fg"}`}>
                    {kindLabel[k]}
                  </button>
                ))}
              </div>
            )}
            <p className="text-xs text-fg-3">{editing.kind === "dead" ? m.victims.prelim_hint : m.victims.fields_hint}</p>
            <IdentityFields value={editing} onChange={(next) => setEditing({ ...editing, ...next })} />
            {editing.kind === "dead" && (
              <div>
                <label htmlFor={`${uid}-death`} className={labelCls}>{m.victims.death_at}</label>
                <input id={`${uid}-death`} type="datetime-local" className={inputCls} value={editing.deathAt} onChange={(e) => setEditing({ ...editing, deathAt: e.target.value })} />
                <p className="mt-1 text-xs text-fg-3">{m.victims.death_at_hint}</p>
              </div>
            )}
            {editing.kind === "injured" && (
              <div>
                <label htmlFor={`${uid}-hosp`} className={labelCls}>{m.victims.f_hospital}</label>
                <select id={`${uid}-hosp`} className={inputCls} value={editing.hospitalId} onChange={(e) => setEditing({ ...editing, hospitalId: e.target.value })}>
                  <option value="">{m.victims.f_hospital_none}</option>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>{h.nom} · {h.ville}</option>
                  ))}
                </select>
              </div>
            )}
            {editing.kind === "missing" && (
              <div>
                <label htmlFor={`${uid}-seen`} className={labelCls}>{m.victims.last_seen}</label>
                <input id={`${uid}-seen`} className={inputCls} value={editing.lastSeen} onChange={(e) => setEditing({ ...editing, lastSeen: e.target.value })} />
              </div>
            )}
            <div>
              <label htmlFor={`${uid}-note`} className={labelCls}>{m.morgue.t_note}</label>
              <input id={`${uid}-note`} className={inputCls} value={editing.note} onChange={(e) => setEditing({ ...editing, note: e.target.value })} />
            </div>
            {error && <p role="alert" className="text-xs font-semibold text-red-700 dark:text-danger-400">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="cible-tactile btn-discret text-sm" onClick={() => setEditing(null)}>{m.resp.cancel}</button>
              <button type="button" className="cible-tactile btn-primaire text-sm" disabled={busy} onClick={() => void saveVictim()}>{busy ? m.resp.saving : m.resp.save}</button>
            </div>
          </div>
        </Modal>
      )}

      {/* --- affectation d'un décédé à une morgue ---------------------------------- */}
      {assigning && (
        <Modal open onClose={() => setAssigning(null)} title={`${m.victims.assign} — ${personName(assigning) ?? assigning.id}`}>
          <div className="flex flex-col gap-4">
            <p className="text-xs leading-relaxed text-fg-2">{m.victims.assign_hint}</p>
            <div>
              <label htmlFor={`${uid}-site`} className={labelCls}>{m.morgue.h_to}</label>
              <select id={`${uid}-site`} className={inputCls} value={mid} onChange={(e) => setMid(e.target.value)}>
                {choix.map(({ site, km, free }) => {
                  const option = km !== null
                    ? tpl(m.operations.detail.site_option_km, { name: site.nom, km: Math.round(km), free })
                    : tpl(m.operations.detail.site_option, { name: site.nom, free });
                  return (
                    <option key={site.id} value={site.id} disabled={free <= 0}>
                      {live.responders?.morgues?.includes(site.id) ? tpl(m.operations.detail.site_attached, { option }) : option}
                    </option>
                  );
                })}
              </select>
              {choix.length === 0 && <p role="alert" className="mt-1 text-xs text-red-700 dark:text-danger-400">{tpl(m.victims.no_site, { n: 0 })}</p>}
            </div>
            {error && <p role="alert" className="text-xs font-semibold text-red-700 dark:text-danger-400">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="cible-tactile btn-discret text-sm" onClick={() => setAssigning(null)}>{m.resp.cancel}</button>
              <button type="button" className="cible-tactile btn-primaire text-sm" disabled={busy || !mid} onClick={() => void assign()}>{busy ? m.resp.saving : m.victims.assign}</button>
            </div>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
