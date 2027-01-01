"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ComposerSummary, RecordAction, RecordModal, RecordSection } from "@/components/console";
import { Icon } from "@/components/ui/Icon";
import { Pill, type Tone } from "@/components/ui/Pill";
import { HazardIcon } from "@/components/ui/HazardIcon";
import { UI_ICONS } from "@/lib/icons";
import { hazardLabel } from "@/lib/helpers";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { useFormat } from "@/lib/i18n/useFormat";
import { HREF, plumeHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { isRead, isWhole, pictogramFor, type Substance, type SubstanceDetail, type SubstanceRef } from "@/lib/nrbc/substance";
import type { SimulationDict } from "@/lib/i18n/areas/simulation.fr";

// ============================================================================
// Fiche d'une substance, en fenêtre (lot N-5, ADR 0109)
//
// UNE FICHE QUI SE LIT, COMME LES AUTRES. Elle porte l'habit de toutes les
// fiches de la plateforme (ADR 0059) : à gauche ce qu'on lit, à droite
// l'essentiel — ce qui se lit sur la citerne — puis le geste. Le geste d'une
// substance, c'est le panache qu'elle ferait : « Tracer un panache » ouvre le
// simulateur sur une hypothèse qui part d'elle. Ouverte depuis le simulateur,
// la fiche ne propose pas d'y aller : on y est.
//
// POURQUOI UNE MODALE ET PLUS UN DÉPLIAGE. La carte dépliée poussait toutes les
// suivantes hors de l'écran : on perdait sa place dans la liste à chaque
// consultation, et la fiche elle-même — jusqu'à onze rubriques — se lisait dans
// une colonne étroite. La modale laisse la liste intacte derrière et donne à la
// fiche la largeur qu'elle demande.
//
// LA FICHE EST CHARGÉE À L'OUVERTURE, pas avec la liste : le référentiel
// complet pèse 22 Mo de texte, et une réponse de cette taille sur une liaison
// de campagne est inutilisable.
//
// L'ORDRE EST CELUI DE L'URGENCE. Ce qui se lit sur la citerne (numéros,
// classe), puis les distances — la seule partie qui décide d'un périmètre, et
// la seule connue dès l'ouverture —, puis les premières mesures, les dangers,
// la conduite de l'intervention. Les distances précèdent le reste de la fiche
// aussi parce qu'elles n'attendent pas son chargement : rien ne saute.
// ============================================================================

interface Props {
  /**
   * Ce qu'on sait déjà : le résumé de la liste, affiché sans attendre, ou la
   * simple référence qu'un panache porte de sa substance — les distances
   * attendent alors la fiche, plutôt que d'être dites absentes. Une fiche déjà
   * complète (celle d'un incident, ADR 0098) n'est pas relue au référentiel,
   * que son lecteur n'ouvre pas forcément.
   */
  summary: Substance | SubstanceRef;
  onClose: () => void;
  /** La fiche est lue depuis le simulateur de panache, ou depuis un incident qui a le sien : elle n'offre pas d'y mener. */
  inPlume?: boolean;
  /** D'où la fiche est lue. Par défaut le référentiel de la Simulation ; sur un incident réel, l'incident. */
  eyebrow?: string;
}

/** Nom réglementaire d'une classe ADR (« 2.3 » → « Gaz toxiques »), s'il est connu. */
function adrClassName(hazardClass: string, adr: SimulationDict["chem"]["adr"]): string | undefined {
  return (adr as Record<string, string>)[`c${hazardClass.replace(".", "_")}`];
}

/** Un numéro d'identification : ce qu'on lit sur la plaque, et qu'on recopie. */
function Ident({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-2">{label}</dt>
      <dd className="mt-0.5 font-mono text-lg font-semibold leading-tight tabular-nums text-fg">{value}</dd>
      {sub && <dd className="mt-0.5 text-xs leading-snug text-fg-2">{sub}</dd>}
    </div>
  );
}

/** Une distance ERG : grand chiffre aligné, unité en retrait. */
function Distance({ icon, label, value, unit }: { icon: string; label: string; value: string; unit: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-start gap-1.5 text-xs leading-snug text-fg-2">
        <Icon path={icon} size={13} className="mt-px shrink-0 text-fg-3" />
        {label}
      </dt>
      <dd className="mt-1.5 whitespace-nowrap text-xl font-semibold leading-none tabular-nums text-fg sm:text-2xl lg:text-[26px]">
        {value}
        <span className="ms-1 text-sm font-medium text-fg-2">{unit}</span>
      </dd>
    </div>
  );
}

/** Une propriété physique chiffrée, avec sa traduction en conduite quand elle en a une. */
function Propriete({ label, value, note, alerte }: { label: string; value: string; note?: string; alerte?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3 py-2.5 ${alerte ? "border-danger-500/40 bg-danger-500/10" : "border-line bg-surface-2"}`}>
      <dt className="flex items-center gap-1.5 text-xs text-fg-2">
        {alerte && <Icon path={UI_ICONS.alert} size={12} className="shrink-0 text-red-700 dark:text-danger-400" />}
        {label}
      </dt>
      <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-fg">{value}</dd>
      {note && <dd className="mt-0.5 text-xs leading-snug text-fg">{note}</dd>}
    </div>
  );
}

/** Une rubrique rédactionnelle de la fiche. */
function Rubrique({ label, value }: { label: string; value: string }) {
  return (
    <section className="rounded-xl border border-line bg-surface-2 p-3.5">
      <h4 className="surtitre">{label}</h4>
      {/* `whitespace-pre-line` : les fiches CAMEO portent des retours à la ligne
          signifiants (listes de consignes) que le rendu écrasait en un pavé. */}
      {/* `dir="auto"` : une fiche restée en français se lit de gauche à droite,
          même dans l'interface en arabe. */}
      <p dir="auto" className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-fg">
        {value}
      </p>
    </section>
  );
}

function Note({ tone, children }: { tone: "amber" | "danger" | "neutral"; children: ReactNode }) {
  const tones = {
    amber: "border-amber-500/40 bg-amber-500/15 [&>svg]:text-amber-800 dark:[&>svg]:text-amber-400",
    danger: "border-danger-500/40 bg-danger-500/10 [&>svg]:text-red-700 dark:[&>svg]:text-danger-400",
    neutral: "border-line bg-surface-2 [&>svg]:text-fg-3",
  };
  return (
    <p className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[13px] font-medium leading-snug text-fg ${tones[tone]}`}>
      <Icon path={tone === "neutral" ? UI_ICONS.info : UI_ICONS.alert} size={15} className="mt-px shrink-0" />
      {children}
    </p>
  );
}

export function SubstanceSheetModal({ summary, onClose, inPlume = false, eyebrow }: Props) {
  const t = useDict();
  const m = useModules();
  const c = m.simu.chem;
  const f = useFormat();
  const lang = useArgos((s) => s.lang);
  const opens = useOpens();
  const given = isWhole(summary) ? summary : null;
  const [fetched, setDetail] = useState<SubstanceDetail | null>(null);
  const detail = given ?? fetched;
  const [echec, setEchec] = useState(false);
  /** Incrémenté par « Réessayer » : relance la lecture sans rouvrir la fiche. */
  const [essai, setEssai] = useState(0);

  const toRead = !given;
  useEffect(() => {
    if (!toRead) return;
    let vivant = true;
    setDetail(null);
    setEchec(false);
    void (async () => {
      const { data, error } = await api.getSubstance(summary.id);
      if (!vivant) return;
      if (error || !data) setEchec(true);
      else setDetail(data);
    })();
    return () => {
      vivant = false;
    };
  }, [summary.id, essai, toRead]);

  /** Ce qu'on a lu de la substance : sa fiche, son résumé, ou rien encore quand on n'en tient que la référence. */
  const lue: Substance | null = detail ?? (isRead(summary) ? summary : null);
  const s: Partial<Substance> & SubstanceRef = lue ?? summary;
  const nom = s.labels[lang] || s.labels.fr;
  const picto = pictogramFor(s);
  const feuille = detail?.sheet;
  // Les distances sont des chiffres qu'on recopie : écrits à la façon de la langue.
  const nombre = (v: number) => f.n(v, { maximumFractionDigits: 2 });
  const distances = Boolean(s.small && s.large);
  /** L'état des distances, dit une fois : c'est lui qui décide de ce qu'un panache tracera. Rien tant qu'on ne l'a pas lu. */
  const etat: { tone: Tone; label: string } | null = !lue ? null : !distances ? { tone: "gray", label: c.erg_none } : s.ergVerified ? { tone: "green", label: c.erg_ok } : { tone: "amber", label: c.erg_check };
  const classe = s.hazardClass ? adrClassName(s.hazardClass, c.adr) : undefined;
  // Le panache se trace au simulateur, à qui l'ouvre ; depuis le simulateur, la fiche n'y renvoie pas.
  const trace = !inPlume && opens(HREF.simNrbc) ? plumeHref(s.id) : null;

  const groupes: { titre: string; rubriques: [string, string | undefined][] }[] = feuille
    ? [
        { titre: c.grp_first, rubriques: [[t.cl_isolation_advice, feuille.isolationAdvice], [t.cl_ppe, feuille.ppe], [t.cl_first_aid, feuille.firstAid]] },
        { titre: c.grp_hazards, rubriques: [[t.cl_health, feuille.health], [t.cl_fire, feuille.fire], [t.cl_reactivity, feuille.reactivity], [t.cl_special, feuille.specialHazards]] },
        { titre: c.grp_response, rubriques: [[t.cl_fire_fight, feuille.fireFighting], [t.cl_non_fire, feuille.nonFireResponse]] },
        { titre: c.grp_identify, rubriques: [[t.cl_appearance, feuille.appearance], [t.cl_behaviour, feuille.behaviour]] },
      ]
    : [];

  return (
    <RecordModal
      title={nom}
      eyebrow={eyebrow ?? m.fenetres.eb.substance}
      onClose={onClose}
      summary={
        // L'essentiel, à droite sur un écran large. Sur un écran étroit la colonne passe sous la fiche :
        // les numéros de la citerne se lisent alors en tête, et cette carte s'efface.
        <div className="max-lg:hidden">
          <ComposerSummary
            code={s.un ? `UN ${s.un}` : undefined}
            marks={etat && <Pill tone={etat.tone} label={etat.label} size="sm" />}
            title={
              <span className="flex items-center gap-2.5">
                <HazardIcon kind={picto} size={36} label={hazardLabel(picto, t)} className="shrink-0" />
                <span className="min-w-0">{nom}</span>
              </span>
            }
            facts={[
              ...(s.cas ? [{ label: t.cl_cas, value: <bdi dir="ltr">{s.cas}</bdi> }] : []),
              { label: t.cl_guide, value: <bdi dir="ltr">{s.ergGuide}</bdi> },
              ...(s.hazardClass ? [{ label: c.adr_class, value: classe ? `${s.hazardClass} · ${classe}` : s.hazardClass }] : []),
              ...(lue ? [{ label: c.plume_with, value: distances ? c.plume_erg : c.plume_atp }] : []),
            ]}
          />
        </div>
      }
      actions={trace && <RecordAction tone="main" icon={UI_ICONS.nrbc} label={c.trace} href={trace} />}
    >
      {/* --- identité : ce qui est lu sur la citerne (écran étroit) -------- */}
      <section aria-label={c.ident} className="flex flex-col gap-3 lg:hidden">
        <div className="flex items-start gap-4">
          <HazardIcon kind={picto} size={56} label={hazardLabel(picto, t)} className="shrink-0" />
          <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-5 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-8">
            {/* Le numéro ONU disparaît avec sa valeur : sept fiches CAMEO sur
                dix n'en ont pas — toutes ne sont pas des marchandises
                réglementées au transport. Une étiquette vide se lirait comme
                une donnée perdue, et non comme une absence. */}
            {s.un && <Ident label={t.cl_un} value={s.un} />}
            {s.cas && <Ident label={t.cl_cas} value={s.cas} />}
            <Ident label={t.cl_guide} value={s.ergGuide} />
            {s.hazardClass && <Ident label={c.adr_class} value={s.hazardClass} sub={classe} />}
            {/* L'ÉTAT PHYSIQUE N'EST PAS AFFICHÉ, ET C'EST DÉLIBÉRÉ. L'extraction
                des fiches CAMEO (lot N-3d) inscrit `state: "liquid"` en dur
                pour les 5 336 entrées, faute de colonne fiable dans la base —
                et cette valeur écrase la nôtre à la fusion : le chlore, gaz
                dans notre source, ressort « liquide ». Le champ est un
                remplissage, pas une détermination. L'afficher reviendrait à
                affirmer un état jamais établi, ce qui change la façon dont un
                intervenant se représente le danger. Il ne pilote aucune
                logique : le taire ne coûte rien, l'affirmer coûterait cher. */}
          </dl>
        </div>
      </section>

      {/* Synonymes : c'est souvent sous l'un d'eux que la matière est
          nommée par l'exploitant du site, pas sous son nom réglementaire. */}
      {s.synonyms && s.synonyms.length > 0 && (
        <p className="text-[13px] leading-snug text-fg-2">
          <span className="font-semibold text-fg">{t.cl_synonyms} </span>
          <bdi>{s.synonyms.slice(0, 8).join(" · ")}</bdi>
        </p>
      )}

      {/* --- distances ERG : la seule partie qui décide d'un périmètre ---- */}
      {s.small && s.large ? (
        <RecordSection title={t.cl_erg_table} side={s.ergVerified ? t.cl_erg_verified : undefined}>
          {/* La provenance des distances est collée AUX chiffres, pas reléguée
              en bas de fiche : ce sont eux qu'on recopie sur le terrain. */}
          {!s.ergVerified && <Note tone="amber">{t.cl_erg_unverified}</Note>}
          <div className="grid gap-3">
            {(
              [
                [t.cl_spill_small, c.spill_small_hint, s.small],
                [t.cl_spill_large, c.spill_large_hint, s.large],
              ] as const
            ).map(([titre, precision, d]) => (
              <div key={titre} className="rounded-xl border border-line bg-surface-2 p-3.5">
                <h4 className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px] font-semibold text-fg">
                  {titre}
                  <span className="text-xs font-normal text-fg-2">{precision}</span>
                </h4>
                <dl className="mt-3 grid grid-cols-3 gap-3">
                  <Distance icon={UI_ICONS.target} label={t.cl_isolation} value={nombre(d.isolationM)} unit={c.unit_m} />
                  <Distance icon={UI_ICONS.sun} label={t.cl_protect_day} value={nombre(d.protectDayKm)} unit={c.unit_km} />
                  <Distance icon={UI_ICONS.moon} label={t.cl_protect_night} value={nombre(d.protectNightKm)} unit={c.unit_km} />
                </dl>
              </div>
            ))}
          </div>
        </RecordSection>
      ) : (
        // L'absence de distances est DITE. Une fiche muette sur ce point se
        // lirait comme une fiche sans danger particulier. Tant qu'on ne tient
        // que la référence d'un panache, on ne dit rien : la fiche arrive.
        lue && <Note tone="neutral">{t.cl_erg_missing_long}</Note>
      )}

      {/* --- corps de fiche ---------------------------------------------- */}
      {echec ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-500/40 bg-danger-500/10 px-3 py-2.5">
          <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-[13px] font-medium leading-snug text-fg">
            <Icon path={UI_ICONS.alert} size={15} className="mt-px shrink-0 text-red-700 dark:text-danger-400" />
            {t.cl_sheet_failed}
          </p>
          <button type="button" className="btn-secondaire px-3 py-1.5 text-[13px] max-lg:min-h-[44px]" onClick={() => setEssai((n) => n + 1)}>
            <Icon path={UI_ICONS.refresh} size={14} />
            {c.retry}
          </button>
        </div>
      ) : !detail ? (
        // Squelette plutôt qu'un tourniquet : la place de la fiche est déjà
        // réservée, la boîte ne saute pas quand elle arrive.
        <div className="grid gap-2.5" aria-busy="true" aria-label={c.sheet_loading}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-surface-3 motion-reduce:animate-none" />
          ))}
        </div>
      ) : !feuille ? (
        <Note tone="neutral">{t.cl_sheet_none}</Note>
      ) : (
        <>
          {!detail.sheetVerified && <Note tone="amber">{t.cl_sheet_unverified}</Note>}

          {/* Propriétés physiques : peu nombreuses, très denses, elles
              méritent leur propre bande plutôt que d'être noyées en prose. */}
          {(feuille.vaporDensity !== undefined ||
            feuille.boilingPointC !== undefined ||
            feuille.idlhPpm !== undefined ||
            feuille.flashPointC !== undefined) && (
            <RecordSection title={c.key_figures}>
              <dl className="grid grid-cols-2 gap-2.5">
                {feuille.vaporDensity !== undefined && (
                  // Ce seul chiffre décide du sens d'évacuation : il est traduit
                  // en conduite, pas laissé en nombre nu.
                  <Propriete
                    label={t.cl_vapor}
                    value={nombre(feuille.vaporDensity)}
                    note={feuille.vaporDensity > 1 ? t.cl_heavier : t.cl_lighter}
                    alerte={feuille.vaporDensity > 1}
                  />
                )}
                {feuille.idlhPpm !== undefined && <Propriete label={t.cl_idlh} value={`${nombre(feuille.idlhPpm)}\u00a0ppm`} alerte />}
                {feuille.boilingPointC !== undefined && <Propriete label={t.cl_boiling} value={`${nombre(feuille.boilingPointC)}\u00a0°C`} />}
                {feuille.flashPointC !== undefined && <Propriete label={t.cl_flash} value={`${nombre(feuille.flashPointC)}\u00a0°C`} />}
              </dl>
            </RecordSection>
          )}

          {groupes.map((g) => {
            const rubriques = g.rubriques.filter((r): r is [string, string] => Boolean(r[1]));
            if (rubriques.length === 0) return null;
            return (
              <RecordSection key={g.titre} title={g.titre}>
                <div className="grid gap-2.5">
                  {rubriques.map(([label, value]) => (
                    <Rubrique key={label} label={label} value={value} />
                  ))}
                </div>
              </RecordSection>
            );
          })}
        </>
      )}
    </RecordModal>
  );
}
