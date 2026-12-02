"use client";

import { useMemo, type ReactNode } from "react";
import { useDict, useModules } from "@/lib/store";
import { Panel } from "@/components/ui/Panel";
import { DISPOS, ETAT_FOND, ETAT_TEXTE, ETAT_TRAIT, etatSaturation, useNombre, type Etat } from "@/components/opsnet/OpsnetParts";
import type { Shelter } from "@/lib/data/modules";
import type { Unit } from "@/lib/types";
import { DISPO_FILL, dispoLabel } from "@/lib/helpers";
import { labelValue } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";

// ============================================================================
// OPSnet — graphes des unités et des abris
//
// SVG et barres en ligne, aucune dépendance (MASTER_PLAN §4.3), même parti que
// le panneau Hospinet. Ce ne sont PAS les graphes d'Hospinet renommés : un
// hôpital se lit par son taux d'occupation, une unité par sa disponibilité et
// un abri par sa saturation ET son approvisionnement — trois grandeurs qui ne
// se ramènent pas l'une à l'autre.
//
// La couleur ne porte jamais seule : chaque valeur est aussi écrite.
// ============================================================================

/** Teinte du chiffre selon la saturation — seuils communs à tout l'écran. */
export function satTint(pct: number): string {
  return ETAT_TEXTE[etatSaturation(pct)];
}

/** Ligne d'un classement : nom, barre, pourcentage. */
function Barre({ nom, pct, etat, chiffre }: { nom: string; pct: number; etat: Etat; chiffre?: string }) {
  const { pct: pourcent } = useFormat();
  return (
    <li className="flex items-center gap-2.5">
      {/* `dir="auto"` : un nom français affiché en arabe est coupé à sa FIN, pas à
          son début ; `match-parent` le laisse aligné du côté où la ligne commence. */}
      <span dir="auto" className="w-[44%] shrink-0 truncate text-xs text-fg-2 [text-align:match-parent]" title={nom}>
        {nom}
      </span>
      <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <span className={`absolute inset-y-0 start-0 rounded-full ${ETAT_FOND[etat]}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </span>
      <span className={`w-10 shrink-0 text-end text-xs font-semibold tabular-nums ${chiffre ?? "text-fg"}`}>{pourcent(pct)}</span>
    </li>
  );
}

/** Phrase d'un panneau sans donnée. */
function Rien({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-snug text-fg-3">{children}</p>;
}

// ---------------------------------------------------------------------------
// 1 · Anneau — une proportion, écrite au centre avec son état
// ---------------------------------------------------------------------------

export function Anneau({
  pct,
  label,
  sous,
  taille = 124,
}: {
  pct: number;
  label: string;
  sous: string;
  taille?: number;
}) {
  const c = useModules().capacite;
  const { pct: pourcent } = useFormat();
  const r = taille / 2 - 10;
  const tour = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, pct));
  const etat = etatSaturation(v);
  return (
    <Panel title={label}>
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <div className="relative" style={{ width: taille, height: taille }}>
          <svg width={taille} height={taille} viewBox={`0 0 ${taille} ${taille}`} aria-hidden="true">
            <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" strokeWidth={9} className="stroke-surface-3" />
            <circle
              cx={taille / 2}
              cy={taille / 2}
              r={r}
              fill="none"
              strokeWidth={9}
              strokeLinecap="round"
              strokeDasharray={`${(tour * v) / 100} ${tour}`}
              transform={`rotate(-90 ${taille / 2} ${taille / 2})`}
              className={ETAT_TRAIT[etat]}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
            <span className="text-2xl font-semibold leading-none tabular-nums text-fg">{pourcent(Math.round(v))}</span>
            {/* L'état est écrit sous le chiffre : l'anneau seul ne se lit pas
                pour qui ne distingue pas le vert de l'ambre. */}
            <span className={`text-[11px] font-semibold ${ETAT_TEXTE[etat]}`}>{c.etat[etat]}</span>
          </div>
        </div>
        <p className="text-center text-xs leading-snug text-fg-2">{sous}</p>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 2 · Disponibilité des unités — barre empilée, chaque part chiffrée
// ---------------------------------------------------------------------------

export function DispoUnites({ units }: { units: Unit[] }) {
  const t = useDict();
  const n = useNombre();
  const parts = useMemo(
    () =>
      DISPOS.map((k) => {
        const de = units.filter((u) => u.dispo === k);
        return { k, n: de.length, eff: de.reduce((s, u) => s + u.eff, 0) };
      }),
    [units],
  );
  const total = Math.max(1, units.length);

  return (
    <Panel title={t.ops_availability}>
      {units.length === 0 ? (
        <Rien>{t.ops_no_units}</Rien>
      ) : (
        <>
          <div className="flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-surface-3" role="img" aria-label={parts.map((p) => labelValue(t, dispoLabel(p.k, t), n(p.n))).join(" · ")}>
            {parts.map((p) => (
              <div
                key={p.k}
                style={{ width: `${(100 * p.n) / total}%` }}
                className={`h-full transition-[width] duration-300 motion-reduce:transition-none ${DISPO_FILL[p.k]}`}
              />
            ))}
          </div>
          {/* La légende porte les CHIFFRES — unités et effectif : une bande
              colorée seule ne se compte pas, et dix sections de dix hommes ne
              valent pas une brigade de cent. */}
          <table className="mt-3 w-full text-xs">
            <caption className="sr-only">{t.ops_availability}</caption>
            <thead>
              <tr className="text-fg-3">
                <th scope="col" className="pb-1.5 text-start font-medium">{t.ops_status}</th>
                <th scope="col" className="pb-1.5 text-end font-medium">{t.ops_tab_units}</th>
                <th scope="col" className="pb-1.5 text-end font-medium">{t.ops_strength}</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={p.k} className="border-t border-line/60">
                  <th scope="row" className="py-1.5 text-start font-normal text-fg-2">
                    <span className="inline-flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${DISPO_FILL[p.k]}`} aria-hidden="true" />
                      {dispoLabel(p.k, t)}
                    </span>
                  </th>
                  <td className="py-1.5 text-end font-semibold tabular-nums text-fg">{n(p.n)}</td>
                  <td className="py-1.5 text-end tabular-nums text-fg-2">{n(p.eff)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 3 · Préparation des unités — barres horizontales triées
// ---------------------------------------------------------------------------

export function PreparationUnites({ units, max = 8 }: { units: Unit[]; max?: number }) {
  const t = useDict();
  const tri = useMemo(() => [...units].sort((a, b) => a.readiness - b.readiness).slice(0, max), [units, max]);

  return (
    <Panel title={t.ops_readiness_low}>
      {/* Les MOINS prêtes en tête : c'est là qu'une décision se prend. Trier par
          les meilleures ferait un tableau d'honneur, pas un outil. */}
      {tri.length === 0 ? (
        <Rien>{t.ops_no_units}</Rien>
      ) : (
        <ul className="flex flex-col gap-2">
          {tri.map((u) => (
            <Barre key={u.id} nom={u.nom} pct={u.readiness} etat={etatSaturation(100 - u.readiness)} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 4 · Saturation des abris — barres, les plus tendus en tête
// ---------------------------------------------------------------------------

export function SaturationAbris({ shelters, max = 8 }: { shelters: Shelter[]; max?: number }) {
  const t = useDict();
  const lignes = useMemo(
    () =>
      shelters
        .map((s) => ({ s, pct: Math.round((100 * s.occupants) / Math.max(1, s.capacity)) }))
        .sort((a, b) => b.pct - a.pct)
        .slice(0, max),
    [shelters, max],
  );

  return (
    <Panel title={t.ops_saturation}>
      {lignes.length === 0 ? (
        <Rien>{t.ops_no_shelters}</Rien>
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map(({ s, pct }) => (
            <Barre key={s.id} nom={s.nom} pct={pct} etat={etatSaturation(pct)} chiffre={satTint(pct)} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 5 · Approvisionnement — trois états, comptés
// ---------------------------------------------------------------------------

export function Approvisionnement({ shelters }: { shelters: Shelter[] }) {
  const t = useDict();
  const m = useModules();
  const nombre = useNombre();
  const n = useMemo(
    () => ({
      ok: shelters.filter((s) => s.supplies === "ok").length,
      low: shelters.filter((s) => s.supplies === "low").length,
      critical: shelters.filter((s) => s.supplies === "critical").length,
    }),
    [shelters],
  );
  const parts: { n: number; etat: Etat; label: string }[] = [
    { n: n.critical, etat: "critique", label: m.shelters.sup_critical },
    { n: n.low, etat: "tendu", label: m.shelters.sup_low },
    { n: n.ok, etat: "ok", label: m.shelters.sup_ok },
  ];

  return (
    <Panel title={t.ops_supplies_state}>
      {shelters.length === 0 ? (
        <Rien>{t.ops_no_shelters}</Rien>
      ) : (
        // Le CRITIQUE en tête, pas l'inverse : ce qui manque se lit d'abord.
        <ul className="flex flex-col">
          {parts.map((p) => (
            <li key={p.etat} className="flex items-center gap-2.5 border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${ETAT_FOND[p.etat]}`} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">{p.label}</span>
              <span className="text-base font-semibold tabular-nums text-fg">{nombre(p.n)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// 6 · Composition des hébergés — enfants / adultes / aînés
// ---------------------------------------------------------------------------

/**
 * Trois parts d'un même bleu, de la plus dense à la plus claire : la
 * composition n'est PAS un état, elle ne prend donc ni vert, ni ambre, ni rouge.
 */
const PARTS_AGE = ["bg-blue-500", "bg-blue-500/60", "bg-blue-500/30"];

export function Composition({ shelters }: { shelters: Shelter[] }) {
  const t = useDict();
  const { n: nombre, pct: pourcent } = useFormat();
  const n = useMemo(
    () =>
      shelters.reduce(
        (a, s) => ({ adults: a.adults + s.adults, children: a.children + s.children, elderly: a.elderly + s.elderly }),
        { adults: 0, children: 0, elderly: 0 },
      ),
    [shelters],
  );
  const total = n.adults + n.children + n.elderly;
  const parts = [
    { n: n.children, label: t.ops_children },
    { n: n.adults, label: t.ops_adults },
    { n: n.elderly, label: t.ops_elderly },
  ];

  return (
    <Panel title={t.ops_composition}>
      {total === 0 ? (
        // Un dénombrement absent est DIT : un graphe à zéro se lirait comme
        // « aucun enfant », alors qu'il signifie « pas encore recensé ».
        <Rien>{t.ops_no_census}</Rien>
      ) : (
        <>
          <div className="flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-surface-3" role="img" aria-label={parts.map((p) => labelValue(t, p.label, nombre(p.n))).join(" · ")}>
            {parts.map((p, i) => (
              <div key={p.label} style={{ width: `${(100 * p.n) / total}%` }} className={`h-full ${PARTS_AGE[i]}`} />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {parts.map((p, i) => (
              <li key={p.label} className="flex items-center gap-2 text-xs text-fg-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${PARTS_AGE[i]}`} aria-hidden="true" />
                {p.label}
                <span className="font-semibold tabular-nums text-fg">{nombre(p.n)}</span>
                <span className="tabular-nums text-fg-3">{pourcent(Math.round((100 * p.n) / total))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
