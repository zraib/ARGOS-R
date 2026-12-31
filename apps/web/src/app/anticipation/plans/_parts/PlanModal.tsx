"use client";

// ============================================================================
// IRIS — la fiche d'un plan : contenu, état, déclenchement, historique
//
// Le plan est relu dans le magasin à chaque rendu : un geste fait sur un autre
// poste s'y voit aussitôt. Un plan retiré ailleurs ferme la fenêtre. Les
// boutons sont ceux que le serveur acceptera : passages permis, contenu
// modifiable en brouillon et en révision seulement, déclenchement d'un plan en
// vigueur.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { ComposerModal, ComposerStep, RecordAction, RecordModal, RecordNote, RecordSection } from "@/components/console";
import { bodyOf, contentEditable, draftChanged, draftOf, draftReady, nextStatuses, type PlanDraft, type PlanEvent, type PlanStatus } from "@/lib/plans";
import { PlanFields, PlanSheet, usePlanChecks } from "./PlanFields";
import { failureText } from "./failure";
import { STATUS, transitionKey } from "./tones";

type Mode = "view" | "edit" | "trigger" | "remove";

const BLANK: PlanDraft = { name: "", type: "", zone: "", version: "", note: "" };

export function PlanModal({
  id,
  onClose,
  types,
  zones,
}: {
  id: string;
  onClose: () => void;
  types: readonly string[];
  zones: readonly string[];
}) {
  const m = useModules();
  const a = m.anticipation.plans;
  const fmt = useFormat();
  const register = useArgos((s) => s.plansRegister);
  const editPlan = useArgos((s) => s.editPlan);
  const setPlanStatus = useArgos((s) => s.setPlanStatus);
  const setPlanActivation = useArgos((s) => s.setPlanActivation);
  const deletePlan = useArgos((s) => s.deletePlan);
  const showToast = useArgos((s) => s.showToast);
  const p = register?.plans.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<PlanDraft>(BLANK);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const checks = usePlanChecks(draft);

  // Retiré sur un autre poste : plus rien à montrer.
  useEffect(() => {
    if (register && !p && !busy) onClose();
  }, [register, p, busy, onClose]);

  if (!p || !register) return null;
  const st = STATUS[p.status];
  const editable = contentEditable(p);
  // Rédiger revient à ceux qui écrivent les plans (`canCreate`) ; les faire
  // avancer (`canEdit`) et les mettre en vigueur (`canEnforce`), au commandement.
  // Déclencher revient à ceux qui tiennent ORSEC.
  const passages = register.canEdit || register.canEnforce ? nextStatuses(p).filter((to) => (to === "active" || p.status === "active" ? register.canEnforce : register.canEdit)) : [];
  const verrou = p.triggered ? a.locked_triggered : editable ? null : p.status === "active" ? a.locked_active : a.locked_expired;

  /** Joue un geste ; en cas d'échec, la raison s'affiche dans la fenêtre. */
  const jouer = async (geste: () => Promise<{ ok: true } | { ok: false; reason: Parameters<typeof failureText>[0] }>, toast: string) => {
    if (busy) return false;
    setBusy(true);
    setErreur(null);
    const r = await geste();
    setBusy(false);
    if (!r.ok) {
      setErreur(failureText(r.reason, a));
      return false;
    }
    showToast(toast);
    return true;
  };

  const ouvrir = (next: Mode) => {
    setErreur(null);
    if (next === "edit") setDraft(draftOf(p));
    setMode(next);
  };
  const annuler = () => ouvrir("view");

  const enregistrer = async () => {
    if (!draftReady(draft)) return;
    if (await jouer(() => editPlan(p.id, bodyOf(draft)), a.saved)) setMode("view");
  };

  const passer = (to: PlanStatus) =>
    void jouer(() => setPlanStatus(p.id, to), tpl(a.status_changed, { id: p.id, status: m.plans[STATUS[to].key] }));

  const basculer = async () => {
    const active = p.triggered === null;
    if (await jouer(() => setPlanActivation(p.id, active), active ? a.triggered_done : a.stood_down_done)) setMode("view");
  };

  const retirer = async () => {
    if (await jouer(() => deletePlan(p.id), a.removed)) onClose();
  };

  const title = `${p.id} · ${p.name}`;
  const eyebrow = m.fenetres.eb.plan;
  const marks = (
    <>
      {p.triggered && <Pill tone="red" label={a.triggered} size="sm" />}
      <Pill tone={st.tone} label={m.plans[st.key]} size="sm" />
    </>
  );
  const sheet = <PlanSheet code={p.id} value={draftOf(p)} marks={marks} />;

  if (mode === "edit")
    return (
      <ComposerModal
        title={tpl(m.fenetres.edit_title, { what: a.edit, name: p.name })}
        eyebrow={eyebrow}
        onClose={annuler}
        onSubmit={() => void enregistrer()}
        submitLabel={a.save}
        cancelLabel={a.cancel}
        busy={busy}
        error={erreur}
        checks={[...checks, { key: "changed", label: m.fenetres.ck.changed, ok: draftChanged(draft, p) }]}
        preview={<PlanSheet code={p.id} value={draft} from={p} marks={marks} />}
      >
        <PlanFields value={draft} onChange={setDraft} types={types} zones={zones} />
      </ComposerModal>
    );

  if (mode === "trigger")
    return (
      <ComposerModal
        size="lg"
        title={`${p.triggered ? a.stand_down : a.trigger} — ${p.id}`}
        eyebrow={eyebrow}
        onClose={annuler}
        onSubmit={() => void basculer()}
        submitLabel={p.triggered ? a.stand_down : a.trigger}
        submitIcon={p.triggered ? UI_ICONS.power : UI_ICONS.alert}
        cancelLabel={a.cancel}
        busy={busy}
        error={erreur}
        preview={sheet}
      >
        <ComposerStep index={1} last title={m.fenetres.step.effect} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{p.triggered ? a.stand_down_body : a.trigger_body}</p>
        </ComposerStep>
      </ComposerModal>
    );

  if (mode === "remove")
    return (
      <ComposerModal
        danger
        size="lg"
        title={`${a.remove} — ${p.id}`}
        eyebrow={eyebrow}
        onClose={annuler}
        onSubmit={() => void retirer()}
        submitLabel={a.remove_yes}
        submitIcon={UI_ICONS.trash}
        cancelLabel={a.cancel}
        busy={busy}
        error={erreur}
        preview={sheet}
      >
        <ComposerStep index={1} last title={m.fenetres.step.effect} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{tpl(a.remove_confirm, { id: p.id })}</p>
        </ComposerStep>
      </ComposerModal>
    );

  return (
    <RecordModal
      title={title}
      eyebrow={eyebrow}
      onClose={onClose}
      error={erreur}
      summary={sheet}
      actions={
        <>
          {register.canCommand && (p.triggered || p.status === "active") && (
            <RecordAction
              tone={p.triggered ? "other" : "main"}
              icon={p.triggered ? UI_ICONS.power : UI_ICONS.alert}
              label={p.triggered ? a.stand_down : a.trigger}
              disabled={busy}
              onClick={() => ouvrir("trigger")}
            />
          )}
          {passages.map((to) => (
            <RecordAction key={to} label={a[transitionKey(p.status, to)]} disabled={busy} onClick={() => passer(to)} />
          ))}
          {editable && register.canCreate && <RecordAction icon={UI_ICONS.edit} label={a.edit} disabled={busy} onClick={() => ouvrir("edit")} />}
          {register.canDelete && !p.triggered && <RecordAction tone="danger" icon={UI_ICONS.trash} label={a.remove} disabled={busy} onClick={() => ouvrir("remove")} />}
        </>
      }
    >
      {p.triggered && (
        <RecordNote warn>
          <span className="block font-semibold">{a.ev_triggered}</span>
          {tpl(a.triggered_since, { date: fmt.dayTime(p.triggered.since), qui: p.triggered.byName || p.triggered.by || "—" })}
        </RecordNote>
      )}
      {verrou && (register.canEdit || register.canEnforce || register.canCommand) && <RecordNote>{verrou}</RecordNote>}
      {p.note && (
        <RecordSection title={a.note_label}>
          <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{p.note}</p>
        </RecordSection>
      )}
      <RecordSection title={a.history}>
        <ol className="flex flex-col">
          {[...p.history].reverse().map((e, i) => (
            <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <Event e={e} />
            </li>
          ))}
        </ol>
      </RecordSection>
    </RecordModal>
  );
}

/** Un geste de l'historique : ce qui s'est passé, qui, quand. */
function Event({ e }: { e: PlanEvent }) {
  const m = useModules();
  const a = m.anticipation.plans;
  const fmt = useFormat();
  const statut = e.status ? m.plans[STATUS[e.status].key] : "";
  const champs = (e.fields ?? []).map((f) => (f === "version" ? tpl(a.f_version, { version: e.version ?? "" }) : a[`f_${f}`])).join(a.list_sep);
  const quoi =
    e.kind === "created"
      ? tpl(a.ev_created, { status: statut, version: e.version ?? "" })
      : e.kind === "edited"
        ? tpl(a.ev_edited, { fields: champs })
        : e.kind === "status"
          ? tpl(a.ev_status, { status: statut })
          : e.kind === "triggered"
            ? a.ev_triggered
            : a.ev_stood_down;
  const fort = e.kind === "triggered" || e.kind === "stood_down";
  return (
    <div className="flex flex-col gap-0.5">
      <p dir="auto" className={`text-sm leading-snug text-fg [text-align:match-parent] ${fort ? "font-semibold" : ""}`}>{quoi}</p>
      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{tpl(a.by_at, { name: e.byName || e.by, when: fmt.dayTime(e.at) })}</p>
    </div>
  );
}
