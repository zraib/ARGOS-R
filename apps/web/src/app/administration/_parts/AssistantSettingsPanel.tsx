"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { api } from "@/lib/api";
import { fetchAssistantModels, fetchAssistantStatus, type AssistantSettingsView, type AssistantStatus } from "@/lib/ai/client";
import { FIELD, Notice, SettingRow } from "@/app/administration/_parts/AdminUI";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";

/** Commande d'une ligne de réglage : largeur constante d'une ligne à l'autre. */
const COMMANDE = "w-full sm:w-72";

/** Ce que l'administrateur modifie avant d'enregistrer. */
interface Brouillon {
  model: string;
  temperature: string;
  systemPrompt: string;
}

const brouillonDe = (v: AssistantSettingsView): Brouillon => ({
  model: v.model,
  temperature: String(v.temperature),
  systemPrompt: v.systemPrompt,
});

/**
 * Réglages de l'assistant pour TOUTE la station, tenus par l'API.
 *
 * Le moteur de langage et son adresse sont fixés sur la station (`LLM_PROVIDER`,
 * `LLM_URL`) et seulement montrés ici : aucun poste ne peut faire parler l'API
 * à une autre adresse. Le modèle se choisit parmi ceux réellement installés ;
 * la température et la consigne du Copilot s'appliquent à tous les postes dès
 * l'enregistrement.
 */
export function AssistantSettingsPanel() {
  const m = useModules();
  const a = m.admin;
  const st = m.settings;
  const f = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const uid = useId();
  const fid = (nom: string) => `${uid}-${nom}`;

  const [view, setView] = useState<AssistantSettingsView | null>(null);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [models, setModels] = useState<string[] | null>(null);
  const [draft, setDraft] = useState<Brouillon | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const detect = useCallback(async (refresh: boolean) => {
    setChecking(true);
    const [s, list] = await Promise.all([fetchAssistantStatus(), fetchAssistantModels(refresh)]);
    setStatus(s);
    setModels(list?.online ? list.models.map((x) => x.name) : []);
    setChecking(false);
  }, []);

  useEffect(() => {
    let alive = true;
    void issueDe(() => api.getAssistantSettings()).then((issue) => {
      if (!alive) return;
      if (issue.ok && issue.data) {
        setView(issue.data);
        setDraft(brouillonDe(issue.data));
      } else setLoadFailed(true);
    });
    void detect(false);
    return () => {
      alive = false;
    };
  }, [detect]);

  const online = status?.online === true;
  const pill = checking
    ? { tone: "gray" as const, label: st.status_checking }
    : online
      ? { tone: "green" as const, label: st.status_connected }
      : { tone: "amber" as const, label: st.status_offline };

  if (loadFailed) {
    return (
      <Panel title={st.ai_title}>
        <Notice tone="warn" icon={UI_ICONS.alert} role="alert">
          {a.st_ai_unavailable}
        </Notice>
      </Panel>
    );
  }
  if (!view || !draft) {
    return (
      <Panel title={st.ai_title}>
        <div aria-busy="true" className="h-40 animate-pulse rounded-lg bg-surface-3 motion-reduce:animate-none" />
      </Panel>
    );
  }

  const temperature = Number(draft.temperature.replace(",", "."));
  const temperatureOk = draft.temperature.trim() !== "" && Number.isFinite(temperature) && temperature >= 0 && temperature <= 1.5;
  const dirty = draft.model !== view.model || temperature !== view.temperature || draft.systemPrompt !== view.systemPrompt;

  const save = async () => {
    if (!temperatureOk || saving) return;
    setSaving(true);
    const issue = await issueDe(() =>
      api.updateAssistantSettings({ model: draft.model, temperature, systemPrompt: draft.systemPrompt }),
    );
    setSaving(false);
    if (!issue.ok || !issue.data) {
      showToast(messageEchec(a, issue.ok ? 0 : issue.code));
      return;
    }
    setView(issue.data);
    setDraft(brouillonDe(issue.data));
    showToast(a.st_ai_saved);
    void detect(false);
  };

  // Le modèle choisi reste sélectionnable même s'il n'est plus installé : la
  // liste le dit, et l'API se rabat sur un modèle présent.
  const choix = models ?? [];
  const absent = draft.model !== "" && !choix.includes(draft.model);

  return (
    <Panel title={st.ai_title} actions={<Pill tone={pill.tone} label={pill.label} />} flush>
      <div className="divide-y divide-line/60">
        <SettingRow label={st.provider} description={a.st_provider_desc}>
          <p className={`${COMMANDE} text-sm text-fg`}>{view.providerLabel}</p>
        </SettingRow>

        <SettingRow label={st.endpoint} description={a.st_endpoint_desc}>
          <p dir="ltr" className={`${COMMANDE} truncate font-mono text-[13px] text-fg-2`} title={view.endpoint}>
            {view.endpoint}
          </p>
        </SettingRow>

        <SettingRow
          label={st.model}
          description={choix.length > 0 ? tpl(a.st_models_n, { n: f.n(choix.length) }) : a.st_models_none}
          htmlFor={fid("modele")}
        >
          <div className={`flex flex-col gap-2 ${COMMANDE}`}>
            <select
              id={fid("modele")}
              className={`${FIELD} min-w-0`}
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            >
              <option value="">{tpl(a.st_model_default, { nom: view.defaultModel })}</option>
              {absent && <option value={draft.model}>{tpl(a.st_model_missing, { nom: draft.model })}</option>}
              {choix.map((mo) => (
                <option key={mo} value={mo}>
                  {mo}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondaire cible-tactile text-xs"
              onClick={() => void detect(true)}
              disabled={checking}
              aria-busy={checking}
            >
              <Icon path={checking ? UI_ICONS.loading : UI_ICONS.refresh} size={13} className={checking ? "animate-spin motion-reduce:animate-none" : ""} />
              {st.detect}
            </button>
          </div>
        </SettingRow>

        {status?.modelFallback && (
          <div className="px-4 py-3">
            <Notice tone="warn" icon={UI_ICONS.alert} role="status">
              {tpl(a.st_model_fallback, { nom: status.configuredModel, model: status.model })}
            </Notice>
          </div>
        )}

        <SettingRow label={st.llm_temp} description={st.llm_temp_hint} htmlFor={fid("temperature")}>
          <input
            id={fid("temperature")}
            type="number"
            inputMode="decimal"
            min={0}
            max={1.5}
            step={0.1}
            className={`${FIELD} w-full font-mono sm:w-28`}
            value={draft.temperature}
            aria-invalid={!temperatureOk}
            onChange={(e) => setDraft({ ...draft, temperature: e.target.value })}
          />
        </SettingRow>

        {/* Consigne du Copilot : vide = celle d'IRIS (règles de sécurité). Du
            texte libre, dans la langue de qui l'écrit. */}
        <SettingRow label={st.llm_sysprompt} description={st.llm_sysprompt_hint} htmlFor={fid("consigne")} wide>
          <textarea
            id={fid("consigne")}
            rows={5}
            className="input-champ resize-y text-base leading-relaxed md:text-[13px]"
            dir="auto"
            value={draft.systemPrompt}
            placeholder={view.defaultSystemPrompt.slice(0, 240) + "…"}
            onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
            spellCheck={false}
          />
          {draft.systemPrompt !== "" && (
            <button type="button" className="btn-discret mt-2 min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => setDraft({ ...draft, systemPrompt: "" })}>
              {st.llm_sysprompt_reset}
            </button>
          )}
        </SettingRow>

        <div className="flex flex-col gap-3 p-4">
          <Notice icon={UI_ICONS.shield}>{st.note}</Notice>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {view.updatedAt && (
              <p className="me-auto text-xs text-fg-3">
                {tpl(a.st_ai_updated, { date: f.dateTime(view.updatedAt), qui: view.updatedBy ?? "—" })}
              </p>
            )}
            <button
              type="button"
              className="btn-secondaire cible-tactile text-xs"
              disabled={!dirty || saving}
              onClick={() => setDraft(brouillonDe(view))}
            >
              {m.copilot.cancel}
            </button>
            <button type="button" className="btn-primaire cible-tactile text-xs" disabled={!dirty || !temperatureOk || saving} aria-busy={saving} onClick={() => void save()}>
              {a.st_ai_save}
            </button>
          </div>
        </div>
      </div>
    </Panel>
  );
}
