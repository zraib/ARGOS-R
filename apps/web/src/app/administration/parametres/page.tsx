"use client";

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TD, TD_MONO, TD_MUTED, TR } from "@/components/ui/Table";
import { UI_ICONS, NAV_ICONS, INCIDENT_ICON_CHOICES } from "@/lib/icons";
import { FLAGGABLE_KEYS, navItem, navLabel } from "@/lib/nav";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { AI_PROVIDERS, AI_DEFAULT_SETTINGS, resolveProvider, type LlmProviderId } from "@/lib/ai/config";
import { probeProvider, listModels } from "@/lib/ai/provider";
import { api } from "@/lib/api";
import type { AuditEntry, AuditVerification, AuthorityContact, SeismicNotification } from "@/lib/types";
import {
  AccessNotice,
  DATA_LINE,
  DATA_STACK,
  FIELD,
  FIELD_CODE,
  FieldError,
  ICON_BTN_BASE,
  LABEL,
  Notice,
  SettingRow,
  Toggle,
} from "@/app/administration/_parts/AdminUI";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";
import { filtrerJournal, type FiltreJournal } from "@/app/administration/_parts/journal";

type DetectStatus = "idle" | "checking" | "online" | "offline";
type Rubrique = "ai" | "types" | "flags" | "seis" | "audit";

/** Magnitude : une décimale, toujours (« 5,0 », pas « 5 »). */
const UNE_DECIMALE = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

/**
 * Entrées du journal demandées à chaque pas. La route ne sait rendre que les N
 * plus récentes : lire plus loin, c'est redemander une fenêtre plus grande.
 */
const LOT_JOURNAL = 200;

/** Lignes du journal montrées à chaque pas. */
const PAGE_JOURNAL = 50;

/** Commande d'une ligne de réglage : largeur constante d'une ligne à l'autre. */
const COMMANDE = "w-full sm:w-72";

/** Portée d'un réglage : ce qui touche toute la station se voit d'emblée. */
function Portee({ station }: { station: boolean }) {
  const a = useModules().admin;
  return <Pill tone={station ? "amber" : "gray"} label={station ? a.st_scope_station : a.st_scope_local} />;
}

export default function ParametresPage() {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const sh = m.shell;
  const f = useFormat();
  const role = useArgos((s) => s.role);
  const aiSettings = useArgos((s) => s.aiSettings);
  const setAiSettings = useArgos((s) => s.setAiSettings);
  const flags = useArgos((s) => s.flags);
  const setFlag = useArgos((s) => s.setFlag);
  const setFlags = useArgos((s) => s.setFlags);
  const apiConnected = useArgos((s) => s.apiConnected);
  const showToast = useArgos((s) => s.showToast);

  const [status, setStatus] = useState<DetectStatus>("idle");
  const [models, setModels] = useState<string[]>([]);
  /** Module dont l'écriture attend la réponse du serveur. */
  const [flagBusy, setFlagBusy] = useState<string | null>(null);
  // Navigation par rubrique (liste à gauche + panneau à droite) plutôt qu'un
  // mur de cartes : on ne voit que la rubrique sélectionnée.
  const [tab, setTab] = useState<Rubrique>("ai");
  const uid = useId();

  // L'accueil de l'administration renvoie droit au journal (« …#audit »).
  useEffect(() => {
    if (window.location.hash === "#audit") setTab("audit");
  }, []);

  // Avec une session serveur, l'état des modules est celui que tient le serveur.
  useEffect(() => {
    if (!apiConnected) return;
    api.getFlags().then((r) => r.data && setFlags(r.data)).catch(() => {});
  }, [apiConnected, setFlags]);

  /**
   * Active ou désactive un module. Avec une session serveur le réglage vaut
   * pour toute la station : l'interrupteur ne change qu'une fois l'écriture
   * confirmée, avec l'état que rend le serveur ; sur un refus ou un serveur
   * muet il reste où il était et un message le dit. Sans session, le réglage
   * est celui de ce poste (la portée affichée le dit) et s'applique sur place.
   * Une seule écriture à la fois : chaque réponse porte l'état de tous les
   * modules, et deux réponses croisées pourraient s'écraser.
   */
  const toggleFlag = async (key: string, on: boolean) => {
    if (!apiConnected) {
      setFlag(key, !on);
      return;
    }
    if (flagBusy !== null) return;
    setFlagBusy(key);
    const issue = await issueDe(() => api.setFlag(key, !on));
    setFlagBusy(null);
    if (!issue.ok) {
      showToast(messageEchec(a, issue.code));
      return;
    }
    if (issue.data) setFlags(issue.data);
  };

  const detect = useCallback(async () => {
    setStatus("checking");
    setModels([]);
    const cfg = resolveProvider(useArgos.getState().aiSettings);
    const ok = await probeProvider(cfg);
    if (!ok) {
      setStatus("offline");
      return;
    }
    setStatus("online");
    const list = await listModels(cfg);
    setModels(list);
    // Si aucun modèle saisi n'existe, on aligne sur le premier détecté.
    const cur = useArgos.getState().aiSettings.model;
    if (list.length > 0 && !list.includes(cur)) setAiSettings({ model: list[0] });
  }, [setAiSettings]);

  useEffect(() => {
    detect();
  }, [detect]);

  // Accès refusé (défense en profondeur — l'entrée de menu est déjà masquée).
  if (role !== "superadmin") return <AccessNotice title={t.nav_settings} text={m.settings.reserved} />;

  const statusPill =
    status === "online"
      ? { tone: "green" as const, label: m.settings.status_connected }
      : status === "offline"
        ? { tone: "amber" as const, label: m.settings.status_offline }
        : { tone: "gray" as const, label: m.settings.status_checking };

  const changeProvider = (id: LlmProviderId) => {
    const base = AI_PROVIDERS[id];
    setAiSettings({ providerId: id, endpoint: base.endpoint, model: base.model });
    setModels([]);
    setStatus("idle");
  };

  // Rubriques (alertes sismiques et audit n'apparaissent qu'avec une session API).
  const sections: { id: Rubrique; label: string; icon: string; hidden?: boolean }[] = [
    { id: "ai", label: a.st_nav_ai, icon: NAV_ICONS.assistant },
    { id: "types", label: m.settings.types_title, icon: NAV_ICONS.incidents },
    { id: "flags", label: a.st_nav_flags, icon: NAV_ICONS.dashboard },
    { id: "seis", label: m.settings.seis_title, icon: NAV_ICONS.seismic, hidden: !apiConnected },
    { id: "audit", label: m.settings.audit_title, icon: NAV_ICONS.reports, hidden: !apiConnected },
  ];
  const activeTab = (tab === "audit" || tab === "seis") && !apiConnected ? "ai" : tab;
  const coupes = FLAGGABLE_KEYS.filter((k) => flags[k] === false).length;
  const descriptions = sh.desc as Record<string, string | undefined>;
  const fid = (nom: string) => `${uid}-${nom}`;

  return (
    // Marge basse : les boutons d'enregistrement, en fin de panneau, doivent
    // pouvoir défiler au-dessus des boutons flottants.
    <section className="mx-auto flex w-full max-w-[1400px] animate-fade-in flex-col gap-4 motion-reduce:animate-none">
      {/* Disposition « réglages » : liste des rubriques à gauche, contenu à
          droite. Sous `lg`, la liste devient une barre horizontale défilante. */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[232px_minmax(0,1fr)]">
        <nav aria-label={a.st_nav} className="carte flex gap-1 overflow-x-auto p-1.5 lg:sticky lg:top-0 lg:flex-col">
          {sections
            .filter((s) => !s.hidden)
            .map((s) => {
              const on = activeTab === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setTab(s.id)}
                  aria-current={on ? "true" : undefined}
                  className={`flex min-h-[36px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-start text-[13px] font-medium transition-colors max-lg:min-h-[44px] ${
                    on ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-2 hover:text-fg"
                  }`}
                >
                  <Icon path={s.icon} size={16} className={`shrink-0 ${on ? "text-sec" : "text-fg-3"}`} />
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  {/* Le nombre seul à l'œil ; nommé au survol et pour un lecteur d'écran. */}
                  {s.id === "flags" && coupes > 0 && (
                    <span
                      className="rounded-full bg-amber-500/15 px-1.5 text-[11px] tabular-nums text-amber-800 dark:text-amber-400"
                      title={labelValue(t, a.ov_modules_off, f.n(coupes))}
                    >
                      <span aria-hidden>{f.n(coupes)}</span>
                      <span className="sr-only">{labelValue(t, a.ov_modules_off, f.n(coupes))}</span>
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        {/* Panneau : seule la rubrique active est rendue */}
        <div className="flex min-w-0 flex-col gap-4">
          {/* Rubrique : Assistant IA / LLM */}
          {activeTab === "ai" && (
            <Panel title={m.settings.ai_title} actions={<Pill tone={statusPill.tone} label={statusPill.label} />} flush>
              <div className="divide-y divide-line/60">
                <SettingRow label={m.settings.provider} description={a.st_provider_desc} htmlFor={fid("fournisseur")}>
                  <select id={fid("fournisseur")} className={`${FIELD} ${COMMANDE}`} value={aiSettings.providerId} onChange={(e) => changeProvider(e.target.value as LlmProviderId)}>
                    {(Object.keys(AI_PROVIDERS) as LlmProviderId[]).map((id) => (
                      <option key={id} value={id}>
                        {AI_PROVIDERS[id].label}
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <SettingRow label={m.settings.endpoint} description={a.st_endpoint_desc} htmlFor={fid("acces")}>
                  <input
                    id={fid("acces")}
                    className={`${FIELD_CODE} ${COMMANDE}`}
                    dir="ltr"
                    value={aiSettings.endpoint}
                    onChange={(e) => setAiSettings({ endpoint: e.target.value })}
                    spellCheck={false}
                  />
                </SettingRow>

                <SettingRow
                  label={m.settings.model}
                  description={models.length > 0 ? tpl(a.st_models_n, { n: f.n(models.length) }) : m.settings.llm_model_manual}
                  htmlFor={fid("modele")}
                >
                  {/* Empilé sur mobile : côte à côte, le champ de modèle descendrait
                      sous une largeur utilisable à 375 px. */}
                  <div className={`flex flex-col gap-2 ${COMMANDE}`}>
                    {models.length > 0 ? (
                      // Liste déroulante des modèles détectés — le tag courant reste
                      // sélectionnable même s'il a disparu du point d'accès.
                      <select id={fid("modele")} className={`${FIELD} min-w-0 font-mono`} dir="ltr" value={aiSettings.model} onChange={(e) => setAiSettings({ model: e.target.value })}>
                        {!models.includes(aiSettings.model) && <option value={aiSettings.model}>{aiSettings.model}</option>}
                        {models.map((mo) => (
                          <option key={mo} value={mo}>
                            {mo}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        id={fid("modele")}
                        className={`${FIELD_CODE} min-w-0`}
                        dir="ltr"
                        value={aiSettings.model}
                        onChange={(e) => setAiSettings({ model: e.target.value })}
                        placeholder={m.settings.model_ph}
                        spellCheck={false}
                      />
                    )}
                    <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={detect} disabled={status === "checking"} aria-busy={status === "checking"}>
                      <Icon path={status === "checking" ? UI_ICONS.loading : UI_ICONS.refresh} size={13} className={status === "checking" ? "animate-spin motion-reduce:animate-none" : ""} />
                      {m.settings.detect}
                    </button>
                  </div>
                </SettingRow>

                {/* Température : bornée à la saisie (0–2), défaut opérationnel 0,2. */}
                <SettingRow label={m.settings.llm_temp} description={m.settings.llm_temp_hint} htmlFor={fid("temperature")}>
                  <input
                    id={fid("temperature")}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={2}
                    step={0.1}
                    className={`${FIELD} w-full font-mono sm:w-28`}
                    value={aiSettings.temperature ?? 0.2}
                    onChange={(e) => {
                      const v = e.target.value === "" ? undefined : Number(e.target.value);
                      setAiSettings({ temperature: v === undefined || Number.isNaN(v) ? undefined : Math.min(2, Math.max(0, v)) });
                    }}
                  />
                </SettingRow>

                {/* Prompt système : vide = prompt IRIS par défaut (règles de sécurité).
                    Du texte libre, dans la langue de qui l'écrit : police
                    courante, sens d'écriture lu sur ses lettres. */}
                <SettingRow label={m.settings.llm_sysprompt} description={m.settings.llm_sysprompt_hint} htmlFor={fid("consigne")} wide>
                  <textarea
                    id={fid("consigne")}
                    rows={5}
                    className="input-champ resize-y text-base leading-relaxed md:text-[13px]"
                    dir="auto"
                    value={aiSettings.systemPrompt ?? ""}
                    onChange={(e) => setAiSettings({ systemPrompt: e.target.value || undefined })}
                    spellCheck={false}
                  />
                  {(aiSettings.systemPrompt ?? "") !== "" && (
                    <button type="button" className="btn-discret mt-2 min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => setAiSettings({ systemPrompt: undefined })}>
                      {m.settings.llm_sysprompt_reset}
                    </button>
                  )}
                </SettingRow>

                <div className="flex flex-col gap-3 p-4">
                  <Notice icon={UI_ICONS.shield}>{m.settings.note}</Notice>
                  {/* Remet les cinq réglages ci-dessus à leur valeur d'origine :
                      une action de second rang, à l'écart des champs. */}
                  <button
                    type="button"
                    className="btn-secondaire cible-tactile self-end text-xs"
                    onClick={() => {
                      setAiSettings(AI_DEFAULT_SETTINGS);
                      setStatus("idle");
                      setModels([]);
                    }}
                  >
                    {m.settings.reset}
                  </button>
                </div>
              </div>
            </Panel>
          )}

          {/* Rubrique : gestion des types d'incident (paramétrable) */}
          {activeTab === "types" && <IncidentTypesPanel />}

          {/* Rubrique : alertes sismiques (seuils + autorités notifiées) */}
          {activeTab === "seis" && <SeismicAlertsPanel />}

          {/* Rubrique : interrupteurs de module (§6.15) */}
          {activeTab === "flags" && (
            <Panel title={a.st_nav_flags} actions={<Portee station={apiConnected} />} flush>
              <div className="p-4 pb-1">
                <Notice tone="warn" icon={UI_ICONS.alert}>
                  {m.settings.flags_hint}
                </Notice>
              </div>
              <ul className="grid grid-cols-1 xl:grid-cols-2 xl:gap-x-4">
                {FLAGGABLE_KEYS.map((k) => {
                  const on = flags[k] !== false;
                  // L'assistant n'a pas d'écran, donc pas d'entrée de navigation :
                  // c'est le seul module réglable sans pictogramme de menu.
                  const icone = navItem(k)?.icon ?? NAV_ICONS.assistant;
                  return (
                    <li key={k} className="flex items-center gap-3 border-b border-line/60 px-4 py-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 ${on ? "text-fg-2" : "text-fg-3"}`}>
                        <Icon path={icone} size={16} />
                      </span>
                      {/* Nom et description sur autant de lignes qu'il faut : coupée,
                          la phrase ne dit plus ce que le module ouvre. */}
                      <div className="min-w-0 flex-1">
                        <div className={`break-words text-sm font-medium ${on ? "text-fg" : "text-fg-2"}`}>{navLabel(k, t)}</div>
                        {descriptions[k] && <p className="text-xs leading-snug text-fg-3">{descriptions[k]}</p>}
                      </div>
                      <Toggle checked={on} disabled={flagBusy === k} label={navLabel(k, t)} onLabel={a.st_on} offLabel={a.st_off} onChange={() => void toggleFlag(k, on)} />
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          {/* Rubrique : journal d'audit (depuis l'API, chaîné par hash). Le
              panneau lit le journal à son ouverture : un geste fait dans une
              autre rubrique y figure dès qu'on y revient. */}
          {activeTab === "audit" && apiConnected && <AuditPanel />}
        </div>
      </div>
    </section>
  );
}

/**
 * Journal d'audit : l'état de la chaîne d'abord — c'est la question qu'on
 * vient poser —, puis les entrées, des plus récentes aux plus anciennes.
 *
 * Les ouvertures de session, de loin les plus nombreuses, sont écartées
 * d'emblée : l'écran s'ouvre sur les gestes d'administration. Le tri se fait
 * sur la fenêtre lue (la route n'a pas de filtre). « Afficher plus » montre la
 * suite de ce qui est lu, puis, tout étant montré, agrandit la fenêtre d'un lot.
 */
function AuditPanel() {
  const m = useModules();
  const a = m.admin;
  const f = useFormat();
  const [entrees, setEntrees] = useState<AuditEntry[]>([]);
  const [chain, setChain] = useState<AuditVerification | null>(null);
  /** Taille de la fenêtre demandée au serveur. */
  const [demande, setDemande] = useState(LOT_JOURNAL);
  const [etat, setEtat] = useState<"lecture" | "lu" | "echec">("lecture");
  const [filtre, setFiltre] = useState<FiltreJournal>("actions");
  /** Nombre de lignes montrées, parmi celles que le filtre retient. */
  const [montre, setMontre] = useState(PAGE_JOURNAL);

  /** Lit la fenêtre et fait vérifier la chaîne ; un échec garde à l'écran ce qui avait été lu. */
  const lire = useCallback(async (nombre: number) => {
    setEtat("lecture");
    try {
      const [res, v] = await Promise.all([api.getAudit(nombre), api.verifyAudit()]);
      if (!res.data || !v.data) {
        setEtat("echec");
        return;
      }
      setEntrees(res.data);
      setChain(v.data);
      setEtat("lu");
    } catch {
      setEtat("echec");
    }
  }, []);

  useEffect(() => {
    void lire(demande);
  }, [lire, demande]);

  const retenues = useMemo(() => filtrerJournal(entrees, filtre), [entrees, filtre]);
  const visibles = retenues.slice(0, montre);
  /** Taille du journal : celle de la chaîne vérifiée (une entrée a pu s'ajouter entre les deux lectures). */
  const total = Math.max(chain?.count ?? 0, entrees.length);
  /** Le serveur tient des entrées plus anciennes que la fenêtre lue. */
  const aLire = entrees.length >= demande && entrees.length < total;
  const suite = retenues.length > montre || aLire;
  const enLecture = etat === "lecture";

  /** La suite de ce qui est lu d'abord ; quand tout est montré, une fenêtre plus grande. */
  const afficherPlus = () => {
    if (retenues.length <= montre) setDemande((d) => d + LOT_JOURNAL);
    setMontre((n) => n + PAGE_JOURNAL);
  };
  const changerFiltre = (v: FiltreJournal) => {
    setFiltre(v);
    setMontre(PAGE_JOURNAL);
  };
  /** Rôle de l'auteur. Une écriture sans session (connexion) n'en porte pas : « - » côté API. */
  const roleLabel = (r: string) => (r && r !== "-" ? ((m.roles as Record<string, string | undefined>)[r] ?? r) : "");
  /** Méthode HTTP : une étiquette neutre, de largeur fixe pour aligner les routes. */
  const methode = (e: AuditEntry) => (
    <span className="inline-block w-14 shrink-0 rounded border border-line bg-surface-2 py-px text-center font-mono text-[11px] font-semibold text-fg-2">{e.method}</span>
  );
  /** Code de réponse : un refus ou une erreur (≥ 400) se signale, le reste non. */
  const reponse = (e: AuditEntry): ReactNode =>
    e.status === undefined ? (
      <span className="text-fg-3">—</span>
    ) : (
      <span className={`font-mono text-xs tabular-nums ${e.status >= 400 ? "font-semibold text-red-700 dark:text-danger-400" : "text-fg-2"}`}>{e.status}</span>
    );
  /**
   * Date et heure de l'écriture, à l'heure du poste et dans la langue de
   * l'écran ; l'instant exact (ISO, à la seconde) reste lisible au survol.
   */
  const instant = (e: AuditEntry, className: string) => (
    <time dateTime={e.ts} title={e.ts} className={`whitespace-nowrap tabular-nums ${className}`}>
      {f.dateTime(e.ts)}
    </time>
  );

  return (
    <>
      <Panel
        title={m.settings.audit_title}
        actions={
          <button type="button" className="btn-discret min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => void lire(demande)} disabled={enLecture} aria-busy={enLecture}>
            <Icon path={UI_ICONS.refresh} size={13} className={enLecture ? "animate-spin motion-reduce:animate-none" : ""} />
            {m.settings.audit_refresh}
          </button>
        }
      >
        {chain === null && etat === "echec" ? (
          // Lecture manquée sans rien de lu : l'état de la chaîne n'est pas
          // connu, on ne l'invente pas. L'encart d'échec suit.
          <p className="max-w-2xl text-[13px] leading-snug text-fg-2">{a.st_audit_desc}</p>
        ) : (
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3" role="status">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                chain === null
                  ? "bg-surface-3 text-fg-3"
                  : chain.valid
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-danger-500/10 text-red-700 dark:text-danger-400"
              }`}
            >
              <Icon path={chain === null ? UI_ICONS.loading : chain.valid ? UI_ICONS.shield : UI_ICONS.alert} size={19} className={chain === null ? "animate-spin motion-reduce:animate-none" : ""} />
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-fg first-letter:uppercase">
                  {chain === null ? m.settings.status_checking : chain.valid ? m.settings.audit_intact : m.settings.audit_broken}
                </span>
                {chain && <span className="text-xs tabular-nums text-fg-2">{tpl(a.st_audit_count, { n: f.n(chain.count) })}</span>}
                {chain && !chain.valid && chain.brokenAt !== undefined && <Pill tone="red" label={tpl(a.st_audit_broken_at, { n: chain.brokenAt })} />}
              </div>
              <p className="mt-1 max-w-2xl text-[13px] leading-snug text-fg-2">{a.st_audit_desc}</p>
            </div>
          </div>
        )}
      </Panel>

      {etat === "echec" && (
        <Notice
          tone="danger"
          role="alert"
          action={
            <button type="button" className="btn-secondaire min-h-[36px] px-3 py-1 text-xs max-lg:min-h-[44px]" onClick={() => void lire(demande)}>
              <Icon path={UI_ICONS.refresh} size={13} />
              {a.retry}
            </button>
          }
        >
          {a.st_audit_error}
        </Notice>
      )}

      {/* Journal vide : dit seulement une fois la lecture faite. */}
      {entrees.length === 0 && etat === "lu" && (
        <div className="carte px-4 py-8 text-center text-[13px] text-fg-2" role="status">
          {m.settings.audit_empty}
        </div>
      )}

      {entrees.length > 0 && (
        <>
          <Segmented
            label={a.st_audit_filter}
            value={filtre}
            onChange={changerFiltre}
            className="self-start"
            options={[
              { value: "actions", label: a.st_audit_f_actions },
              { value: "connexions", label: a.st_audit_f_logins },
              { value: "tout", label: a.st_audit_f_all },
            ]}
          />

          {visibles.length === 0 ? (
            <div className="carte px-4 py-8 text-center text-[13px] text-fg-2" role="status">
              {a.st_audit_none}
            </div>
          ) : (
            <>
              {/* ≥ md : le tableau. */}
              <div className="hidden md:block">
                <Table
                  caption={m.settings.audit_title}
                  headers={[a.st_audit_col_seq, a.st_audit_col_time, a.st_audit_col_actor, a.st_audit_col_action, a.st_audit_col_status, a.st_audit_col_hash]}
                >
                  {visibles.map((e) => (
                    <tr key={e.seq} className={TR}>
                      <td className={`${TD_MONO} tabular-nums`}>{e.seq}</td>
                      <td className={TD_MUTED}>{instant(e, "")}</td>
                      <td className={TD}>
                        <div className={`${DATA_STACK} max-w-[200px]`}>
                          <span dir="auto" className={`${DATA_LINE} text-[13px] font-medium text-fg`}>
                            {e.actor}
                          </span>
                          {roleLabel(e.role) && <span className={`${DATA_LINE} text-[11px] text-fg-3`}>{roleLabel(e.role)}</span>}
                        </div>
                      </td>
                      <td className={TD}>
                        {/* Seule la route est forcée de gauche à droite : la cellule,
                            elle, suit le sens de lecture et reste sous son en-tête. */}
                        <div className="flex items-center gap-2">
                          {methode(e)}
                          <span className="max-w-[340px] truncate font-mono text-xs text-fg" title={e.path} dir="ltr">
                            {e.path}
                          </span>
                        </div>
                      </td>
                      <td className={TD}>{reponse(e)}</td>
                      <td className={TD_MONO} title={e.hash}>
                        <span dir="ltr">{e.hash.slice(0, 12)}…</span>
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>

              {/* < md : une fiche par entrée. L'empreinte reste visible — la
                  trace doit pouvoir se vérifier au téléphone. */}
              <ul className="flex flex-col gap-2 md:hidden">
                {visibles.map((e) => (
                  <li key={e.seq} className="carte flex flex-col gap-1.5 p-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="whitespace-nowrap text-xs tabular-nums text-fg-3">{tpl(a.st_audit_seq, { n: e.seq })}</span>
                      {methode(e)}
                      {reponse(e)}
                      {instant(e, "ms-auto text-[11px] text-fg-3")}
                    </div>
                    <div className="break-all font-mono text-xs text-fg" dir="ltr">
                      {e.path}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
                      <span className="min-w-0 truncate text-fg-2">
                        <span dir="auto">{e.actor}</span>
                        {roleLabel(e.role) && ` · ${roleLabel(e.role)}`}
                      </span>
                      <span className="font-mono text-[11px] text-fg-3" dir="ltr">
                        {e.hash.slice(0, 12)}…
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          {/* Ce que l'écran montre, ce qui a été lu du journal, et de quoi lire plus loin. */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums text-fg-2" role="status">
              <span>{tpl(a.st_audit_shown_n, { n: f.n(visibles.length) })}</span>
              <span>{tpl(a.st_audit_read_n, { n: f.n(entrees.length), total: f.n(total) })}</span>
            </p>
            {suite && (
              <button type="button" className="btn-secondaire cible-tactile text-xs" onClick={afficherPlus} disabled={enLecture} aria-busy={enLecture}>
                {enLecture && <Icon path={UI_ICONS.loading} size={13} className="animate-spin motion-reduce:animate-none" />}
                {a.st_audit_more}
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}

/**
 * Panneau « Alertes sismiques » : seuil national (SMS + e-mail aux autorités),
 * seuil mondial (notification app), liste des autorités et derniers envois.
 * La surveillance et l'envoi s'exécutent CÔTÉ SERVEUR (voir apps/api,
 * SeismicAlertsService) — ce panneau ne fait que configurer.
 */
function SeismicAlertsPanel() {
  const m = useModules();
  const a = m.admin;
  const f = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const setSeisConfig = useArgos((s) => s.setSeisConfig);
  const [maMin, setMaMin] = useState("4.0");
  const [glMin, setGlMin] = useState("5.5");
  const [contacts, setContacts] = useState<AuthorityContact[]>([]);
  const [notifs, setNotifs] = useState<SeismicNotification[]>([]);
  const [busy, setBusy] = useState(false);
  /**
   * Lecture de la configuration du serveur. Tant qu'elle n'est pas lue, le
   * formulaire ne montre que des valeurs d'attente : les enregistrer
   * écraserait les seuils et la liste des autorités tenus par le serveur.
   */
  const [lecture, setLecture] = useState<"cours" | "faite" | "echec">("cours");
  const uid = useId();

  const lire = useCallback(async () => {
    setLecture("cours");
    const issue = await issueDe(() => api.getSeismicAlertConfig());
    const cfg = issue.ok ? issue.data : undefined;
    if (!cfg) {
      setLecture("echec");
      return;
    }
    setMaMin(String(cfg.maMinMag));
    setGlMin(String(cfg.globalMinMag));
    setContacts(cfg.contacts);
    setLecture("faite");
  }, []);

  useEffect(() => {
    void lire();
    void api.getSeismicNotifications()
      .then((r) => setNotifs((r.data ?? []).slice(0, 5)))
      .catch(() => {});
  }, [lire]);

  const setC = (i: number, k: keyof AuthorityContact, v: string) =>
    setContacts((liste) => liste.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const save = async () => {
    const ma = parseFloat(maMin), gl = parseFloat(glMin);
    if (!Number.isFinite(ma) || !Number.isFinite(gl) || busy || lecture !== "faite") return;
    setBusy(true);
    try {
      // Lignes vides ignorées ; le serveur valide le reste (DTO).
      const body = {
        maMinMag: ma,
        globalMinMag: gl,
        contacts: contacts.filter((c) => c.name.trim() && c.phone.trim() && c.email.trim()),
      };
      // Les seuils ne s'appliquent aux alertes de l'app qu'une fois
      // l'enregistrement confirmé ; sur un échec, la saisie reste en place
      // pour être renvoyée.
      const issue = await issueDe(() => api.updateSeismicAlertConfig(body));
      if (!issue.ok) {
        showToast(messageEchec(a, issue.code));
        return;
      }
      const saved = issue.data;
      if (saved) {
        setSeisConfig(saved);
        setContacts(saved.contacts);
      }
      showToast(m.settings.seis_saved);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Panel title={m.settings.seis_title} actions={<Portee station />} flush>
        <div className="flex flex-col gap-2 p-4 pb-1">
          <Notice tone="warn" icon={UI_ICONS.alert}>
            {m.settings.seis_hint}
          </Notice>
          {lecture === "echec" && (
            <Notice
              tone="danger"
              role="alert"
              action={
                <button type="button" className="btn-secondaire min-h-[36px] px-3 py-1 text-xs max-lg:min-h-[44px]" onClick={() => void lire()}>
                  <Icon path={UI_ICONS.refresh} size={13} />
                  {a.retry}
                </button>
              }
            >
              {a.st_seis_error}
            </Notice>
          )}
        </div>

        {/* Seuils : national (déclenche les envois) / mondial (notification dans l'app) */}
        <div className="divide-y divide-line/60">
          <SettingRow label={m.settings.seis_ma_lbl} description={m.settings.seis_ma_hint} htmlFor={`${uid}-national`}>
            <input id={`${uid}-national`} className={`${FIELD} w-full font-mono sm:w-28`} type="number" inputMode="decimal" step="0.1" min="1" max="9" value={maMin} onChange={(e) => setMaMin(e.target.value)} />
          </SettingRow>
          <SettingRow label={m.settings.seis_world_lbl} description={m.settings.seis_world_hint} htmlFor={`${uid}-mondial`}>
            <input id={`${uid}-mondial`} className={`${FIELD} w-full font-mono sm:w-28`} type="number" inputMode="decimal" step="0.1" min="1" max="9" value={glMin} onChange={(e) => setGlMin(e.target.value)} />
          </SettingRow>

          {/* Autorités notifiées (SMS + e-mail) */}
          <div role="group" aria-labelledby={`${uid}-autorites`} className="min-w-0 px-4 py-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 id={`${uid}-autorites`} className="text-sm font-medium text-fg">
                {m.settings.seis_contacts} <span className="text-xs tabular-nums text-fg-3">({f.n(contacts.length)})</span>
              </h3>
              <button
                type="button"
                className="btn-secondaire cible-tactile shrink-0 text-xs"
                onClick={() => setContacts((liste) => [...liste, { name: "", phone: "", email: "" }])}
              >
                <Icon path={UI_ICONS.plus} size={13} /> {m.settings.seis_add}
              </button>
            </div>
            {/* Trois champs sur une ligne tombent à ~100 px chacun sur un téléphone :
                sous `md`, chaque autorité devient une fiche empilée encadrée. */}
            <ul className="flex flex-col gap-3 md:gap-2">
              {contacts.map((c, i) => (
                <li key={i} className="flex flex-col gap-2 rounded-lg border border-line p-2 md:flex-row md:items-center md:rounded-none md:border-0 md:p-0">
                  <input className={`${FIELD} min-w-0 md:flex-1`} placeholder={m.settings.seis_c_name} aria-label={`${m.settings.seis_c_name} — ${i + 1}`} value={c.name} onChange={(e) => setC(i, "name", e.target.value)} />
                  <input className={`${FIELD_CODE} min-w-0 md:flex-1`} placeholder={m.settings.seis_c_phone} aria-label={`${m.settings.seis_c_phone} — ${i + 1}`} value={c.phone} onChange={(e) => setC(i, "phone", e.target.value)} dir="ltr" inputMode="tel" />
                  <input className={`${FIELD_CODE} min-w-0 md:flex-1`} placeholder={m.settings.seis_c_email} aria-label={`${m.settings.seis_c_email} — ${i + 1}`} value={c.email} onChange={(e) => setC(i, "email", e.target.value)} dir="ltr" inputMode="email" />
                  <button
                    type="button"
                    className={`${ICON_BTN_BASE} self-end text-fg-3 hover:bg-danger-500/10 hover:text-red-700 dark:hover:text-danger-400 md:self-auto`}
                    onClick={() => setContacts((liste) => liste.filter((_, j) => j !== i))}
                    aria-label={`${a.st_remove_contact} — ${c.name.trim() || i + 1}`}
                    title={a.st_remove_contact}
                  >
                    <Icon path={UI_ICONS.trash} size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-end p-4">
            <button type="button" className="btn-primaire cible-tactile w-full text-sm sm:w-auto" onClick={() => void save()} disabled={busy || lecture !== "faite"} aria-busy={busy}>
              {busy && <Icon path={UI_ICONS.loading} size={15} className="animate-spin motion-reduce:animate-none" />}
              {m.settings.seis_save}
            </button>
          </div>
        </div>
      </Panel>

      {/* Derniers envois SMS/e-mail (historique serveur) */}
      <Panel title={m.settings.seis_log} flush>
        {notifs.length === 0 ? (
          <p className="p-4 text-[13px] text-fg-2">{m.settings.seis_log_empty}</p>
        ) : (
          // La date et le nombre de destinataires passent à la ligne sur mobile
          // plutôt que d'écraser le nom de région.
          <ul className="divide-y divide-line/60">
            {notifs.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5 text-[13px]">
                <span dir="ltr" className="shrink-0 rounded-md border border-danger-500/30 bg-danger-500/10 px-1.5 py-px text-xs font-semibold tabular-nums text-red-700 dark:text-danger-400">
                  M {f.n(n.mag, UNE_DECIMALE)}
                </span>
                {/* Le lieu vient du catalogue sismique, dans sa langue. `basis-40`
                    lui garde sa place : ce sont la date et les destinataires
                    qui passent à la ligne. */}
                <span className={`${DATA_STACK} flex-1 basis-40 text-fg`}>
                  <span dir="auto" className={DATA_LINE}>
                    {n.region}
                  </span>
                </span>
                <time dateTime={n.sentAt} className="shrink-0 whitespace-nowrap text-xs tabular-nums text-fg-3">
                  {f.dateTime(n.sentAt)}
                </time>
                <span className="shrink-0 text-xs tabular-nums text-fg-2">{tpl(a.st_seis_recipients, { n: f.n(n.contacts) })}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

/** Panneau de gestion des types d'incident : liste + ajout avec sélecteur d'icône. */
function IncidentTypesPanel() {
  const m = useModules();
  const a = m.admin;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const loadDomain = useArgos((s) => s.loadDomain);
  const showToast = useArgos((s) => s.showToast);
  const apiConnected = useArgos((s) => s.apiConnected);

  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [fr, setFr] = useState("");
  const [ar, setAr] = useState("");
  const [en, setEn] = useState("");
  const [icon, setIcon] = useState(INCIDENT_ICON_CHOICES[0].path);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const uid = useId();

  const needle = q.trim().toLowerCase();
  const filtered = incidentTypes.filter(
    (d) => !needle || d.id.includes(needle) || Object.values(d.labels).some((l) => l.toLowerCase().includes(needle)),
  );

  const slug = id.trim().toLowerCase().replace(/\s+/g, "_");
  const exists = incidentTypes.some((x) => x.id === slug);
  const canAdd = !!slug && !!fr.trim() && !!en.trim() && !exists && !busy;

  const reset = () => { setId(""); setFr(""); setAr(""); setEn(""); setIcon(INCIDENT_ICON_CHOICES[0].path); setErr(null); };
  /** Nom d'un pictogramme dans la langue de l'écran ; sa clé, s'il n'en a pas encore. */
  const nomIcone = (key: string) => (a.st_icons as Record<string, string | undefined>)[key] ?? key;

  const submit = async () => {
    if (!canAdd) return;
    setBusy(true);
    setErr(null);
    try {
      const issue = await issueDe(() => api.registerIncidentType({ id: slug, labels: { fr: fr.trim(), ar: ar.trim() || fr.trim(), en: en.trim() }, icon }));
      if (!issue.ok) {
        // 409 : l'identifiant est pris. Tout autre échec n'est pas un doublon.
        setErr(issue.code === 409 ? m.settings.type_exists : messageEchec(a, issue.code));
        return;
      }
      await loadDomain(); // rafraîchit le catalogue → visible aussitôt dans l'assistant
      showToast(m.settings.type_added);
      reset();
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="min-w-0 truncate">{m.settings.types_title}</span>
          <span className="rounded-full bg-surface-3 px-1.5 text-[11px] font-medium tabular-nums text-fg-2">{f.n(incidentTypes.length)}</span>
        </span>
      }
      actions={
        <button type="button" className="btn-secondaire cible-tactile shrink-0 text-xs" onClick={() => setOpen(true)} disabled={!apiConnected}>
          <Icon path={UI_ICONS.plus} size={13} /> {m.settings.type_add}
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[13px] leading-snug text-fg-2">{m.settings.types_hint}</p>

        {/* Recherche — 16 px sur mobile pour éviter le zoom automatique d'iOS. */}
        <div className="relative sm:max-w-sm">
          <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input type="search" className={`${FIELD} ps-9`} placeholder={m.settings.types_search} aria-label={m.settings.types_search} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {/* Catalogue actuel : liste par lignes (icône · libellé · identifiant · badge) */}
        <div className="max-h-[28rem] overflow-y-auto rounded-lg border border-line">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-[13px] text-fg-2" role="status">
              {m.settings.types_empty}
            </p>
          ) : (
            <ul className="divide-y divide-line/60">
              {filtered.map((def) => (
                <li key={def.id} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-fg-2">
                    <Icon path={def.icon} size={17} strokeWidth={1.6} />
                  </span>
                  {/* Sous `sm`, l'identifiant passe sous le libellé au lieu d'être
                      masqué : aucune donnée ne disparaît sur téléphone. Un
                      libellé saisi dans une autre langue garde son sens
                      d'écriture. */}
                  <span className={`${DATA_STACK} flex-1`}>
                    <span dir="auto" className={`${DATA_LINE} text-sm font-medium text-fg`}>
                      {def.labels[lang]}
                    </span>
                    <span dir="ltr" className={`${DATA_LINE} font-mono text-[11px] text-fg-3 sm:hidden`}>
                      {def.id}
                    </span>
                  </span>
                  <span className="hidden shrink-0 font-mono text-xs text-fg-3 sm:block">{def.id}</span>
                  {def.builtin && <Pill tone="gray" label={m.settings.type_builtin} size="sm" />}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Formulaire d'ajout : modale dédiée */}
      <Modal open={open} title={m.settings.type_add} onClose={() => { reset(); setOpen(false); }} size="lg">
        <div className="flex flex-col gap-4">
          {/* Champs à 16 px sur mobile (`text-base`) : sous ce seuil, iOS zoome
              au focus et la modale part hors de l'écran. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor={`${uid}-id`}>{m.settings.type_id}</label>
              <input
                id={`${uid}-id`}
                className={FIELD_CODE}
                dir="ltr"
                value={id}
                onChange={(e) => setId(e.target.value)}
                placeholder={m.settings.type_id_ph}
                spellCheck={false}
                aria-invalid={exists}
                aria-describedby={exists ? `${uid}-existe` : undefined}
              />
              {exists && <FieldError id={`${uid}-existe`}>{m.settings.type_exists}</FieldError>}
            </div>
            <div>
              <label className={LABEL} htmlFor={`${uid}-fr`}>{m.settings.label_fr}</label>
              <input id={`${uid}-fr`} className={FIELD} lang="fr" dir="ltr" value={fr} onChange={(e) => setFr(e.target.value)} />
            </div>
            <div>
              <label className={LABEL} htmlFor={`${uid}-en`}>{m.settings.label_en}</label>
              <input id={`${uid}-en`} className={FIELD} lang="en" dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} />
            </div>
            <div>
              <label className={LABEL} htmlFor={`${uid}-ar`}>{m.settings.label_ar}</label>
              <input id={`${uid}-ar`} className={FIELD} lang="ar" dir="rtl" value={ar} onChange={(e) => setAr(e.target.value)} />
            </div>
          </div>

          <fieldset className="min-w-0">
            <legend className={LABEL}>{m.settings.type_icon}</legend>
            {/* 6 colonnes sur téléphone : à 8, chaque case tomberait sous 40 px. */}
            <div className="grid max-h-48 grid-cols-6 gap-1.5 overflow-y-auto rounded-lg border border-line p-2 sm:max-h-56 sm:grid-cols-8 md:grid-cols-10">
              {INCIDENT_ICON_CHOICES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setIcon(c.path)}
                  aria-label={nomIcone(c.key)}
                  title={nomIcone(c.key)}
                  aria-pressed={icon === c.path}
                  className={`flex aspect-square items-center justify-center rounded-lg border transition-colors ${
                    icon === c.path ? "border-accent bg-accent-fill/15 text-fg" : "border-transparent text-fg-2 hover:border-line-strong hover:bg-surface-3 hover:text-fg"
                  }`}
                >
                  <Icon path={c.path} size={20} strokeWidth={1.6} />
                </button>
              ))}
            </div>
          </fieldset>

          {err && (
            <Notice tone="danger" icon={UI_ICONS.alert} role="alert">
              {err}
            </Notice>
          )}

          {/* Pied de modale : aperçu au-dessus des actions sur mobile, les deux
              sur une ligne dès `sm`. */}
          <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
            {/* Aperçu de la tuile telle qu'elle apparaîtra dans l'assistant */}
            <div className="flex min-w-0 items-center gap-2 self-start rounded-lg border border-line-strong bg-surface-2 px-3 py-1.5">
              <Icon path={icon} size={20} strokeWidth={1.6} className="shrink-0 text-fg-2" />
              <span className="min-w-0 truncate text-xs font-semibold text-fg">{fr.trim() || m.settings.label_fr}</span>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-discret flex-1 text-sm max-lg:min-h-[44px] sm:flex-none" onClick={() => { reset(); setOpen(false); }}>
                {m.users.cancel}
              </button>
              <button type="button" className="btn-primaire flex-1 text-sm sm:flex-none" onClick={submit} disabled={!canAdd} aria-busy={busy}>
                {m.settings.type_add}
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </Panel>
  );
}
