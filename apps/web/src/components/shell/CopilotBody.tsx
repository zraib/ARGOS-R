"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue, tpl } from "@/lib/i18n/format";
import { AI_ENABLED, AI_REFUS_RESPONSE, cleanFinalText, detectInjection, isSafeGreeting } from "@/lib/ai/config";
import {
  buildLlmHistory,
  layer1Shortcut,
  llmTimeoutMs,
  measureLabel,
  purgeLog,
  runLlmTurn,
  structuredBlocks,
  type LlmMessage,
} from "@/lib/ai/copilot";
import {
  buildLlmUserMessage,
  enrichFromHistory,
  interpret,
  type AiAnswer,
  type AiContext,
} from "@/lib/ai/assistant";
import type { RiskPrediction } from "@/lib/ai/risk/types";
import { buildOrsecBoard } from "@/lib/orsec";
import { COPILOT_FAB_ID, CopilotFab } from "@/components/shell/copilot/CopilotFab";
import { CopilotHeader, type ProviderStatus } from "@/components/shell/copilot/CopilotHeader";
import { CopilotSettings } from "@/components/shell/copilot/CopilotSettings";
import { CopilotEmptyState } from "@/components/shell/copilot/CopilotEmptyState";
import { CopilotMessage } from "@/components/shell/copilot/CopilotMessage";
import { CopilotComposer } from "@/components/shell/copilot/CopilotComposer";
import type { MapFocusAction } from "@/components/shell/copilot/mapFocus";

/**
 * Le Copilot ARGOS — le tiroir de conversation.
 *
 * Ce fichier tient le magasin, l'état de la session (saisie, occupation, état
 * du fournisseur) et le tour de parole `ask` ; ce qui se voit est dans
 * `shell/copilot/` — bouton flottant, en-tête, réglages, message et ses blocs
 * structurés, composeur — et ce qui se calcule dans `lib/ai/copilot/`.
 * Monté sur chaque écran, chargé au premier ⌘K (voir Copilot.tsx).
 */

export default function CopilotBody() {
  const t = useDict();
  const a = useModules().admin;
  const path = usePathname() ?? "";

  const copilotOpen = useArgos((s) => s.copilotOpen);
  const closeCopilot = useArgos((s) => s.closeCopilot);

  const incidents = useArgos((s) => s.incidents);
  const movements = useArgos((s) => s.movements);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const quakes = useArgos((s) => s.quakes);
  const dashStats = useArgos((s) => s.dashStats);
  const catalog = useArgos((s) => s.catalog);
  const analytics = useArgos((s) => s.analytics);
  const alertLevel = useArgos((s) => s.alertLevel);
  const shelters = useArgos((s) => s.shelters);
  const orsecBoard = useArgos((s) => s.orsecBoard);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const permissions = useArgos((s) => s.permissions);
  // Module prédictions risques IA → transmis dans AiContext (Couche1 + buildLlmUserMessage)
  const riskPredictions = useArgos((s) => s.riskPredictions);
  const selUnit = useArgos((s) => s.selUnit);
  const selHosp = useArgos((s) => s.selHosp);
  const selMarker = useArgos((s) => s.selMarker);

  const aiLog = useArgos((s) => s.aiLog);
  const pushAi = useArgos((s) => s.pushAi);
  const updateAi = useArgos((s) => s.updateAi);
  const clearAi = useArgos((s) => s.clearAi);
  const assistantStatus = useArgos((s) => s.assistantStatus);
  const loadAssistantStatus = useArgos((s) => s.loadAssistantStatus);
  const aiModelPref = useArgos((s) => s.aiModelPref);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const focusIncident = useArgos((s) => s.focusIncident);

  // Nom du moteur de la station, tel que le serveur le donne.
  const moteur = assistantStatus?.providerLabel ?? t.cp_title;
  /** Modèle demandé : la préférence du compte, s'il a le droit d'en choisir un. */
  const modeleDemande = assistantStatus?.canChooseModel && aiModelPref ? aiModelPref : undefined;

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ProviderStatus>("checking");
  const [showSettings, setShowSettings] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const tiroirRef = useRef<HTMLElement | null>(null);
  const etaitOuvert = useRef(false);

  // Réponse à une salutation et suggestions dans la langue de session. La
  // REQUÊTE envoyée au moteur reste la formulation canonique française : la
  // Couche 1 (analyse d'intention) est réglée sur elle — le libellé affiché,
  // lui, suit l'opérateur.
  const emptySuggestions = useMemo(
    () => [
      { label: t.cp_sugg_situation, query: "Quelle est la situation actuelle ?" },
      { label: t.cp_sugg_critical, query: "Quels sont les incidents critiques ?" },
      { label: t.cp_sugg_last24, query: "Résumez les incidents des dernières 24 heures" },
    ],
    [t],
  );

  // État du moteur : demandé au serveur à chaque ouverture du tiroir.
  useEffect(() => {
    if (!copilotOpen) return;
    let alive = true;
    setStatus("checking");
    void loadAssistantStatus().then((st) => alive && setStatus(st?.online ? "online" : "offline"));
    return () => {
      alive = false;
    };
  }, [copilotOpen, loadAssistantStatus]);

  // Le tableau ORSEC (plan, commandement, décisions) nourrit la synthèse ORSEC :
  // relu à l'ouverture, sans requête pour un rôle qui ne le lit pas.
  useEffect(() => {
    if (copilotOpen) void loadOrsec();
  }, [copilotOpen, loadOrsec, permissions]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [aiLog, busy]);

  useEffect(() => {
    if (copilotOpen) {
      const id = setTimeout(() => inputRef.current?.focus(), 150);
      return () => clearTimeout(id);
    }
  }, [copilotOpen]);

  // Échap ferme le tiroir. L'en-tête l'annonce déjà (« Fermer (Échap) ») mais
  // rien ne l'implémentait ; sur mobile le tiroir couvre tout l'écran, il faut
  // pouvoir en sortir autrement qu'en visant la croix.
  //
  // La tabulation, elle, TOURNE dans le tiroir : il se déclare modal, et sans
  // ce piège le focus partait piloter l'écran qu'il recouvre.
  useEffect(() => {
    if (!copilotOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        closeCopilot();
        return;
      }
      if (e.key !== "Tab") return;
      const tiroir = tiroirRef.current;
      if (!tiroir) return;
      const f = Array.from(
        tiroir.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (f.length === 0) return;
      const premier = f[0];
      const dernier = f[f.length - 1];
      const actif = document.activeElement;
      const dehors = !tiroir.contains(actif);
      if (e.shiftKey && (actif === premier || dehors)) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && (actif === dernier || dehors)) {
        e.preventDefault();
        premier.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [copilotOpen, closeCopilot]);

  // À la fermeture, le focus revient au bouton flottant — sauf si l'opérateur
  // l'a déjà posé ailleurs (clic sur la carte après « Afficher sur la carte »).
  useEffect(() => {
    if (copilotOpen) {
      etaitOuvert.current = true;
      return;
    }
    if (!etaitOuvert.current) return;
    etaitOuvert.current = false;
    const actif = document.activeElement;
    if (!actif || actif === document.body || tiroirRef.current?.contains(actif)) {
      document.getElementById(COPILOT_FAB_ID)?.focus({ preventScroll: true });
    }
  }, [copilotOpen]);

  // Suggestions contextuelles selon écran courant + sélections
  const suggestions = useMemo(() => {
    // Paires { libellé localisé, requête canonique française } — voir note
    // au-dessus de `emptySuggestions`.
    const base: { label: string; query: string }[] = [
      { label: t.cp_ctx_global, query: "Situation globale opérationnelle" },
      { label: t.cp_ctx_trends, query: "Tendances incidents 30 derniers jours" },
      { label: t.cp_ctx_sitrep, query: "SITREP incidents en cours" },
      { label: t.cp_ctx_hospitals, query: "État des hôpitaux" },
    ];
    const incMatch = path.match(/\/incidents\/(INC-\d+)/i);
    const focusedIncId = incMatch?.[1] ?? (selMarker?.kind === "inc" ? selMarker.id : null);
    const focusedInc = incidents.find((i) => i.id === focusedIncId) ?? null;
    if (focusedInc) {
      base.unshift({ label: t.cp_ctx_cross.replace("{id}", focusedInc.id), query: `Analyse croisée ${focusedInc.id}` });
      base.unshift({ label: t.cp_ctx_detail.replace("{id}", focusedInc.id), query: `Détail de ${focusedInc.id}` });
    }
    if (selUnit) {
      const u = units.find((x) => x.id === selUnit);
      base.push({ label: t.cp_ctx_unit.replace("{nom}", u?.nom ?? selUnit), query: `Statut unité ${u?.nom ?? selUnit}` });
    }
    if (selHosp) {
      const h = hospitals.find((x) => x.id === selHosp);
      base.push({ label: t.cp_ctx_hosp.replace("{nom}", h?.nom ?? selHosp), query: `Statut hôpital ${h?.nom ?? selHosp}` });
    }
    if (path.startsWith("/seism")) base.unshift({ label: t.cp_ctx_seismic, query: "Activité sismique récente" });
    if (path.includes("orsec") || path.includes("plan")) base.unshift({ label: t.cp_ctx_orsec, query: "Synthèse ORSEC" });
    if (path.startsWith("/command") || path.startsWith("/dash") || path.startsWith("/tableau")) {
      base.unshift({ label: t.cp_ctx_toll, query: "Bilan humain global" });
      base.unshift({ label: t.cp_ctx_posture, query: "Posture globale des unités FAR" });
    }
    const seen = new Set<string>();
    return base.filter((x) => (seen.has(x.query) ? false : (seen.add(x.query), true))).slice(0, 8);
  }, [path, incidents, units, hospitals, selUnit, selHosp, selMarker]);

  const ask = useCallback(
    // `display` : texte montré dans le fil quand il diffère de la requête
    // envoyée au moteur (puce cliquée dans une autre langue que le français).
    async (query: string, display?: string) => {
      const qRaw = query.trim();
      if (!qRaw || busy) return;

      // 🛡️ Garde-fou : détecté D'ABORD sur le texte brut, avant tout
      // enrichissement — l'enrichissement casserait la liste blanche.
      if (detectInjection(qRaw)) {
        setInput("");
        pushAi({ role: "user", text: display ?? qRaw });
        pushAi({ role: "assistant", text: AI_REFUS_RESPONSE, provider: t.cp_guard, refused: true });
        return;
      }

      // 🤝 Salutation détachée : réponse immédiate, ni Couche 1 ni modèle.
      // Zéro délai, zéro risque de fuite d'invite sur des données vides.
      if (isSafeGreeting(qRaw)) {
        setInput("");
        pushAi({ role: "user", text: display ?? qRaw });
        pushAi({ role: "assistant", text: t.cp_greet, provider: t.cp_title });
        return;
      }

      setInput("");
      pushAi({ role: "user", text: display ?? qRaw });

      // 🧠 Couche 1 : la question, enrichie de l'historique, est interprétée
      // sur les données ARGOS. C'est elle qui décide si le modèle est consulté.
      const enriched = enrichFromHistory(qRaw, aiLog);
      const q = enriched.query;
      const pathInc = path.match(/\/incidents\/(INC-\d+)/i)?.[1];
      const ctx: AiContext = {
        incidents,
        movements,
        units,
        hospitals,
        quakes,
        dashStats,
        equipment: catalog.equipment,
        // Tableau ORSEC des sources réelles : niveau, bilan et moyens du poste,
        // plan, commandement et décisions tenus par le serveur (`/orsec`).
        orsec: buildOrsecBoard({ alertLevel, dashStats, incidents, units, hospitals, shelters, board: orsecBoard }),
        currentPath: path,
        currentIncidentId: enriched.targetIncidentId || pathInc || (selMarker?.kind === "inc" ? selMarker.id : undefined),
        riskPredictions,
        analytics,
      };
      const answer = interpret(q, ctx);

      // Intentions servies par la Couche 1 seule (voir lib/ai/copilot/blocks.ts).
      const raccourci = layer1Shortcut(answer);
      if (raccourci) {
        const provider =
          raccourci === "social"
            ? t.cp_title
            : raccourci === "cross_analysis"
              ? a.cp_src_cross
              : raccourci === "mobilizable_potential"
                ? a.cp_src_potential
                : t.cp_inv_src;
        pushAi({
          role: "assistant",
          text: cleanFinalText(answer.text),
          provider,
          intent: answer.intent,
          suggestions: answer.suggestions,
          ...(raccourci === "social" ? {} : { deterministic: true, layer1: answer.layer1, ...structuredBlocks(answer, true) }),
        });
        setBusy(false);
        return;
      }

      // Les prédictions de risque voyagent HORS du JSON de données : le
      // constructeur d'invite les lit ici et les rend en contexte naturel,
      // jamais en « valeur issue de … ».
      const withRiskCtx = answer as AiAnswer & { _riskCtx?: RiskPrediction[] };
      withRiskCtx._riskCtx = riskPredictions;

      // Le fil ne montre que « traitement en cours » : les blocs structurés
      // arrivent avec le texte final, jamais avant — l'utilisateur ne voit plus
      // une réponse Couche 1 remplacée sous ses yeux.
      // Le serveur donne priorité à l'opérateur : un calcul de fond en cours
      // s'interrompt pour lui (mesuré : 26,9 s de premier jeton avec lui devant, 3,5 s sans).
      let modele = modeleDemande ?? assistantStatus?.model ?? "";
      const etiquette = () => (modele ? `${moteur} (${modele})` : moteur);
      const msgId = pushAi({ role: "assistant", text: t.cp_processing, provider: modele ? `${moteur} · ${modele}` : moteur, intent: answer.intent });
      setBusy(true);
      const t0 = Date.now();
      const blocs = structuredBlocks(answer);
      const repli = (llmError: string) =>
        updateAi(msgId, {
          text: cleanFinalText(answer.text),
          provider: tpl(a.cp_src_data, { mode: answer.intent === "unknown" ? t.cp_partial : t.cp_detailed }),
          deterministic: true,
          intent: answer.intent,
          llmError,
          layer1: answer.layer1,
          ...blocs,
          suggestions: answer.suggestions,
        });
      try {
        // Purge douce du journal avant de construire l'historique.
        const purged = purgeLog(useArgos.getState().aiLog, aiLog);
        if (purged !== useArgos.getState().aiLog) useArgos.setState({ aiLog: purged });
        const lang = useArgos.getState().lang;
        // La consigne système est celle du serveur : le poste n'envoie que la
        // conversation et la question.
        const messages: LlmMessage[] = [
          ...buildLlmHistory(aiLog),
          { role: "user", content: buildLlmUserMessage(q, withRiskCtx, lang, ctx) },
        ];
        const issue = await runLlmTurn({ question: q, messages, lang, model: modeleDemande }, {
          onStart: (m) => {
            modele = m;
          },
          skipLeakGuard: isSafeGreeting(qRaw),
          timeoutMs: llmTimeoutMs(status === "online", q),
          onLeak: () =>
            updateAi(msgId, {
              text: AI_REFUS_RESPONSE,
              provider: a.cp_src_leak,
              refused: true,
            }),
          // Pendant le flux : texte + fournisseur seulement, SANS persistance.
          onRender: (text, firstTokenSec) =>
            updateAi(
              msgId,
              {
                text,
                provider: firstTokenSec
                  ? tpl(a.cp_src_stream, { modele: etiquette(), s: firstTokenSec })
                  : tpl(a.cp_src_wait, { modele: etiquette() }),
              },
              { persist: false },
            ),
        });
        if (issue.kind === "leaked") return; // déjà remplacé par le refus
        if (issue.kind === "refused") {
          // Le garde-fou du serveur a refusé la question.
          updateAi(msgId, { text: AI_REFUS_RESPONSE, provider: t.cp_guard, refused: true });
          return;
        }
        if (issue.kind === "empty") {
          const detail =
            issue.reason === "timeout"
              ? tpl(a.cp_err_timeout, { s: issue.durationSec })
              : issue.reason === "http"
                ? issue.error ?? a.cp_err_empty
                : a.cp_err_empty;
          repli(labelValue(t, moteur, detail));
          return;
        }
        // ✅ Modèle OK — texte du modèle, blocs si l'intention est reconnue.
        const first = issue.firstTokenSec ? `${tpl(a.cp_src_first, { s: issue.firstTokenSec })} · ` : "";
        updateAi(msgId, {
          text: cleanFinalText(issue.text),
          provider: `${moteur} · ${issue.model ?? modele} · ${first}${tpl(a.cp_src_duration, { s: issue.durationSec })}${measureLabel(issue.stats)}`,
          intent: answer.intent,
          ...blocs,
          suggestions: answer.suggestions,
        });
      } catch (err) {
        const durationSec = ((Date.now() - t0) / 1000).toFixed(1);
        const msg = err instanceof Error ? err.message : a.cp_err_unknown;
        // eslint-disable-next-line no-console
        console.error("[Copilot] ask() runtime error:", err);
        repli(tpl(a.cp_err_runtime, { s: durationSec, msg }));
      } finally {
        setBusy(false);
      }
    },
    [busy, aiLog, pushAi, incidents, movements, units, hospitals, quakes, dashStats, catalog, analytics, alertLevel, shelters, orsecBoard, path, selMarker, status, moteur, modeleDemande, assistantStatus, riskPredictions, updateAi, a, t],
  );

  /** « Afficher sur la carte » : sélectionner l'incident s'il existe, sinon centrer. */
  const onFocus = (a: MapFocusAction) => {
    if (!a) return;
    if (a.kind === "incident") focusIncident(a.incident);
    else setMapCenter(a.ll, a.zoom, a.label);
  };

  if (!AI_ENABLED) return null;

  // Nombre de messages AI non lus (pour badge du trigger)
  const unreadBadge = Math.min(99, aiLog.filter((m) => m.role === "assistant").length);

  return (
    <>
      {!copilotOpen && <CopilotFab unread={unreadBadge} />}

      {/* Voile quand le Copilot est ouvert — clic → fermer. Le même que celui
          des fenêtres modales : un seul voile dans toute l'application. */}
      {copilotOpen && (
        <div
          onClick={closeCopilot}
          aria-hidden
          className="fixed inset-0 z-[60] animate-fade-in bg-black/55 motion-reduce:animate-none"
          style={{ animationDuration: "180ms" }}
        />
      )}

      {/* Tiroir du côté de FIN de lecture (droite en français, gauche en arabe)
          — plein écran sous sm (hauteur en `dvh` pour ne pas passer sous la
          barre d'adresse mobile), largeur fixe ensuite. Fermé, il est `inert` :
          hors écran mais toujours monté, ses commandes ne doivent ni prendre le
          focus ni être lues. */}
      <aside
        ref={tiroirRef}
        role="dialog"
        aria-modal="true"
        aria-label={t.cp_title}
        inert={!copilotOpen}
        className={`fixed end-0 top-0 z-[70] flex h-dvh w-full max-w-full flex-col border-line bg-surface shadow-overlay transition-transform duration-300 ease-out motion-reduce:transition-none sm:w-[460px] sm:border-s md:w-[500px] ${
          copilotOpen ? "translate-x-0" : "pointer-events-none translate-x-[110%] rtl:-translate-x-[110%]"
        }`}
      >
        <CopilotHeader
          status={status}
          busy={busy}
          showSettings={showSettings}
          canClear={aiLog.length > 0}
          onToggleSettings={() => setShowSettings((v) => !v)}
          onClear={clearAi}
          onClose={closeCopilot}
        />

        {showSettings && <CopilotSettings busy={busy} />}

        <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain bg-surface-2 p-3.5 sm:p-4">
          {aiLog.length === 0 ? (
            <CopilotEmptyState suggestions={emptySuggestions} busy={busy} onAsk={ask} />
          ) : (
            <div className="flex flex-col gap-4">
              {aiLog.map((msg) => (
                <CopilotMessage key={msg.id} msg={msg} incidents={incidents} busy={busy} onAsk={(q) => ask(q)} onFocus={onFocus} />
              ))}
            </div>
          )}
        </div>

        <CopilotComposer
          input={input}
          busy={busy}
          hasMessages={aiLog.length > 0}
          suggestions={suggestions.slice(0, 4)}
          inputRef={inputRef}
          onInput={setInput}
          onAsk={ask}
        />
      </aside>
    </>
  );
}
