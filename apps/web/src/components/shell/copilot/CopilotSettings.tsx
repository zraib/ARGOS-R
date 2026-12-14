"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { fetchAssistantModels, type AssistantModelList } from "@/lib/ai/client";
import { tpl } from "@/lib/i18n/format";
import { COPILOT_SETTINGS_ID } from "./CopilotHeader";

const GO = 1024 * 1024 * 1024;

/**
 * Panneau de réglages déployable du Copilot : le modèle qui répond.
 *
 * La liste vient du serveur IRIS (modèles réellement installés sur le moteur de
 * la station). Un compte qui a le droit de modifier l'assistant peut y choisir
 * son modèle pour ce poste ; les autres voient celui de la station.
 */
export function CopilotSettings({ busy }: { busy: boolean }) {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const status = useArgos((s) => s.assistantStatus);
  const pref = useArgos((s) => s.aiModelPref);
  const setPref = useArgos((s) => s.setAiModelPref);
  const [list, setList] = useState<AssistantModelList | null>(null);
  const [loading, setLoading] = useState(false);
  const peutChoisir = status?.canChooseModel === true;

  const charger = useCallback(async (refresh: boolean) => {
    setLoading(true);
    setList(await fetchAssistantModels(refresh));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (peutChoisir) void charger(false);
  }, [peutChoisir, charger]);

  const station = status?.model ?? "—";
  const modeles = list?.models ?? [];
  // Une préférence qui n'est plus installée ne s'applique pas : le serveur
  // répond avec le modèle de la station.
  const enUsage = pref && modeles.some((x) => x.name === pref) ? pref : station;

  // Commandes du cadre : 32 px au pointeur, 44 px au doigt.
  const commande =
    "cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40";
  const champ =
    "min-h-9 w-full max-lg:min-h-[44px] min-w-0 truncate bg-transparent px-1 font-mono text-xs text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none disabled:opacity-60 max-md:text-base";

  return (
    <div id={COPILOT_SETTINGS_ID} className="shrink-0 animate-fade-in border-b border-line bg-surface-2 px-4 py-3 motion-reduce:animate-none">
      <label htmlFor="copilot-model-select" className="surtitre mb-1.5 flex items-center gap-1.5">
        {m.copilot.model}
      </label>
      {peutChoisir ? (
        // L'anneau de focus est porté par le cadre : le champ n'a pas de bord propre.
        <div className="flex items-center gap-0.5 rounded-lg border border-line-strong bg-surface pe-1 ps-2 transition-colors focus-within:border-transparent focus-within:ring-2 focus-within:ring-accent-fill dark:border-line">
          <select
            id="copilot-model-select"
            value={modeles.some((x) => x.name === pref) ? pref : ""}
            onChange={(e) => setPref(e.target.value)}
            disabled={busy}
            className={champ}
            title={t.cp_model_current}
          >
            <option value="">{tpl(a.cp_model_station, { nom: station })}</option>
            {modeles.map((x) => {
              const gb = (x.sizeBytes ?? 0) / GO;
              const label = gb > 0.1 ? `${x.name} · ${tpl(a.cp_size_gb, { n: gb.toFixed(1) })}` : x.name;
              // Le poids en mémoire s'écrit : une option de liste native ne
              // porte ni pictogramme ni couleur fiable.
              const poids = gb >= 8 ? a.cp_weight_heavy : gb >= 5.5 ? a.cp_weight_medium : gb > 0.1 && gb <= 5 ? a.cp_weight_light : "";
              return (
                <option key={x.name} value={x.name}>
                  {poids ? `${label} · ${poids}` : label}
                </option>
              );
            })}
          </select>
          <button
            type="button"
            onClick={() => void charger(true)}
            disabled={loading}
            title={t.cp_model_refresh}
            aria-label={t.cp_model_refresh}
            className={`${commande} disabled:cursor-wait`}
          >
            <Icon path={UI_ICONS.refresh} size={14} className={loading ? "animate-spin motion-reduce:animate-none" : undefined} />
          </button>
        </div>
      ) : (
        <p id="copilot-model-select" className="font-mono text-xs text-fg">
          {station}
        </p>
      )}
      <p className="mt-1.5 text-xs text-fg-3">
        {peutChoisir ? (
          list && !list.online ? (
            a.cp_model_offline
          ) : (
            <>
              {m.copilot.model_current} <span className="font-mono text-fg-2">{enUsage}</span>
            </>
          )
        ) : (
          a.cp_model_locked
        )}
      </p>
    </div>
  );
}
