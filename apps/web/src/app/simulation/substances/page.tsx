"use client";

import { Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { UI_ICONS } from "@/lib/icons";
import { hazardLabel } from "@/lib/helpers";
import { SubstanceSheetModal } from "@/components/substances/SubstanceSheetModal";
import {
  ALPHABET,
  pictogramFor,
  type Substance,
} from "@/lib/nrbc/substance";

// ============================================================================
// Bibliothèque des substances dangereuses (lot N-3, refondue en N-5)
//
// CE QUE CET ÉCRAN EST. La forme des données de CAMEO Chemicals (NOAA), remplie
// de ce qu'on peut honnêtement affirmer. ARGOS n'interroge aucun service tiers
// à l'exécution (ADR 0006) : ce n'est pas une copie de CAMEO, c'est un registre
// local que l'état-major complète, dont chaque fiche porte son état de
// vérification.
//
// OÙ EST PASSÉE LA PROVENANCE. Le récapitulatif chiffré (combien de fiches
// confrontées à CAMEO, combien de jeux de distances relevés sur l'ERG, sous
// quel titre les jeux versés sont détenus) a été déplacé dans la documentation
// — ADR 0005, section « Provenance des données ». Ce qui reste, et qui compte
// davantage, ce sont les marqueurs PAR SUBSTANCE : chaque ligne et chaque fiche
// dit si SES distances sont relevées ou à confirmer, et si SA fiche a été
// confrontée à CAMEO. L'honnêteté demeure là où l'on lit une matière ; seul
// l'agrégat, que personne ne consultait au moment d'agir, a quitté l'écran.
//
// UN OUTIL DE RECHERCHE, PAS UN CATALOGUE. Cinq mille trois cent trente-six
// entrées ne se parcourent pas : on y accède. Trois chemins, un seul écran :
//   • la RECHERCHE, qui propose au fil de la frappe (nom, synonyme, ONU, CAS) ;
//   • l'INDEX A–Z, qui donne un rayon quand on ne sait pas quoi taper ;
//   • la FICHE EN MODALE, qui laisse la liste intacte derrière elle.
// Les résultats tiennent en UNE colonne, numéros alignés : on cherche un nom ou
// un numéro en descendant du regard, pas en balayant une grille.
//
// LA FICHE OUVERTE EST DANS L'ADRESSE (`?fiche=chlorine`, ADR 0109). Une fiche
// se retrouve, se transmet, et c'est par cette adresse qu'un scénario ou le
// simulateur de panache renvoient à la substance dont ils parlent.
//
// Le plafond de résultats est SERVEUR : la bibliothèque entière pèse 2,2 Mo de
// résumés, intransportable à chaque frappe sur une liaison de campagne.
// ============================================================================

/** Résultats rendus par page. Le compte réel voyage à part (`matched`). */
const PAGE = 120;

/** Suggestions proposées au fil de la frappe, dans la liste déroulante. */
const SUGGESTIONS = 8;

/**
 * Recherches récentes — en `sessionStorage`, JAMAIS en `localStorage`.
 * Sur un poste de commandement partagé, la liste des matières consultées dit ce
 * qui est en cours de traitement. Elle meurt avec l'onglet, comme la session.
 */
const RECENTES_KEY = "argos.substances.recent";
const RECENTES_MAX = 6;

function lireRecentes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem(RECENTES_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENTES_MAX) : [];
  } catch {
    return [];
  }
}

function ecrireRecentes(v: string[]): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(RECENTES_KEY, JSON.stringify(v.slice(0, RECENTES_MAX)));
  } catch {
    // Mode privé, quota plein : la commodité disparaît, la recherche demeure.
  }
}

/**
 * Colonnes de la liste à partir de `md` : pictogramme, nom, ONU, CAS, guide,
 * état des distances, chevron. L'en-tête et chaque ligne partagent ce gabarit,
 * ce qui aligne les numéros d'une ligne à l'autre. Sous `md`, la ligne se
 * replie en un bloc : nom, numéros à la suite, état.
 */
const COLONNES = "md:grid md:grid-cols-[30px_minmax(0,1.6fr)_76px_112px_76px_minmax(0,1fr)_14px] md:items-center md:gap-x-4";

/** Tiret d'une valeur absente (trait horizontal). */
const TIRET = "M6 12h12";

/** `useSearchParams` demande une frontière de chargement. */
export default function SubstancesPage() {
  return (
    <Suspense fallback={null}>
      <Substances />
    </Suspense>
  );
}

function Substances() {
  const t = useDict();
  const c = useModules().simu.chem;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);

  const [q, setQ] = useState("");
  const [lettre, setLettre] = useState<string | null>(null);
  const [list, setList] = useState<Substance[]>([]);
  const [matched, setMatched] = useState(0);
  const [index, setIndex] = useState<Record<string, number>>({});
  const [chargement, setChargement] = useState(true);
  const [echec, setEchec] = useState(false);
  /** Incrémenté par « Réessayer » : relance la même requête. */
  const [essai, setEssai] = useState(0);
  const [ouverte, setOuverte] = useState<Substance | null>(null);
  /** La fiche ouverte, lue par l'effet de l'adresse sans en dépendre. */
  const ouverteRef = useRef<Substance | null>(null);
  ouverteRef.current = ouverte;
  /** La fiche que l'adresse demande. */
  const demandee = useSearchParams().get("fiche");
  const showToast = useArgos((s) => s.showToast);
  const [recentes, setRecentes] = useState<string[]>([]);

  // --- la liste déroulante de la recherche ---------------------------------
  const [deroule, setDeroule] = useState(false);
  const [curseur, setCurseur] = useState(-1);
  const champRef = useRef<HTMLInputElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const listeId = useId();
  const champId = useId();

  useEffect(() => setRecentes(lireRecentes()), []);

  /** L'adresse suit la fiche ouverte, sans quitter l'écran. */
  const adresse = useCallback((id: string | null) => window.history.replaceState(null, "", `${window.location.pathname}${id ? `?fiche=${encodeURIComponent(id)}` : ""}`), []);

  // L'adresse ouvre la fiche qu'elle nomme, et la referme quand elle ne la nomme plus (retour arrière).
  // Une fiche ouverte d'ici est déjà à l'écran quand l'adresse la rattrape : rien à relire.
  useEffect(() => {
    if (!demandee) return setOuverte(null);
    let vivant = true;
    void (async () => {
      if (ouverteRef.current?.id === demandee) return;
      const { data } = await api.getSubstance(demandee);
      if (!vivant) return;
      if (data) return setOuverte(data);
      showToast(c.sheet_unknown);
      adresse(null);
    })();
    return () => {
      vivant = false;
    };
    // `c` change avec la langue : une fiche ouverte ne se relit pas pour autant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandee]);

  const nom = useCallback((s: Substance) => s.labels[lang] || s.labels.fr, [lang]);
  /** « Substances : 12 » — le libellé d'abord : la phrase reste juste à un comme à mille, dans les trois langues. */
  const compte = useCallback((n: number) => tpl(c.count, { n: f.n(n) }), [c, f]);

  // --- chargement ----------------------------------------------------------
  useEffect(() => {
    let vivant = true;
    setChargement(true);
    // Recherche différée : une requête par frappe reste du bruit sur un poste
    // de commandement dont la liaison peut être médiocre.
    const timer = setTimeout(() => {
      void (async () => {
        const { data } = await api.getChemLibrary({
          q: q.trim() || undefined,
          letter: lettre ?? undefined,
          limit: PAGE,
          lang,
        });
        if (!vivant) return;
        if (data) {
          setList(data.substances);
          setMatched(data.matched);
          setIndex(data.index);
        }
        // Une lecture ratée n'est pas « aucune substance » : elle a son message.
        setEchec(!data);
        setChargement(false);
      })();
    }, 220);
    return () => {
      vivant = false;
      clearTimeout(timer);
    };
  }, [q, lettre, lang, essai]);

  // Suggestions = la tête des résultats courants. Elles ne sont pas inventées :
  // ce sont les entrées que la recherche ramène réellement.
  const suggestions = useMemo(() => (q.trim() ? list.slice(0, SUGGESTIONS) : []), [q, list]);
  const propositions = q.trim() ? suggestions.length : recentes.length;

  // Fermeture au clic hors de la zone de recherche.
  useEffect(() => {
    if (!deroule) return;
    const hors = (e: MouseEvent) => {
      if (!zoneRef.current?.contains(e.target as Node)) setDeroule(false);
    };
    document.addEventListener("mousedown", hors);
    return () => document.removeEventListener("mousedown", hors);
  }, [deroule]);

  const memoriser = (terme: string) => {
    const v = terme.trim();
    if (!v) return;
    const suivant = [v, ...recentes.filter((x) => x !== v)].slice(0, RECENTES_MAX);
    setRecentes(suivant);
    ecrireRecentes(suivant);
  };

  const ouvrir = (s: Substance) => {
    setDeroule(false);
    memoriser(nom(s));
    setOuverte(s);
    adresse(s.id);
  };

  const fermer = () => {
    setOuverte(null);
    adresse(null);
  };

  const reprendre = (terme: string) => {
    setQ(terme);
    setDeroule(false);
    setCurseur(-1);
  };

  /** Navigation au clavier dans la liste déroulante — ↑ ↓ Entrée Échap. */
  const auClavier = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      // Liste ouverte, Échap ne fait que la fermer : sans cela le champ de
      // recherche se vide aussi, et la saisie est perdue avec la liste.
      if (deroule && propositions > 0) e.preventDefault();
      setDeroule(false);
      setCurseur(-1);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (propositions === 0) return;
      e.preventDefault();
      setDeroule(true);
      setCurseur((cur) => {
        const n = e.key === "ArrowDown" ? cur + 1 : cur - 1;
        return ((n % propositions) + propositions) % propositions;
      });
      return;
    }
    if (e.key === "Enter") {
      // Sans proposition choisie, Entrée dégage la liste déroulante : les
      // résultats sont juste dessous.
      if (!deroule || curseur < 0) {
        setDeroule(false);
        return;
      }
      e.preventDefault();
      if (q.trim()) {
        const s = suggestions[curseur];
        if (s) ouvrir(s);
      } else {
        const terme = recentes[curseur];
        if (terme) reprendre(terme);
      }
      setCurseur(-1);
    }
  };

  const effacer = () => {
    setQ("");
    setCurseur(-1);
    champRef.current?.focus();
  };

  const toutEffacer = () => {
    setQ("");
    setLettre(null);
    setCurseur(-1);
  };

  const chip = (actif: boolean) =>
    `cible-tactile inline-flex min-w-[36px] shrink-0 items-center justify-center rounded-lg border px-2 text-[13px] font-semibold tabular-nums transition-colors lg:min-h-[30px] ${
      actif ? "border-accent bg-accent-fill text-accent-on" : "border-transparent bg-surface-3 text-fg-2 hover:border-accent/50 hover:text-fg"
    }`;

  /** L'état des distances d'une substance : une icône et un libellé, la teinte en renfort. */
  const distances = (s: Substance) => {
    if (!s.small || !s.large) return { icon: TIRET, label: c.erg_none, title: t.cl_erg_missing, cls: "text-fg-2" };
    if (s.ergVerified) return { icon: UI_ICONS.check, label: c.erg_ok, title: t.cl_erg_verified, cls: "text-emerald-700 dark:text-emerald-400" };
    return { icon: UI_ICONS.alert, label: c.erg_check, title: t.cl_erg_unverified, cls: "text-amber-800 dark:text-amber-400" };
  };

  const option = (actif: boolean) =>
    `flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 transition-colors max-lg:min-h-[44px] ${actif ? "bg-accent-fill/15" : ""}`;

  return (
    <div className="relative mx-auto flex w-full max-w-[1400px] flex-col gap-4">
      {/* ================= recherche et index A–Z ========================= */}
      <div className="carte flex flex-col gap-3 p-3 sm:p-4">
        {/* --- la recherche, en combobox ---------------------------------- */}
        <div ref={zoneRef} className="relative">
          <label htmlFor={champId} className="sr-only">
            {c.search_label}
          </label>
          <div className="relative">
            <Icon path={UI_ICONS.search} size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
            <input
              ref={champRef}
              id={champId}
              // `text-base` : en dessous de 16 px, iOS zoome à la mise au point
              // et déforme la page entière. C'est aussi le champ maître de l'écran.
              className="input-champ cible-tactile py-3 pe-12 ps-11 text-base [&::-webkit-search-cancel-button]:hidden"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setDeroule(true);
                setCurseur(-1);
              }}
              onFocus={() => setDeroule(true)}
              onKeyDown={auClavier}
              placeholder={t.cl_search}
              type="search"
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={deroule && propositions > 0}
              aria-controls={listeId}
              aria-autocomplete="list"
              aria-activedescendant={deroule && curseur >= 0 ? `${listeId}-${curseur}` : undefined}
            />
            {q && (
              <button
                type="button"
                onClick={effacer}
                aria-label={t.flt_clear}
                className="cible-tactile absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg"
              >
                <Icon path={UI_ICONS.close} size={15} strokeWidth={2} />
              </button>
            )}
          </div>

          {/* Liste déroulante : suggestions au fil de la frappe, recherches
              récentes quand le champ est vide. */}
          {deroule && propositions > 0 && (
            <div className="carte absolute inset-x-0 top-full z-30 mt-1 overflow-hidden shadow-overlay">
              {!q.trim() && <p className="surtitre px-4 pb-1 pt-3">{t.cl_recent}</p>}
              <ul id={listeId} role="listbox" aria-label={q.trim() ? t.cl_suggestions : t.cl_recent} className="max-h-[320px] overflow-y-auto overscroll-contain p-1">
                {q.trim()
                  ? suggestions.map((s, i) => {
                      const d = distances(s);
                      return (
                        <li
                          key={s.id}
                          id={`${listeId}-${i}`}
                          role="option"
                          aria-selected={i === curseur}
                          // Le champ garde le focus : la frappe peut reprendre aussitôt.
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => ouvrir(s)}
                          onMouseEnter={() => setCurseur(i)}
                          className={option(i === curseur)}
                        >
                          <HazardIcon kind={pictogramFor(s)} size={24} label="" className="shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-fg">{nom(s)}</span>
                            {/* La police à chasse fixe ne porte que les numéros : les libellés restent dans celle de l'écran. */}
                            <span className="block truncate text-xs tabular-nums text-fg-2">
                              {s.un && (
                                <>
                                  {t.cl_un} <span className="font-mono">{s.un}</span>
                                  {" · "}
                                </>
                              )}
                              {t.cl_guide} <span className="font-mono">{s.ergGuide}</span>
                            </span>
                          </span>
                          {/* La disponibilité des distances se voit AVANT
                              l'ouverture : c'est ce qu'on vient chercher. */}
                          {s.small && s.large && (
                            <span title={d.title} className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${d.cls}`}>
                              <Icon path={d.icon} size={12} strokeWidth={2.4} />
                              {t.cl_erg_short}
                            </span>
                          )}
                        </li>
                      );
                    })
                  : recentes.map((terme, i) => (
                      <li
                        key={terme}
                        id={`${listeId}-${i}`}
                        role="option"
                        aria-selected={i === curseur}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => reprendre(terme)}
                        onMouseEnter={() => setCurseur(i)}
                        className={`${option(i === curseur)} text-sm text-fg`}
                      >
                        <Icon path={UI_ICONS.clock} size={15} className="shrink-0 text-fg-3" />
                        <span className="min-w-0 flex-1 truncate">{terme}</span>
                      </li>
                    ))}
              </ul>
              <p className="border-t border-line px-4 py-2 text-xs text-fg-3 max-lg:hidden">{c.search_hint}</p>
            </div>
          )}
        </div>

        {/* --- index alphabétique ----------------------------------------- */}
        <nav aria-label={t.cl_index} className="flex items-center gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button type="button" onClick={() => setLettre(null)} className={chip(lettre === null)} aria-pressed={lettre === null}>
            {t.flt_all}
          </button>
          {ALPHABET.map((l) => {
            const n = index[l] ?? 0;
            return (
              <button
                key={l}
                type="button"
                onClick={() => setLettre(lettre === l ? null : l)}
                // Un rayon vide est désactivé plutôt que masqué : l'alphabet
                // garde sa forme, et l'absence est une information.
                disabled={n === 0}
                aria-pressed={lettre === l}
                aria-label={tpl(c.letter_count, { l, n: f.n(n) })}
                title={compte(n)}
                className={`${chip(lettre === l)} disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-transparent disabled:hover:text-fg-2`}
              >
                {l}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ================= compte et filtres en place ===================== */}
      <div className="flex min-h-[28px] flex-wrap items-center gap-x-3 gap-y-1 px-1">
        {/* `aria-live` sur le COMPTE seulement : c'est le retour dont on a
            besoin après une frappe, et il tient en trois mots. */}
        <p aria-live="polite" className="text-[13px] tabular-nums text-fg-2">
          {chargement ? t.idash_loading : echec ? c.failed_title : compte(matched)}
        </p>
        {lettre && (
          <span className="rounded-full bg-accent-fill/15 px-2 py-0.5 text-xs font-medium text-accent">{tpl(c.filter_letter, { l: lettre })}</span>
        )}
        {/* Sans résultat, l'état vide porte déjà ce bouton, là où se pose le regard. */}
        {(q || lettre) && (chargement || echec || list.length > 0) && (
          <button type="button" onClick={toutEffacer} className="btn-discret ms-auto px-2 py-1 text-[13px] max-lg:min-h-[44px]">
            <Icon path={UI_ICONS.close} size={13} strokeWidth={2} />
            {t.flt_clear}
          </button>
        )}
      </div>

      {/* ================= résultats ====================================== */}
      {echec && !chargement ? (
        <div role="alert" className="carte flex flex-col items-center gap-3 p-8 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-danger-500/10 text-red-700 dark:text-danger-400">
            <Icon path={UI_ICONS.alert} size={20} />
          </span>
          <h2 className="text-base font-semibold text-fg">{c.failed_title}</h2>
          <p className="max-w-md text-sm leading-relaxed text-fg-2">{c.failed_body}</p>
          <button type="button" className="btn-secondaire cible-tactile text-sm" onClick={() => setEssai((n) => n + 1)}>
            <Icon path={UI_ICONS.refresh} size={15} />
            {c.retry}
          </button>
        </div>
      ) : chargement && list.length === 0 ? (
        // Squelette : la liste garde sa place, la page ne saute pas quand les
        // résultats arrivent.
        <div className="carte overflow-hidden" aria-busy="true" aria-label={t.idash_loading}>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 border-b border-line/60 px-4 py-3 last:border-b-0">
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-md bg-surface-3 motion-reduce:animate-none" />
              <div className="h-3.5 w-1/3 animate-pulse rounded bg-surface-3 motion-reduce:animate-none" />
              <div className="ms-auto h-3.5 w-1/4 animate-pulse rounded bg-surface-3 motion-reduce:animate-none max-sm:hidden" />
            </div>
          ))}
        </div>
      ) : list.length === 0 ? (
        // Jamais un écran vide : ce qui a été cherché, et par quoi reprendre.
        <EmptyState carte label={q.trim() ? tpl(c.none_for, { q: q.trim() }) : t.cl_none}>
          <span className="mx-auto mt-2 block max-w-md text-[13px] leading-relaxed text-fg-2">{t.cl_none_hint}</span>
          {(q || lettre) && (
            <button type="button" className="btn-secondaire cible-tactile mt-4 text-sm" onClick={toutEffacer}>
              {t.flt_clear}
            </button>
          )}
        </EmptyState>
      ) : (
        <div className={`carte overflow-hidden transition-opacity ${chargement ? "opacity-60" : ""}`}>
          <div aria-hidden className={`hidden border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-3 ${COLONNES}`}>
            <span />
            <span>{c.col_name}</span>
            <span>{t.cl_un}</span>
            <span>{t.cl_cas}</span>
            <span>{t.cl_guide}</span>
            <span>{c.col_distances}</span>
            <span />
          </div>
          <ul aria-label={c.list_label}>
            {list.map((s) => {
              const picto = pictogramFor(s);
              const d = distances(s);
              return (
                <li key={s.id} className="border-b border-line/60 last:border-b-0">
                  {/* La ligne ENTIÈRE est le bouton : viser un chevron de 14 px au
                      doigt est une exigence de précision inutile. */}
                  <button
                    type="button"
                    onClick={() => ouvrir(s)}
                    className={`group flex w-full items-start gap-3 px-3 py-2.5 text-start transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2 sm:px-4 ${COLONNES}`}
                  >
                    <HazardIcon kind={picto} size={30} label={hazardLabel(picto, t)} className="shrink-0" />
                    <span className="min-w-0 flex-1 md:contents">
                      <span className="block truncate text-sm font-semibold text-fg">{nom(s)}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs tabular-nums text-fg-2 md:contents">
                        {(
                          [
                            [t.cl_un, s.un],
                            [t.cl_cas, s.cas],
                            [t.cl_guide, s.ergGuide],
                          ] as const
                        ).map(([label, value]) =>
                          value ? (
                            <span key={label} className="md:truncate">
                              <span className="md:sr-only">{label} </span>
                              <span className="font-mono text-fg md:text-[13px]">{value}</span>
                            </span>
                          ) : (
                            // Sous `md` une valeur absente ne prend pas de place ;
                            // en colonnes, le tiret tient l'alignement.
                            <span key={label} aria-hidden className="text-fg-3 max-md:hidden">
                              —
                            </span>
                          ),
                        )}
                      </span>
                      {/* --- l'état des distances, visible SANS ouvrir la fiche - */}
                      <span title={d.title} className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium md:mt-0 ${d.cls}`}>
                        <Icon path={d.icon} size={13} strokeWidth={2.2} className="shrink-0" />
                        <span className="min-w-0 md:truncate">{d.label}</span>
                      </span>
                    </span>
                    <Icon
                      path={UI_ICONS.chevronRight}
                      size={14}
                      strokeWidth={2.2}
                      className="mt-1 shrink-0 text-fg-3 transition-colors group-hover:text-accent md:mt-0 rtl:rotate-180"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* PLAFOND. Il est dit, avec le compte réel : une liste tronquée en
          silence se lit comme une liste complète. */}
      {!echec && matched > list.length && (
        <p className="text-center text-[13px] text-fg-2">
          {tpl(c.capped, { n: f.n(list.length), total: f.n(matched) })}
        </p>
      )}

      {ouverte && <SubstanceSheetModal summary={ouverte} onClose={fermer} />}
    </div>
  );
}
