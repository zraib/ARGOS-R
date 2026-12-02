"use client";

import { useId, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";

// ============================================================================
// Compte rendu de situation — le BATTEMENT (ADR 0007, lot P3-b)
//
// L'état-major lisait des jauges, jamais des comptes rendus : impossible de
// savoir si le silence d'un abri voulait dire « rien à signaler » ou
// « débordé ».
//
// Le formulaire est volontairement MINUSCULE — trois champs, dont deux
// facultatifs — parce qu'un compte rendu long n'est pas rendu. Les chiffres de
// l'entité sont déjà connus de la plateforme : les redemander serait faire
// ressaisir ce qu'elle sait.
//
// La cadence attendue vient du niveau d'alerte national (N1 quotidien →
// N4 horaire) ; le retard s'affiche ici comme il s'affiche à l'état-major.
// ============================================================================

const STATES = ["nominal", "strained", "overwhelmed"] as const;

export function SitrepForm({
  entityKind,
  entityId,
}: {
  entityKind: "hospital" | "unit" | "shelter" | "morgue";
  entityId: string;
}) {
  const t = useDict();
  const ms = useModules().operations.missions;
  const uid = useId();
  const publish = useArgos((s) => s.publishSitrep);
  const missing = useArgos((s) => s.sitrepMissing);
  const cadence = useArgos((s) => s.sitrepCadenceMin);
  const showToast = useArgos((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [state, setState] = useState<(typeof STATES)[number]>("nominal");
  const [needs, setNeeds] = useState("");
  const [nextPoint, setNextPoint] = useState("");
  const [busy, setBusy] = useState(false);

  /** Suis-je en retard ? Le signal est le même des deux côtés. */
  const late = useMemo(() => missing.find((m) => m.entityId === entityId), [missing, entityId]);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await publish({
        entityKind,
        entityId,
        state,
        ...(needs.trim() ? { needs: needs.trim() } : {}),
        ...(nextPoint.trim() ? { nextPoint: nextPoint.trim() } : {}),
      });
      showToast(ok ? t.sit_sent : t.sit_failed);
      if (ok) {
        setOpen(false);
        setNeeds("");
        setNextPoint("");
      }
    } finally {
      setBusy(false);
    }
  };

  const labelCls = "mb-1 block text-xs font-semibold text-fg-2";
  const fieldCls = "input-champ text-base md:text-sm";
  // Au-delà d'une journée, la cadence se dit « 24 h » : c'est le plancher du niveau 1.
  const cadenceH = cadence >= 1440 ? 24 : Math.round(cadence / 60);
  // L'état rendu se lit à sa teinte : nominal, tendu, débordé.
  const stateTone: Record<(typeof STATES)[number], string> = {
    nominal: "border-emerald-500/60 bg-emerald-500/10",
    strained: "border-amber-500/60 bg-amber-500/15",
    overwhelmed: "border-danger-500/60 bg-danger-500/10",
  };

  return (
    <section className="carte flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
          <Icon path={UI_ICONS.legend} size={15} className="shrink-0 text-fg-3" />
          <h3 className="text-sm font-semibold text-fg">{t.sit_title}</h3>
          <span className="text-xs text-fg-3">{tpl(ms.cadence, { n: cadenceH })}</span>
        </div>
        {late && <Pill tone="red" label={late.lastAt === null ? t.sit_never : tpl(ms.late, { n: Math.round(late.overdueMin / 60) })} />}
        {!open && (
          <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={() => setOpen(true)}>
            {t.sit_publish}
          </button>
        )}
      </div>

      {open && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset>
            <legend className={labelCls}>{t.sit_state}</legend>
            <div className="grid grid-cols-3 gap-2">
              {STATES.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={state === v}
                  onClick={() => setState(v)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
                    state === v ? `${stateTone[v]} text-fg` : "border-line-strong text-fg-2 hover:border-accent/60 hover:text-fg"
                  }`}
                >
                  {state === v && <Icon path={UI_ICONS.check} size={12} strokeWidth={3} />}
                  {v === "nominal" ? t.sit_nominal : v === "strained" ? t.sit_strained : t.sit_overwhelmed}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className={labelCls} htmlFor={`${uid}-needs`}>{t.sit_needs}</label>
            <input id={`${uid}-needs`} className={fieldCls} value={needs} onChange={(e) => setNeeds(e.target.value)} />
          </div>
          <div>
            <label className={labelCls} htmlFor={`${uid}-next`}>{t.sit_next}</label>
            <input id={`${uid}-next`} className={fieldCls} value={nextPoint} onChange={(e) => setNextPoint(e.target.value)} />
          </div>
          <p className="text-xs text-fg-3">{t.sit_immutable}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret cible-tactile text-xs" onClick={() => setOpen(false)}>{t.cancel}</button>
            <button type="submit" className="btn-primaire cible-tactile text-xs" disabled={busy} aria-busy={busy}>{t.sit_send}</button>
          </div>
        </form>
      )}
    </section>
  );
}
