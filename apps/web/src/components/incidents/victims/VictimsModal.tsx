"use client";

// ============================================================================
// IRIS — le bilan d'un incident, affiné par ceux qui sont sur place
//
// Les nombres d'abord : décédés, blessés, disparus, et les infectés ou les
// contaminés selon la nature de l'incident. Un compte militaire tient à part
// les pertes militaires, qu'un civil ne voit pas (ADR 0050). Puis les
// personnes, quand on les connaît : un décédé nommé part ensuite vers une
// morgue, qui valide son identité.
// ============================================================================

import { useCallback, useEffect, useState } from "react";
import { ComposerModal, ComposerStep, ComposerSummary, Stepper } from "@/components/console";
import { MilitaryLosses } from "@/components/incidents/MilitaryLosses";
import { TollFigures } from "@/components/incidents/TollFigures";
import { api } from "@/lib/api";
import { TOLL_KEYS, primaryKey, tollOf, type Losses, type TollKey } from "@/lib/casualties";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useModules } from "@/lib/store";
import type { Incident, IncidentVictim, MortuaryRecord, VictimKind } from "@/lib/types";
import { VICTIM_KINDS } from "@/lib/types";
import { useAccountSide } from "@/lib/useAccountSide";
import { useCan } from "@/lib/usePermissions";
import { NamedVictims, type VictimGesture } from "./NamedVictims";
import { RemoveVictimModal } from "./RemoveVictimModal";
import { VictimModal } from "./VictimModal";
import { VictimMorgueModal } from "./VictimMorgueModal";

const NO_LOSSES: Losses = { dead: 0, injured: 0, missing: 0 };
/** Au-delà, un nombre saisi est une faute de frappe. */
const MAX = 1_000_000;

export function VictimsModal({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const m = useModules();
  const p = m.pertes;
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);
  const live = useArgos((s) => s.incidents.find((i) => i.id === incident.id)) ?? incident;
  // Qui affine : l'API le dit (matrice `victims`) ; l'écran masque ce qu'elle refuserait.
  const canWrite = useCan("victims:create");
  // Les nombres appartiennent à la fiche de l'incident : seul qui peut la modifier les enregistre.
  const canCount = useCan("incidents:update");
  const military = useAccountSide() === "military";
  const [victims, setVictims] = useState<IncidentVictim[]>([]);
  const [records, setRecords] = useState<MortuaryRecord[]>([]);
  // Seul ce qu'on a touché : le reste suit le bilan, qu'une personne ajoutée peut relever.
  const [counts, setCounts] = useState<Partial<Record<TollKey, number>>>({});
  const [losses, setLosses] = useState<Partial<Losses>>({});
  const [open, setOpen] = useState<{ gesture: "add"; kind: VictimKind } | { gesture: VictimGesture; victim: IncidentVictim } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [v, r] = await Promise.all([api.getVictims(incident.id), api.getMortuaryRegistry(incident.id)]).catch(() => [null, null]);
    if (Array.isArray(v?.data)) setVictims(v.data);
    if (Array.isArray(r?.data)) setRecords(r.data);
  }, [incident.id]);
  useEffect(() => {
    void load();
  }, [load]);

  const central = primaryKey(live.type);
  const keys = TOLL_KEYS.filter((k) => k === "dead" || k === "injured" || k === "missing" || k === central);
  const toll = { ...tollOf(live.type, live.casualties), ...counts };
  const lost = { ...(live.militaryLosses ?? NO_LOSSES), ...losses };
  const before = tollOf(live.type, live.casualties);
  const countsChanged = keys.some((k) => toll[k] !== before[k]);
  const lossesChanged = VICTIM_KINDS.some((k) => lost[k] !== (live.militaryLosses ?? NO_LOSSES)[k]);
  const named = (k: VictimKind, soldier: boolean) => victims.filter((v) => v.kind === k && !!v.military === soldier).length;
  // Les personnes nommées bornent le nombre : le serveur le relèverait de lui-même.
  const floor = (k: TollKey) => (k === "dead" || k === "missing" || k === "injured" ? named(k, false) : 0);
  const casualties = { dead: toll.dead, injured: toll.injured, missing: toll.missing, ...(central === "injured" ? {} : { [central]: toll[central] }) };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const res = await api
      .updateIncident(incident.id, { ...(countsChanged ? { casualties } : {}), ...(lossesChanged ? { militaryLosses: lost } : {}) })
      .catch(() => null);
    if (!res || res.error || !res.response.ok) {
      const message = (res?.error as { message?: unknown } | undefined)?.message;
      setBusy(false);
      setError(res?.response && typeof message === "string" ? message : p.toll.failed);
      return;
    }
    await loadDomain();
    setBusy(false);
    showToast(m.victims.counts_saved);
    onClose();
  };

  const close = () => setOpen(null);
  const done = () => {
    close();
    void load();
    void loadDomain();
  };
  const window = { incident: live, onClose: close, onDone: done };
  const people = victims.length;
  let step = 0;
  return (
    <>
      <ComposerModal
        size="2xl"
        title={m.victims.title}
        eyebrow={tpl(p.toll.eyebrow, { name: live.id })}
        onClose={onClose}
        onSubmit={canCount ? () => void submit() : undefined}
        submitLabel={m.victims.save_counts}
        cancelLabel={p.toll.close}
        busy={busy}
        error={error}
        checks={canCount ? [{ key: "change", label: p.toll.check_change, ok: countsChanged || lossesChanged }] : []}
        preview={
          <div className="flex flex-col gap-2">
            <ComposerSummary code={live.id} title={live.titre} facts={[{ label: p.toll.named, value: people }]} />
            <TollFigures incident={{ type: live.type, casualties: canCount && countsChanged ? casualties : live.casualties }} className="!bg-surface" />
            {military && <MilitaryLosses losses={lossesChanged ? lost : live.militaryLosses} />}
          </div>
        }
      >
        {canCount && (
          <ComposerStep index={++step} title={p.toll.step_counts} hint={p.toll.step_counts_hint} done={live.casualties != null || countsChanged}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {keys.map((k) => (
                <Stepper key={k} label={m.wizard[k]} min={floor(k)} max={MAX} value={toll[k]} onChange={(v) => setCounts((c) => ({ ...c, [k]: v }))} />
              ))}
            </div>
          </ComposerStep>
        )}
        {canCount && military && (
          <ComposerStep index={++step} title={p.military.title} hint={p.military.hint} done={live.militaryLosses != null || lossesChanged}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {VICTIM_KINDS.map((k) => (
                <Stepper key={k} label={m.wizard[k]} min={named(k, true)} max={MAX} value={lost[k]} onChange={(v) => setLosses((c) => ({ ...c, [k]: v }))} />
              ))}
            </div>
          </ComposerStep>
        )}
        <ComposerStep index={++step} last title={p.toll.step_people} hint={p.toll.step_people_hint} done={people > 0}>
          <NamedVictims
            victims={victims}
            records={records}
            totals={{ dead: toll.dead + (military ? lost.dead : 0), injured: toll.injured + toll.infected + toll.contaminated + (military ? lost.injured : 0), missing: toll.missing + (military ? lost.missing : 0) }}
            canWrite={canWrite}
            onAdd={(kind) => setOpen({ gesture: "add", kind })}
            onGesture={(gesture, victim) => setOpen({ gesture, victim })}
          />
        </ComposerStep>
      </ComposerModal>

      {/* À côté, jamais dedans : le formulaire d'une fenêtre n'envoie pas celui de l'autre. */}
      {open?.gesture === "add" && <VictimModal kind={open.kind} {...window} />}
      {open?.gesture === "edit" && <VictimModal victim={open.victim} kind={open.victim.kind} {...window} />}
      {open?.gesture === "assign" && <VictimMorgueModal victim={open.victim} records={records} {...window} />}
      {open?.gesture === "remove" && <RemoveVictimModal victim={open.victim} {...window} />}
    </>
  );
}
