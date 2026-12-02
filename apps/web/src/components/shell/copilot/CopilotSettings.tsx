"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { resolveProvider } from "@/lib/ai/config";
import { llmHeaders } from "@/lib/ai/llm-auth";
import { tpl } from "@/lib/i18n/format";
import { COPILOT_SETTINGS_ID } from "./CopilotHeader";

type OllamaTag = { name: string; size: number; modified_at: string; digest: string };

/**
 * Panneau de réglages déployable : choix du modèle parmi ceux du runtime local
 * (liste rafraîchissable) ou saisie manuelle. Il tient son propre état ; le
 * réglage retenu part dans le magasin (`aiSettings.model`).
 */
export function CopilotSettings({ busy }: { busy: boolean }) {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const aiSettings = useArgos((s) => s.aiSettings);
  const setAiSettings = useArgos((s) => s.setAiSettings);
  const cfg = resolveProvider(aiSettings);
  const [ollamaTags, setOllamaTags] = useState<OllamaTag[]>([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [manualModelMode, setManualModelMode] = useState(false);
  const [manualModelInput, setManualModelInput] = useState(aiSettings.model);
  useEffect(() => {
    setManualModelInput(aiSettings.model);
  }, [aiSettings.model]);
  const loadOllamaTags = useCallback(async () => {
    if (!cfg.local || !cfg.endpoint) return;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      setLoadingTags(true);
      controller = new AbortController();
      timer = setTimeout(() => controller?.abort(), 6000);
      const r = await fetch(`${cfg.endpoint.replace(/\/$/, "")}/api/tags`, {
        headers: llmHeaders(cfg.endpoint),
        signal: controller.signal,
      });
      if (!r.ok) return;
      const j = (await r.json()) as { models: OllamaTag[] };
      setOllamaTags(Array.isArray(j?.models) ? j.models : []);
    } catch {
      /* ignorer (offline / endpoint invalide / abort) */
    } finally {
      if (timer) clearTimeout(timer);
      setLoadingTags(false);
    }
  }, [cfg.endpoint, cfg.local]);
  useEffect(() => {
    loadOllamaTags();
  }, [loadOllamaTags, cfg.endpoint, cfg.local]);
  // Commandes du cadre : 32 px au pointeur, 44 px au doigt.
  const commande =
    "cible-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40";
  const champ =
    "min-h-9 w-full max-lg:min-h-[44px] min-w-0 truncate bg-transparent px-1 font-mono text-xs text-fg outline-none placeholder:text-fg-3 focus-visible:outline-none disabled:opacity-60 max-md:text-base";
  return (
    <div id={COPILOT_SETTINGS_ID} className="shrink-0 animate-fade-in border-b border-line bg-surface-2 px-4 py-3 motion-reduce:animate-none">
      <label htmlFor="copilot-model-select" className="surtitre mb-1.5 flex items-center gap-1.5">
        <Icon path={NAV_ICONS.assistant} size={12} />
        {m.copilot.model}
      </label>
      {/* L'anneau de focus est porté par le cadre : le champ n'a pas de bord propre. */}
      <div className="flex items-center gap-0.5 rounded-lg border border-line-strong bg-surface pe-1 ps-2 transition-colors focus-within:border-transparent focus-within:ring-2 focus-within:ring-accent-fill dark:border-line">
        {!manualModelMode ? (
          <select
            id="copilot-model-select"
            value={aiSettings.model}
            onChange={(e) => setAiSettings({ model: e.target.value })}
            disabled={busy || !cfg.local}
            className={champ}
            title={t.cp_model_current}
          >
            {ollamaTags.length === 0 && (
              <option value={aiSettings.model}>
                {loadingTags ? "…" : aiSettings.model}
              </option>
            )}
            {ollamaTags.map((t) => {
              const gb = (t.size ?? 0) / (1024 * 1024 * 1024);
              const label = gb > 0.1 ? `${t.name} · ${tpl(a.cp_size_gb, { n: gb.toFixed(1) })}` : t.name;
              // Le poids en mémoire s'écrit : une option de liste native ne
              // porte ni pictogramme ni couleur fiable.
              const poids = gb >= 8 ? a.cp_weight_heavy : gb >= 5.5 ? a.cp_weight_medium : gb <= 5 ? a.cp_weight_light : "";
              return (
                <option key={t.digest || t.name} value={t.name}>
                  {poids ? `${label} · ${poids}` : label}
                </option>
              );
            })}
            {ollamaTags.length > 0 && !ollamaTags.some((t) => t.name === aiSettings.model) && aiSettings.model && (
              <option value={aiSettings.model}>{tpl(a.cp_model_typed, { nom: aiSettings.model })}</option>
            )}
          </select>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = manualModelInput.trim();
              if (v) {
                setAiSettings({ model: v });
                setManualModelMode(false);
              }
            }}
            className="flex min-w-0 flex-1 items-center gap-0.5"
          >
            <input
              id="copilot-model-select"
              type="text"
              value={manualModelInput}
              onChange={(e) => setManualModelInput(e.target.value)}
              disabled={busy || !cfg.local}
              placeholder={t.cp_model_manual_ph}
              className={champ}
              spellCheck={false}
              autoFocus
            />
            <button
              type="submit"
              disabled={busy || !manualModelInput.trim() || !cfg.local}
              title={m.copilot.confirm}
              aria-label={m.copilot.confirm}
              className={`${commande} hover:!text-emerald-700 dark:hover:!text-emerald-400`}
            >
              <Icon path={UI_ICONS.check} size={15} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => {
                setManualModelMode(false);
                setManualModelInput(aiSettings.model);
              }}
              disabled={busy}
              title={m.copilot.cancel}
              aria-label={m.copilot.cancel}
              className={commande}
            >
              <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
            </button>
          </form>
        )}
        <button
          type="button"
          onClick={() => {
            if (manualModelMode) {
              setManualModelMode(false);
              setManualModelInput(aiSettings.model);
            } else {
              setManualModelMode(true);
              setManualModelInput(aiSettings.model);
            }
          }}
          disabled={busy || !cfg.local}
          title={manualModelMode ? t.cp_model_back_list : t.cp_model_manual}
          aria-label={manualModelMode ? t.cp_model_back_list : t.cp_model_manual}
          aria-pressed={manualModelMode}
          className={`${commande} ${manualModelMode ? "!text-accent" : ""}`}
        >
          <Icon path={UI_ICONS.edit} size={14} />
        </button>
        <button
          type="button"
          onClick={loadOllamaTags}
          disabled={loadingTags || !cfg.local}
          title={t.cp_model_refresh}
          aria-label={t.cp_model_refresh}
          className={`${commande} disabled:cursor-wait`}
        >
          <Icon path={UI_ICONS.refresh} size={14} className={loadingTags ? "animate-spin motion-reduce:animate-none" : undefined} />
        </button>
      </div>
      <p className="mt-1.5 text-xs text-fg-3">
        {m.copilot.model_current} <span className="font-mono text-fg-2">{aiSettings.model}</span>
        {cfg.local ? ` · ${a.cp_local}` : ""}
      </p>
    </div>
  );
}
