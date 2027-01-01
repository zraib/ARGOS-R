"use client";

// ============================================================================
// IRIS — état du plan ORSEC et son déclenchement
//
// Le plan est déclenché ou levé sur le serveur (`orsec:update`), qui l'inscrit
// dans la main courante au nom du compte et à son heure. Le geste est confirmé :
// tous les postes le voient aussitôt.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { OrsecBoardView } from "@/lib/orsec";
import { ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { failureText } from "./failure";

export function PlanControl({ board }: { board: OrsecBoardView }) {
  const m = useModules();
  const a = m.anticipation.orsec;
  const fmt = useFormat();
  const setOrsecActive = useArgos((s) => s.setOrsecActive);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const showToast = useArgos((s) => s.showToast);
  const [confirmer, setConfirmer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const { active, since, by, byName } = board.activation;
  // Lever le plan ORSEC ne lève pas les plans du registre : la fenêtre le dit.
  const still = useArgos((s) => s.plansRegister)?.plans.filter((p) => p.triggered) ?? [];

  const fermer = () => {
    setConfirmer(false);
    setErreur(null);
  };

  const basculer = async () => {
    setBusy(true);
    setErreur(null);
    const r = await setOrsecActive(!active);
    setBusy(false);
    if (r.ok) {
      fermer();
      showToast(active ? a.stood_down : a.activated);
      return;
    }
    if (r.reason === "conflict") {
      // Un autre poste a joué le même geste : on relit, sans rien forcer.
      fermer();
      showToast(a.conflict);
      void loadOrsec();
      return;
    }
    setErreur(failureText(r.reason, a));
  };

  return (
    <>
      <dl className="min-w-0">
        <dt className="surtitre">{a.plan_label}</dt>
        <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-fg">
          <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${active ? "bg-danger-500" : "bg-surface-3 ring-1 ring-line"}`} />
          {active ? a.plan_on : a.plan_off}
        </dd>
        {since && (
          <dd dir="auto" className="mt-0.5 text-xs tabular-nums text-fg-2">
            {tpl(active ? a.plan_since : a.plan_lifted, { date: fmt.dayTime(since), qui: byName || by || "—" })}
          </dd>
        )}
      </dl>

      {board.canManage && (
        <button
          type="button"
          className={`${active ? "btn-secondaire" : "btn-primaire"} min-h-[36px] px-3 text-[13px] max-lg:min-h-[44px]`}
          onClick={() => setConfirmer(true)}
        >
          <Icon path={active ? UI_ICONS.power : UI_ICONS.alert} size={15} />
          {active ? a.stand_down : a.activate}
        </button>
      )}

      <ComposerModal
        open={confirmer}
        size="lg"
        title={active ? a.stand_down : a.activate}
        eyebrow={m.fenetres.eb.orsec}
        onClose={fermer}
        onSubmit={() => void basculer()}
        submitLabel={active ? a.stand_down : a.activate}
        submitIcon={active ? UI_ICONS.power : UI_ICONS.alert}
        cancelLabel={a.cancel}
        busy={busy}
        error={erreur}
        preview={
          <ComposerSummary
            title={a.plan_label}
            facts={[
              { label: m.fenetres.today, value: active ? a.plan_on : a.plan_off },
              { label: m.fenetres.after, value: active ? a.plan_off : a.plan_on, signal: active ? "idle" : "crit" },
            ]}
          />
        }
      >
        <ComposerStep index={1} last title={m.fenetres.step.effect} done>
          <p className="text-[13px] leading-relaxed text-fg-2">{active ? a.stand_down_body : a.activate_body}</p>
          {active && still.length > 0 && <p className="mt-2 text-[13px] leading-relaxed text-fg-2">{tpl(a.still_triggered, { list: still.map((p) => p.name).join(", ") })}</p>}
        </ComposerStep>
      </ComposerModal>
    </>
  );
}
