"use client";

import { useState, type ReactNode } from "react";
import { PanelSection } from "@/components/map/parts/Panel";
import { Encart } from "@/components/map/parts/simui";
import { failureText } from "@/components/scenarios/failure";
import { Icon } from "@/components/ui/Icon";
import { ScreenLink } from "@/components/ui/ScreenLink";
import { tpl } from "@/lib/i18n/format";
import { UI_ICONS } from "@/lib/icons";
import { MAP_WELL } from "@/lib/map/overlay";
import { HREF } from "@/lib/nav";
import type { Scenario } from "@/lib/scenarios";
import { useArgos, useModules } from "@/lib/store";
import type { ScenariosResult } from "@/lib/store/slices/scenarios";

// ============================================================================
// Ce que tous les modèles de l'espace de modélisation ont en commun avec le
// registre des scénarios (ADR 0100) : un fait de l'hypothèse ou du résultat,
// le rappel de la fiche dont on joue l'hypothèse, et de quoi garder le
// résultat, sur cette fiche ou sur une fiche qu'on en tire. Un seul geste et
// un seul vocabulaire, quel que soit l'aléa.
// ============================================================================

/** Un fait de l'hypothèse ou du résultat : son nom, sa valeur, ce qui la précise. */
export function Fact({ label, value, sub, strong = false }: { label: string; value: ReactNode; sub?: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 px-2.5 py-2 ${MAP_WELL}`}>
      <dt className="text-[11px] leading-snug text-fg-3">{label}</dt>
      <dd className={`font-semibold leading-tight tabular-nums text-fg ${strong ? "text-[18px]" : "text-[14px]"}`}>{value}</dd>
      {sub && <dd className="truncate text-[11.5px] text-fg-2">{sub}</dd>}
    </div>
  );
}

/**
 * Le modèle joue l'hypothèse d'une fiche : ses réglages sont ceux de la fiche,
 * on ne les change pas ici. D'ici, ouvrir la fiche, ou la quitter pour jouer
 * librement à partir de ses réglages.
 */
export function ScenarioLock({ id, scenario, onLeave }: { id: string; /** La fiche, quand le registre est chargé et qu'elle s'y trouve. */ scenario: Scenario | null; onLeave: () => void }) {
  const x = useModules().simu.model;
  return (
    <div className={`flex flex-col gap-2 p-2.5 ${MAP_WELL}`}>
      <p className="text-[12.5px] font-semibold text-fg">
        {tpl(x.for_scenario, { id })}
        {scenario && (
          <>
            {" · "}
            <bdi className="font-medium text-fg-2">{scenario.name}</bdi>
          </>
        )}
      </p>
      <p className="text-[12px] leading-snug text-fg-2">{x.for_body}</p>
      <div className="flex flex-wrap gap-2">
        <ScreenLink href={`${HREF.scenarios}?scenario=${id}`} className="btn-secondaire min-h-11 flex-1 px-3 text-[12.5px] lg:min-h-8">
          {x.sheet}
        </ScreenLink>
        <button type="button" className="btn-discret min-h-11 flex-1 px-3 text-[12.5px] lg:min-h-8" onClick={onLeave}>
          {x.leave}
        </button>
      </div>
    </div>
  );
}

/**
 * Garder le résultat d'un calcul. Joué pour une fiche, il s'enregistre dessus ;
 * joué librement, il devient une fiche du registre. La section ne se montre
 * qu'à qui peut écrire la fiche, ou en créer une.
 */
export function KeepResult({
  scenario,
  ready,
  saved,
  hint,
  onSave,
  onSaved,
  onRegister,
}: {
  /** La fiche dont on joue l'hypothèse ; `null` : calcul libre. */
  scenario: Scenario | null;
  /** Le calcul est terminé : son résultat peut s'enregistrer. */
  ready: boolean;
  /** Ce calcul est déjà sur la fiche. */
  saved: boolean;
  /** Ce que la fiche tirée d'un calcul libre demandera encore. */
  hint: string;
  onSave: (on: Scenario) => Promise<ScenariosResult>;
  onSaved: () => void;
  onRegister: () => void;
}) {
  const m = useModules().simu;
  const x = m.model;
  const canCreate = useArgos((s) => s.scenariosRegister?.canCreate === true);
  const showToast = useArgos((s) => s.showToast);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!(scenario ? scenario.mayWrite && scenario.status !== "archived" : canCreate)) return null;

  const save = async (on: Scenario) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const r = await onSave(on);
    setSaving(false);
    if (!r.ok) return setError(failureText(r, m.scen));
    onSaved();
    showToast(tpl(x.saved, { id: on.id }));
  };

  return (
    <PanelSection title={x.sec_save}>
      {error && (
        <Encart tone="danger" role="alert">
          {error}
        </Encart>
      )}
      {!ready ? (
        <p className="text-[12px] text-fg-3">{x.save_wait}</p>
      ) : scenario ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-primaire min-h-11 flex-1 text-[13px] lg:min-h-9" disabled={saving || saved} onClick={() => void save(scenario)}>
            <Icon path={saving ? UI_ICONS.loading : UI_ICONS.check} size={14} className={saving ? "animate-spin motion-reduce:animate-none" : ""} />
            {saved ? tpl(x.saved_short, { id: scenario.id }) : tpl(x.save_in, { id: scenario.id })}
          </button>
          {saved && (
            <ScreenLink href={`${HREF.scenarios}?scenario=${scenario.id}`} className="btn-secondaire min-h-11 px-3 text-[13px] lg:min-h-9">
              {x.sheet}
            </ScreenLink>
          )}
        </div>
      ) : (
        <>
          <button type="button" className="btn-primaire min-h-11 text-[13px] lg:min-h-9" onClick={onRegister}>
            <Icon path={UI_ICONS.plus} size={14} />
            {x.save_new}
          </button>
          <p className="text-[12px] leading-snug text-fg-3">{hint}</p>
        </>
      )}
    </PanelSection>
  );
}
