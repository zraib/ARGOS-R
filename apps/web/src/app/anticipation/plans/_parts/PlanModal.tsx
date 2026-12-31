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

import { useEffect, useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import {
  bodyOf,
  contentEditable,
  draftChanged,
  draftOf,
  draftReady,
  nextStatuses,
  type Plan,
  type PlanDraft,
  type PlanEvent,
  type PlanStatus,
} from "@/lib/plans";
import { FieldError, HINT } from "@/app/administration/_parts/AdminUI";
import { PlanFields } from "./PlanFields";
import { failureText } from "./failure";
import { STATUS, transitionKey } from "./tones";

type Mode = "view" | "edit" | "trigger" | "remove";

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
  const uid = useId();
  const register = useArgos((s) => s.plansRegister);
  const editPlan = useArgos((s) => s.editPlan);
  const setPlanStatus = useArgos((s) => s.setPlanStatus);
  const setPlanActivation = useArgos((s) => s.setPlanActivation);
  const deletePlan = useArgos((s) => s.deletePlan);
  const showToast = useArgos((s) => s.showToast);
  const p = register?.plans.find((x) => x.id === id) ?? null;
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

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
  const evenements = [...p.history].reverse();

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

  const modifier = () => {
    setDraft(draftOf(p));
    setErreur(null);
    setMode("edit");
  };

  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!draft || !draftReady(draft)) return;
    if (!draftChanged(draft, p)) {
      showToast(a.unchanged);
      setMode("view");
      return;
    }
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

  const annuler = () => {
    setErreur(null);
    setMode("view");
  };

  return (
    <Modal open title={`${p.id} · ${p.name}`} onClose={busy ? () => {} : onClose} size="md">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-1.5">
          {p.triggered && <Pill tone="red" label={a.triggered} />}
          <Pill tone={st.tone} label={m.plans[st.key]} />
        </div>

        {p.triggered && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-danger-500/40 p-3">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-danger-500" />
            <p dir="auto" className="min-w-0 flex-1 basis-48 text-sm text-fg">
              {tpl(a.triggered_since, { date: fmt.dayTime(p.triggered.since), qui: p.triggered.byName || p.triggered.by || "—" })}
            </p>
            {register.canCommand && mode === "view" && (
              <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => { setErreur(null); setMode("trigger"); }}>
                <Icon path={UI_ICONS.power} size={14} />
                {a.stand_down}
              </button>
            )}
          </div>
        )}

        {mode === "edit" && draft ? (
          <form className="flex flex-col gap-3" onSubmit={(e) => void enregistrer(e)} noValidate>
            <PlanFields id={uid} value={draft} onChange={setDraft} types={types} zones={zones} />
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {a.cancel}
              </button>
              <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={busy || !draftReady(draft)} aria-busy={busy}>
                <Icon path={UI_ICONS.check} size={14} />
                {a.save}
              </button>
            </div>
          </form>
        ) : (
          <Details plan={p} />
        )}

        {mode === "trigger" && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-line p-3">
            <p className="text-sm leading-relaxed text-fg-2">{p.triggered ? a.stand_down_body : a.trigger_body}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {a.cancel}
              </button>
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => void basculer()} disabled={busy} aria-busy={busy}>
                <Icon path={p.triggered ? UI_ICONS.power : UI_ICONS.alert} size={14} />
                {p.triggered ? a.stand_down : a.trigger}
              </button>
            </div>
          </div>
        )}

        {mode === "remove" && (
          <div role="alert" className="flex flex-col gap-3 rounded-lg border border-danger-500/40 p-3">
            <p className="text-sm leading-relaxed text-fg">{tpl(a.remove_confirm, { id: p.id })}</p>
            {erreur && <FieldError>{erreur}</FieldError>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={annuler} disabled={busy}>
                {a.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void retirer()} disabled={busy} aria-busy={busy}>
                <Icon path={UI_ICONS.trash} size={14} />
                {a.remove_yes}
              </button>
            </div>
          </div>
        )}

        {mode === "view" && (register.canEdit || register.canEnforce || register.canCommand || register.canDelete) && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            {(register.canEdit || register.canEnforce || register.canCommand) && (
              <>
                {p.triggered ? (
                  <p className={`${HINT} mt-0`}>{a.locked_triggered}</p>
                ) : (
                  !editable && <p className={`${HINT} mt-0`}>{p.status === "active" ? a.locked_active : a.locked_expired}</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {passages.map((to) => (
                    <button key={to} type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => passer(to)} disabled={busy}>
                      {a[transitionKey(p.status, to)]}
                    </button>
                  ))}
                  {editable && register.canCreate && (
                    <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={modifier} disabled={busy}>
                      <Icon path={UI_ICONS.edit} size={14} />
                      {a.edit}
                    </button>
                  )}
                  {register.canCommand && p.status === "active" && !p.triggered && (
                    <button type="button" className="btn-primaire ms-auto text-sm max-lg:min-h-[44px]" onClick={() => { setErreur(null); setMode("trigger"); }} disabled={busy}>
                      <Icon path={UI_ICONS.alert} size={14} />
                      {a.trigger}
                    </button>
                  )}
                </div>
              </>
            )}
            {erreur && <FieldError>{erreur}</FieldError>}
            {register.canDelete && !p.triggered && (
              <div>
                <button type="button" className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]" onClick={() => { setErreur(null); setMode("remove"); }} disabled={busy}>
                  <Icon path={UI_ICONS.trash} size={14} />
                  {a.remove}
                </button>
              </div>
            )}
          </div>
        )}

        <section aria-labelledby={`${uid}-history`} className="flex flex-col gap-2">
          <h3 id={`${uid}-history`} className="surtitre">{a.history}</h3>
          <ol className="flex flex-col">
            {evenements.map((e, i) => (
              <li key={`${e.at}-${e.kind}-${i}`} className="border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <Event e={e} />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
}

/** Le contenu du plan : type, zone, version, note. */
function Details({ plan }: { plan: Plan }) {
  const m = useModules();
  const a = m.anticipation.plans;
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <Champ label={a.type_label} value={plan.type} />
        <Champ label={a.zone_label} value={plan.zone} />
        <Champ label={a.version_label} value={plan.version} mono />
      </dl>
      {plan.note && <p dir="auto" className="whitespace-pre-line break-words text-sm leading-relaxed text-fg [text-align:match-parent]">{plan.note}</p>}
    </div>
  );
}

function Champ({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="surtitre">{label}</dt>
      <dd className={`mt-0.5 break-words text-sm text-fg ${mono ? "font-mono tabular-nums" : ""}`}><bdi>{value}</bdi></dd>
    </div>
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
