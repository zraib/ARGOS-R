"use client";

// ============================================================================
// IRIS — déclarer un traceur, ou modifier le sien
//
// La source se choisit à la déclaration ; elle ne se change pas ensuite, pas
// plus que l'IMEI : c'est l'identité que le boîtier présente. Le changer
// reviendrait à créer un autre traceur, et à laisser l'ancien admis sans que
// personne l'ait voulu.
// ============================================================================

import { useState } from "react";
import { ChoiceTiles, ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField } from "@/components/console";
import { SwitchRow } from "@/components/map/parts/Switch";
import { Pill } from "@/components/ui/Pill";
import { useSave } from "@/components/console/useSave";
import { api } from "@/lib/api";
import { UI_ICONS } from "@/lib/icons";
import { mayRead } from "@/lib/permissions";
import { sideOfUnit } from "@/lib/sides";
import { useArgos, useDict, useModules } from "@/lib/store";
import { TRACKER_TARGET_KINDS, type Tracker, type TrackerSource, type TrackerTargetKind } from "@/lib/tracking/tracker";
import { useHeldSides } from "@/lib/useHeldSides";
import { MeansPick } from "./MeansPick";

export function TrackerModal({
  tracker,
  trackers,
  sourceInitiale = "device",
  onClose,
  onDone,
}: {
  tracker?: Tracker;
  /** Les traceurs déjà déclarés : un IMEI n'appartient qu'à un seul. */
  trackers: Tracker[];
  sourceInitiale?: TrackerSource;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const t = useDict();
  const m = useModules();
  const f = m.fenetres;
  const units = useArgos((s) => s.units);
  const sessionUser = useArgos((s) => s.sessionUser);
  const incidents = useArgos((s) => s.incidents);
  const modif = !!tracker;
  const [source, setSource] = useState<TrackerSource>(tracker?.source ?? sourceInitiale);
  const [imei, setImei] = useState(tracker?.source === "app" ? "" : tracker?.imei ?? "");
  const [account, setAccount] = useState(tracker?.account ?? sessionUser?.matricule ?? "");
  const [label, setLabel] = useState(tracker?.label ?? "");
  const [kind, setKind] = useState<TrackerTargetKind | "">(tracker?.target?.kind ?? "");
  const [targetId, setTargetId] = useState(tracker?.target?.id ?? "");
  // Une opération que le moyen apporte ne se fige pas ici : modifier le nom du traceur ne doit pas l'y clouer.
  const said = tracker?.incidentFollowed ? "" : (tracker?.incidentId ?? "");
  const [incidentId, setIncidentId] = useState(said);
  const [archived, setArchived] = useState(tracker?.archived ?? false);
  /** Le nom du moyen choisi, pour l'aperçu : la liste le connaît, l'identifiant ne se lit pas. */
  const [picked, setPicked] = useState("");
  const { busy, error, clear, save } = useSave();
  const sides = useHeldSides();
  const permissions = useArgos((s) => s.permissions);

  const imeiOk = /^\d{15}$/.test(imei);
  const imeiLibre = modif || !trackers.some((x) => x.imei === imei);
  // Partage par l'application : sans compte saisi, le serveur prend celui qui déclare.
  const identiteOk = source === "app" ? true : imeiOk && imeiLibre;
  const targetOk = kind === "" || targetId.length > 0;
  const changed = !tracker || label.trim() !== tracker.label || kind !== (tracker.target?.kind ?? "") || targetId !== (tracker.target?.id ?? "") || incidentId !== said || archived !== tracker.archived;
  // Les incidents à proposer : les actifs, plus celui déjà rattaché (même archivé), pour ne pas le perdre.
  const choixIncidents = incidents.filter((i) => !i.archived || i.id === incidentId);

  const known = tracker?.target?.kind === kind && tracker.target.id === targetId ? (tracker.means?.label ?? targetId) : "";
  // Une unité se choisit par son nom ; celle déjà rattachée reste proposée même si la liste ne la montre pas.
  const choixUnites = units.filter((u) => sides.includes(sideOfUnit(u))).map((u) => ({ value: u.id, label: u.nom }));
  if (kind === "unit" && known && !choixUnites.some((u) => u.value === targetId)) choixUnites.push({ value: targetId, label: known });
  const nomMoyen = kind === "unit" ? choixUnites.find((u) => u.value === targetId)?.label : picked || known;
  // Une nature n'est proposée que si le compte lit le registre où choisir ; celle en place reste.
  const REGISTER: Record<TrackerTargetKind, string> = { unit: "units:view", vehicle: "equipment:view", personnel: "personnel:view", equipment: "equipment:view" };
  const kinds = TRACKER_TARGET_KINDS.filter((k) => k === tracker?.target?.kind || mayRead(permissions, REGISTER[k]));

  const enregistrer = () => {
    const target = kind === "" ? undefined : { kind, id: targetId };
    const send = () => modif
      ? api.updateTracker(tracker.id, {
          label: label.trim(),
          // Vidés à l'écran, le moyen et l'opération doivent se détacher : une clé absente les garderait.
          target: target ?? null,
          // Inchangée, elle n'est pas renvoyée : l'écran peut ne pas la voir (« une autre opération »).
          ...(incidentId !== said ? { incidentId: incidentId || null } : {}),
          archived,
        })
      : api.declareTracker({
          source,
          ...(source === "app" ? (account.trim() ? { account: account.trim() } : {}) : { imei }),
          label: label.trim(),
          ...(target ? { target } : {}),
          ...(incidentId ? { incidentId } : {}),
        });
    // Le serveur dit pourquoi il refuse : IMEI déjà déclaré, véhicule déjà suivi, compte inconnu.
    void save(send, () => void onDone());
  };

  const app = source === "app";
  const identity = app ? account : imei;
  return (
    <ComposerModal
      title={modif ? t.trk_edit_title : t.trk_declare_title}
      eyebrow={f.eb.tracker}
      onClose={onClose}
      onSubmit={enregistrer}
      submitLabel={busy ? t.trk_saving : modif ? t.save : t.trk_declare}
      busy={busy}
      error={error}
      checks={[
        ...(app ? [] : [
          { key: "imei", label: f.ck.imei, ok: imeiOk },
          { key: "imei-free", label: f.ck.imei_free, ok: imeiLibre },
        ]),
        { key: "label", label: f.ck.usage_name, ok: !!label.trim() },
        ...(kind === "" ? [] : [{ key: "target", label: f.ck.target, ok: targetOk }]),
        ...(modif ? [{ key: "changed", label: f.ck.changed, ok: changed }] : []),
      ]}
      preview={
        <ComposerSummary
          code={identity || undefined}
          title={label.trim() || t.trk_label}
          marks={archived ? <Pill tone="gray" size="sm" label={t.tab_archived} /> : undefined}
          facts={[
            { label: t.trk_source, value: app ? t.trk_app_badge : "FMC920" },
            { label: t.trk_target, value: kind === "" ? t.trk_target_none : <span dir="auto">{[t[`trk_kind_${kind}` as const], nomMoyen].filter(Boolean).join(" · ")}</span> },
            ...(incidentId ? [{ label: t.post_incident, value: <span dir="ltr">{incidentId}</span> }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={t.trk_source} hint={f.hint.tracker} done={identiteOk}>
        {!modif && (
          <ChoiceTiles<TrackerSource>
            label={t.trk_source}
            hideLabel
            columns="grid-cols-1 sm:grid-cols-2"
            tiles={[
              { value: "device", icon: UI_ICONS.tracker, title: t.trk_source_device, sub: t.trk_source_device_help },
              { value: "app", icon: UI_ICONS.target, title: t.trk_source_app, sub: t.trk_source_app_help },
            ]}
            value={source}
            onChange={(v) => {
              setSource(v);
              clear();
            }}
          />
        )}
        {app ? (
          <TextField code label={t.trk_account} value={account} placeholder={sessionUser?.matricule ?? ""} disabled={modif} hint={t.trk_account_help} onChange={(v) => setAccount(v.trim().toLowerCase())} />
        ) : (
          <TextField code inputMode="numeric" label={t.trk_imei} value={imei} placeholder="356307042441013" disabled={modif} hint={modif ? t.trk_imei_locked : `${t.trk_imei_help} ${imei.length}/15`} onChange={(v) => setImei(v.replace(/\D/g, "").slice(0, 15))} />
        )}
      </ComposerStep>
      <ComposerStep index={2} title={t.trk_label} done={!!label.trim()}>
        <TextField hideLabel label={t.trk_label} value={label} maxLength={60} placeholder={t.trk_label_ph} onChange={setLabel} />
      </ComposerStep>
      <ComposerStep index={3} last={!modif} title={f.step.equipped} optional={m.console.compose.optional} done={kind !== "" && targetOk}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label={t.trk_target_kind} value={kind} none={t.trk_target_none} onChange={(v) => {
            setKind(v as TrackerTargetKind | "");
            setTargetId("");
            setPicked("");
            clear();
          }} options={kinds.map((k) => ({ value: k, label: t[`trk_kind_${k}` as const] }))} />
          {kind === "unit" ? (
            <SelectField label={t.trk_kind_unit} value={targetId} choose={f.ck.unit_choose} onChange={setTargetId} options={choixUnites} />
          ) : (
            kind !== "" && <MeansPick key={kind} kind={kind} value={targetId} tracker={tracker} onChange={(id, label) => {
              setTargetId(id);
              setPicked(label);
              clear();
            }} />
          )}
        </div>
        {/* L'incident se choisit par son nom : le moyen est déployé SUR une opération, pas sur un identifiant. */}
        <SelectField label={t.trk_incident} value={incidentId} none={tracker?.incidentElsewhere && !tracker.incidentFollowed ? m.suivi.card.elsewhere : kind === "" ? t.trk_incident_none : m.suivi.incident_auto} onChange={setIncidentId} options={choixIncidents.map((i) => ({ value: i.id, label: `${i.titre} — ${i.id}` }))} />
      </ComposerStep>
      {modif && (
        <ComposerStep index={4} last title={t.trk_archive} hint={t.trk_archive_help} done={archived}>
          <SwitchRow on={archived} onToggle={() => setArchived((v) => !v)} label={t.trk_archive} />
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
