"use client";

// ============================================================================
// Affecteur · Hospinet
// ----------------------------------------------------------------------------
// Flux linéaire (saisie → classement → justification) :
//   1. point d'évacuation [lng, lat] et libellé libre
//   2. nombre de victimes
//   3. services médicaux requis (référentiel ARGOS_WARD_REFERENCE ; par défaut
//      réanimation, urgences, chirurgie, pédiatrie)
//   4. options avancées : rayon et hôpitaux de campagne
// Sorties : les trois premiers en cartes, le classement complet en table, et la
// justification du modèle local — ou son équivalent calculé s'il ne répond pas.
// ============================================================================

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { hospId, hospitalTypeLabel } from "@/lib/hospitals";
import { useArgos, useDict, useModules } from "@/lib/store";
import { useHospitalWards } from "@/lib/useHospitalWards";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Table, TD, TR } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import type { HospitalServiceKey } from "@/lib/types";
import { useServiceName } from "@/lib/useServiceName";
import { ARGOS_WARD_REFERENCE } from "@/lib/types";
import {
  fallbackJustification,
  justifyTop3,
  rankHospitals,
  type AffecteurNeed,
  type AffecteurResult,
  type AffecteurRow,
  type JustificationWording,
} from "@/lib/ai/llmHospinetAffecteur";
import { FIELD, HINT, LABEL, LOAD_FILL, LOAD_TEXT, choiceCls } from "@/components/responsibility/Shared";
import { fmtInt, fmtPct, occLevel } from "@/components/health/parts/shared";
import { OfflineNote } from "@/components/health/parts/OfflineNote";

const TOP_DEFAULT: HospitalServiceKey[] = ["rea", "urgences", "chirurgie", "pediatrie"];

/** Bloc de saisie ou de résultat, posé sur le fond de la fenêtre. */
function Block({ title, subtitle, actions, children }: { title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-2 p-4">
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-fg-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** Rang : le premier porte l'accent, les suivants restent neutres. */
function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={`inline-flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-bold tabular-nums ${
        rank === 1 ? "bg-accent-fill text-accent-on" : "bg-surface-3 text-fg-2"
      }`}
    >
      {rank}
    </span>
  );
}

function CoordInput(props: {
  ll: [number, number] | null;
  onChange: (v: [number, number] | null) => void;
  preset: { label: string; ll: [number, number] }[];
}) {
  const m = useModules();
  const { ll, onChange, preset } = props;
  const [lng, lat] = ll ?? [NaN, NaN];
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className={LABEL}>{m.hospinet.lng}</span>
          <input
            type="number"
            step="0.0001"
            inputMode="decimal"
            placeholder="-8.0123"
            className={`${FIELD} tabular-nums`}
            value={isFinite(lng) ? lng : ""}
            onChange={(e) => {
              const v = e.target.value === "" ? NaN : Number(e.target.value);
              const out: [number, number] = [isFinite(v) ? v : 0, isFinite(lat) ? lat : 0];
              onChange(isFinite(v) || isFinite(lat) ? out : null);
            }}
          />
        </label>
        <label className="block">
          <span className={LABEL}>{m.hospinet.lat}</span>
          <input
            type="number"
            step="0.0001"
            inputMode="decimal"
            placeholder="31.6286"
            className={`${FIELD} tabular-nums`}
            value={isFinite(lat) ? lat : ""}
            onChange={(e) => {
              const v = e.target.value === "" ? NaN : Number(e.target.value);
              const out: [number, number] = [isFinite(lng) ? lng : 0, isFinite(v) ? v : 0];
              onChange(isFinite(v) || isFinite(lng) ? out : null);
            }}
          />
        </label>
      </div>
      {preset.length > 0 && (
        <div role="group" aria-label={m.sante.af_presets} className="flex flex-wrap gap-1.5">
          {preset.map((p) => {
            const on = !!ll && ll[0] === p.ll[0] && ll[1] === p.ll[1];
            return (
              <button key={p.label} type="button" aria-pressed={on} onClick={() => onChange([p.ll[0], p.ll[1]])} className={choiceCls(on)}>
                <span dir="auto">{p.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Décomposition du score. Une seule teinte, neutre : ce sont trois composantes
 * d'une note, pas trois états — le rouge et le vert restent à l'occupation.
 */
function ScoreBars({ row }: { row: AffecteurRow }) {
  const s = useModules().sante;
  const bars: [string, number][] = [
    [s.af_score_travel, row.breakdown.travel],
    [s.af_score_capacity, row.breakdown.capacity],
    [s.af_score_service, row.breakdown.service],
  ];
  return (
    <dl className="flex flex-col gap-1.5">
      {bars.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[4.5rem_minmax(0,1fr)_1.75rem] items-center gap-2 text-xs">
          <dt className="truncate text-fg-2">{k}</dt>
          <dd className="contents">
            <span className="block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
              <span className="block h-full rounded-full bg-blue-500" style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
            </span>
            <span className="text-end font-semibold tabular-nums text-fg">{Math.round(v)}</span>
          </dd>
        </div>
      ))}
      {row.breakdown.bonus > 0 && (
        <div className="text-xs font-medium text-blue-700 dark:text-blue-400">
          <dt className="sr-only">{s.af_score_bonus}</dt>
          <dd>{tpl(s.af_bonus_fleet, { n: row.breakdown.bonus })}</dd>
        </div>
      )}
    </dl>
  );
}

/* ---------------- Composant principal ---------------- */

export function HospinetAffecteurIA() {
  const t = useDict();
  const m = useModules();
  const s = m.sante;
  const { n: nf, pct } = useFormat();
  // Gabarits et formateurs de la justification calculée, dans la langue de l'écran.
  const wording = useMemo<JustificationWording>(() => ({ t: s.af_just, n: nf, pct }), [s, nf, pct]);
  const hospitals = useArgos((st) => st.hospitals);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const setSelHosp = useArgos((st) => st.setSelHosp);
  // Lits par service : services déclarés des établissements (`/hospitals/:id/wards`).
  const wardsByHosp = useHospitalWards();

  // ----- entrées -----
  const [originLabel, setOriginLabel] = useState("");
  // Point par défaut : Marrakech (Al Haouz, zone sismique historique).
  const [originLL, setOriginLL] = useState<[number, number] | null>([-8.0123, 31.6286]);
  const [victims, setVictims] = useState(36);
  const [services, setServices] = useState<HospitalServiceKey[]>(() => TOP_DEFAULT.slice());
  const [radius, setRadius] = useState(120);
  const [includeField, setIncludeField] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // ----- sorties -----
  const [result, setResult] = useState<AffecteurResult | null>(null);
  const [ranking, setRanking] = useState(false);
  const [justifying, setJustifying] = useState(false);
  const [justification, setJustification] = useState<string | undefined>(undefined);
  const [justFallback, setJustFallback] = useState(false);
  const [justError, setJustError] = useState<string | undefined>(undefined);

  // Quelques villes du référentiel, pour poser le point sans saisir de coordonnées.
  const coordPresets = useMemo(() => {
    const arr: { label: string; ll: [number, number] }[] = [];
    const seen = new Set<string>();
    for (const h of hospitals) {
      const k = `${h.ville}${h.region ? "·" + h.region : ""}`;
      if (!h.ville || seen.has(k)) continue;
      seen.add(k);
      arr.push({ label: h.ville, ll: h.ll });
      if (arr.length >= 8) break;
    }
    return arr;
  }, [hospitals]);

  function toggleService(key: HospitalServiceKey) {
    setServices((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  function hasValidCoord(): boolean {
    if (!originLL) return false;
    return isFinite(originLL[0]) && isFinite(originLL[1]);
  }

  // Classement automatique au chargement, refait quand les services déclarés arrivent.
  useEffect(() => {
    if (!hasValidCoord() || !hospitals.length) return;
    const need: AffecteurNeed = {
      ll: originLL,
      label: originLabel || undefined,
      victims,
      services: services.length ? services : TOP_DEFAULT,
      radiusKm: radius,
      includeFieldHosps: includeField,
    };
    setResult(rankHospitals(need, hospitals, fieldHosps, wardsByHosp));
    setJustification(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wardsByHosp]);

  async function run() {
    if (!hasValidCoord()) return;
    const need: AffecteurNeed = {
      ll: originLL,
      label: originLabel || undefined,
      victims: Math.max(0, victims | 0),
      services: services.length ? services : TOP_DEFAULT,
      radiusKm: radius,
      includeFieldHosps: includeField,
    };
    setRanking(true);
    setJustification(undefined);
    setJustFallback(false);
    setJustError(undefined);
    try {
      const res = rankHospitals(need, hospitals, fieldHosps, wardsByHosp);
      setResult(res);
    } finally {
      setRanking(false);
    }
  }

  async function runJustify() {
    if (!result) return;
    const need: AffecteurNeed = {
      ll: originLL,
      label: originLabel || undefined,
      victims: Math.max(0, victims | 0),
      services: services.length ? services : TOP_DEFAULT,
      radiusKm: radius,
      includeFieldHosps: includeField,
    };
    setJustifying(true);
    try {
      const res = await justifyTop3(need, result, wording);
      setJustification(res.text);
      setJustFallback(res.fallback);
      setJustError(res.llmError);
    } finally {
      setJustifying(false);
    }
  }

  const validCoord = hasValidCoord();
  const top3 = result ? result.rows.slice(0, 3) : [];
  const listed = result ? result.rows.slice(0, Math.min(12, result.rows.length)) : [];
  const openRecord = (r: AffecteurRow) => setSelHosp(hospId(r.hospital));
  // Un hôpital de campagne n'a pas de ville : on le dit par sa nature.
  const whereOf = (r: AffecteurRow) => ("ville" in r.hospital && r.hospital.ville ? r.hospital.ville : m.hospinet.field_hospital);
  // Type d'un établissement fixe : saisi librement, ou sa catégorie dans la langue de l'écran.
  const typeOf = (r: AffecteurRow) => (r.field || !("ville" in r.hospital) ? m.hospinet.field_short : hospitalTypeLabel(r.hospital, s));
  const km = (v: number) => tpl(s.af_km_n, { n: nf(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
  const serviceName = useServiceName();
  const svcLabel = (k: HospitalServiceKey) => serviceName(ARGOS_WARD_REFERENCE.find((r) => r.key === k)?.label ?? String(k));

  return (
    <div className="flex flex-col gap-4">
      {/* --- objet de l'outil et action principale --- */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="min-w-0 flex-1 basis-64 text-[13px] leading-relaxed text-fg-2">{t.af_subtitle}</p>
        <button type="button" onClick={run} disabled={!validCoord || ranking} className="btn-primaire text-sm max-sm:w-full">
          <Icon path={ranking ? UI_ICONS.loading : UI_ICONS.shuffle} size={15} strokeWidth={2} className={ranking ? "animate-spin motion-reduce:animate-none" : ""} />
          {ranking ? t.af_running : t.af_run}
        </button>
      </div>

      {/* --- saisie : point d'évacuation à gauche, services requis à droite --- */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" role="group" aria-label={s.af_setup}>
        <Block title={t.af_origin} subtitle={m.hospinet.coords_free}>
          <label className="block">
            <span className={LABEL}>{m.hospinet.place_label}</span>
            <input className={FIELD} placeholder={m.hospinet.place_ex} value={originLabel} onChange={(e) => setOriginLabel(e.target.value)} />
          </label>

          <div>
            <CoordInput ll={originLL} onChange={setOriginLL} preset={coordPresets} />
            <p className={`${HINT} tabular-nums`}>
              {originLL && validCoord ? `[ ${originLL[0].toFixed(4)} , ${originLL[1].toFixed(4)} ]` : m.hospinet.hint_lnglat}
            </p>
          </div>

          <label className="block">
            <span className="mb-1 flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-fg-2">{t.af_victims}</span>
              {/* Le curseur annonce déjà sa valeur : répétée dans son nom, elle serait lue deux fois. */}
              <span className="text-sm font-semibold tabular-nums text-fg" aria-hidden="true">{fmtInt(Math.max(0, victims | 0))}</span>
            </span>
            <input
              type="range"
              min={1}
              max={500}
              step={1}
              value={victims}
              onChange={(e) => setVictims(Number(e.target.value))}
              className="h-6 w-full accent-[rgb(var(--accent-fill))]"
            />
            <span className="flex justify-between text-[11px] tabular-nums text-fg-3" aria-hidden="true">
              <span>1</span>
              <span>500</span>
            </span>
          </label>

          <div className="border-t border-line pt-3">
            <button
              type="button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((v) => !v)}
              className="cible-tactile flex w-full items-center justify-between gap-2 text-[13px] font-medium text-fg-2 transition-colors hover:text-fg"
            >
              <span className="flex items-center gap-2">
                <Icon path={UI_ICONS.sliders} size={14} /> {t.af_advanced}
              </span>
              <Icon path={UI_ICONS.chevronDown} size={14} className={`transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
            </button>
            {showAdvanced && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={LABEL}>
                    {t.af_radius} · km
                  </span>
                  <input type="number" min={0} inputMode="numeric" className={`${FIELD} tabular-nums`} value={radius} onChange={(e) => setRadius(Math.max(0, Number(e.target.value) | 0))} />
                  <span className={`${HINT} block`}>{m.hospinet.zero_no_limit}</span>
                </label>
                <label className="cible-tactile flex items-center gap-2.5 self-start rounded-lg border border-line bg-surface px-3 py-2 sm:mt-5">
                  <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent-fill))]" checked={includeField} onChange={(e) => setIncludeField(e.target.checked)} />
                  <span className="text-[13px] font-medium text-fg">{t.af_field}</span>
                </label>
              </div>
            )}
          </div>
        </Block>

        <Block
          title={t.af_services}
          actions={
            <>
              <button type="button" onClick={() => setServices(TOP_DEFAULT.slice())} className="btn-discret cible-tactile px-2.5 py-1 text-xs">
                {m.hospinet.reset}
              </button>
              <button type="button" onClick={() => setServices([])} className="btn-discret cible-tactile px-2.5 py-1 text-xs">
                {m.hospinet.none}
              </button>
            </>
          }
        >
          <div role="group" aria-label={t.af_services} className="flex flex-wrap gap-1.5">
            {ARGOS_WARD_REFERENCE.map((r) => {
              const on = services.includes(r.key);
              return (
                <button key={String(r.key)} type="button" aria-pressed={on} onClick={() => toggleService(r.key)} className={choiceCls(on)}>
                  {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.5} />}
                  {serviceName(r.label)}
                </button>
              );
            })}
          </div>
          <p className={HINT} aria-live="polite">
            {services.length === 0 ? m.hospinet.no_ward_selected : `${tpl(s.af_required_line, { n: services.length })} · ${services.map(svcLabel).join(" · ")}`}
          </p>
        </Block>
      </div>

      {/* ---------------- sorties ---------------- */}
      {result && (
        <>
          <section className="flex flex-col gap-3">
            <header className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
              <div className="min-w-0">
                <h3 className="surtitre">{t.af_rank_top3}</h3>
                <p className="mt-0.5 text-xs text-fg-2" aria-live="polite">
                  {result.rows.length > 0
                    ? tpl(m.hospinet.ranked_line, { n: result.rows.length, r: radius ? tpl(m.hospinet.radius_km, { r: radius }) : m.hospinet.no_radius })
                    : t.af_empty}
                </p>
              </div>
              <button type="button" onClick={runJustify} disabled={result.empty || justifying} className="btn-secondaire text-[13px]">
                <Icon path={justifying ? UI_ICONS.loading : UI_ICONS.edit} size={14} className={justifying ? "animate-spin motion-reduce:animate-none" : ""} />
                {justifying ? t.af_justifying : t.af_justify}
              </button>
            </header>

            {result.empty ? (
              <EmptyState label={t.af_empty}>
                <span className="mt-1 block">{m.hospinet.widen_hint}</span>
              </EmptyState>
            ) : (
              <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {top3.map((r) => (
                  <TopRankCard key={hospId(r.hospital)} row={r} where={whereOf(r)} type={typeOf(r)} km={km(r.km)} onOpen={r.field ? undefined : () => openRecord(r)} />
                ))}
              </ol>
            )}
          </section>

          {/* Justification : le texte du modèle local, ou son équivalent calculé. */}
          {(justification || justFallback || justError) && (
            <Block title={m.hospinet.justification}>
              {(justFallback || justError) && <OfflineNote title={t.af_fallback} detail={justError} />}
              <p dir="auto" className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-fg [text-align:match-parent]">
                {justification ?? fallbackJustification({ ll: originLL, label: originLabel, victims, services, radiusKm: radius, includeFieldHosps: includeField }, result, wording)}
              </p>
            </Block>
          )}

          {/* Classement complet : au-delà des trois premiers seulement, sinon il les répète. */}
          {listed.length > 3 && (
            <section className="flex flex-col gap-2">
              <header>
                <h3 className="surtitre">{t.af_rank_all}</h3>
                <p className="mt-0.5 text-xs text-fg-2">{tpl(s.af_ranks_line, { n: listed.length, total: result.rows.length })}</p>
              </header>
              <Table caption={t.af_rank_all} headers={[s.af_col_rank, s.af_col_facility, <Num key="sc">{t.af_score}</Num>, <Num key="eta">{s.af_delay}</Num>, <Num key="km">{t.af_km}</Num>, <Num key="occ">{t.af_occ}</Num>, <Num key="free">{t.af_free}</Num>, <Num key="svc">{t.af_svc}</Num>]}>
                {listed.map((r) => {
                  const level = occLevel(r.pctOcc);
                  return (
                    <tr key={hospId(r.hospital)} className={TR}>
                      <td className={TD}>
                        <RankBadge rank={r.rank} />
                      </td>
                      <td className={`${TD} min-w-[14rem]`}>
                        <div className="flex min-w-0 items-center gap-2">
                          <Icon path={r.field ? UI_ICONS.tent : UI_ICONS.hospitals} size={14} className="shrink-0 text-fg-3" />
                          <div className="min-w-0">
                            {r.field ? (
                              <span dir="auto" className="block truncate font-medium text-fg [text-align:match-parent]">{r.hospital.nom}</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openRecord(r)}
                                title={tpl(s.af_open_record, { nom: r.hospital.nom })}
                                className="block max-w-full truncate text-start font-medium text-fg underline-offset-2 hover:text-accent hover:underline"
                              >
                                <span dir="auto">{r.hospital.nom}</span>
                              </button>
                            )}
                            <span dir="auto" className="block truncate text-xs text-fg-3 [text-align:match-parent]">
                              {whereOf(r)} · {typeOf(r)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className={`${TD} text-end font-semibold tabular-nums text-fg`}>{nf(r.score)}</td>
                      <td className={`${TD} whitespace-nowrap text-end tabular-nums text-fg-2`}>{tpl(s.af_min, { n: nf(r.etaMin) })}</td>
                      <td className={`${TD} whitespace-nowrap text-end tabular-nums text-fg-2`}>{km(r.km)}</td>
                      <td className={`${TD} text-end`}>
                        <span className="inline-flex items-center justify-end gap-2">
                          <span className="block h-1.5 w-12 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
                            <span className={`block h-full rounded-full ${LOAD_FILL[level]}`} style={{ width: `${Math.min(100, r.pctOcc)}%` }} />
                          </span>
                          <span className={`min-w-[2.5rem] whitespace-nowrap text-xs font-semibold tabular-nums ${LOAD_TEXT[level]}`}>{fmtPct(r.pctOcc)}</span>
                        </span>
                      </td>
                      <td className={`${TD} text-end font-semibold tabular-nums text-fg`}>{fmtInt(r.estimatedFreeBeds)}</td>
                      <td className={`${TD} text-end tabular-nums text-fg-2`}>
                        {tpl(s.ratio, { n: nf(r.svcMatch[0]), total: nf(r.svcMatch[1]) })}
                      </td>
                    </tr>
                  );
                })}
              </Table>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** En-tête de colonne chiffrée : aligné à la fin, comme ses valeurs. */
function Num({ children }: { children: ReactNode }) {
  return <span className="block text-end">{children}</span>;
}

/* ---------------- Carte d'un des trois premiers ---------------- */

function TopRankCard({ row, where, type, km, onOpen }: { row: AffecteurRow; where: string; type: string; km: string; onOpen?: () => void }) {
  const t = useDict();
  const s = useModules().sante;
  const { n: nf } = useFormat();
  const h = row.hospital;
  const level = occLevel(row.pctOcc);
  return (
    <li className={`carte relative flex flex-col gap-3 p-4 ${onOpen ? "transition-[border-color,box-shadow] duration-150 focus-within:border-sec/50 hover:border-sec/50 hover:shadow-raised" : ""}`}>
      <div className="flex items-start gap-3">
        <RankBadge rank={row.rank} />
        <div className="min-w-0 flex-1">
          <h4 dir="auto" className="break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">
            {onOpen ? (
              // Le titre porte l'action et couvre la carte : une seule cible.
              <button
                type="button"
                onClick={onOpen}
                title={tpl(s.af_open_record, { nom: h.nom })}
                className="text-start outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]"
              >
                {h.nom}
              </button>
            ) : (
              h.nom
            )}
          </h4>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-fg-2">
            <Icon path={row.field ? UI_ICONS.tent : UI_ICONS.hospitals} size={13} className="shrink-0 text-fg-3" />
            <span dir="auto" className="truncate">
              {where} · {type}
            </span>
          </p>
        </div>
        <p className="shrink-0 text-end">
          <span className="block text-[11px] font-medium uppercase tracking-wide text-fg-3">{t.af_score}</span>
          <span className="block text-2xl font-semibold leading-none tabular-nums text-fg">{nf(row.score)}</span>
        </p>
      </div>

      {/* Deux colonnes, libellé et valeur sur la même ligne : à quatre de front,
          « Occupation » ne tenait plus dans sa case. */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-surface-2 px-3 py-2.5">
        <Fact label={s.af_delay} value={tpl(s.af_min, { n: nf(row.etaMin) })} sub={km} />
        <Fact label={s.af_occ_short} value={fmtPct(row.pctOcc)} tint={LOAD_TEXT[level]} />
        <Fact label={s.af_free_short} value={fmtInt(row.estimatedFreeBeds)} sub={s.af_estimated} />
        <Fact label={s.af_svc_short} value={tpl(s.ratio, { n: nf(row.svcMatch[0]), total: nf(row.svcMatch[1]) })} />
      </dl>

      <ScoreBars row={row} />

      {/* Services requis : présents (avec leurs lits libres) ou absents. */}
      {row.svcDetail.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 border-t border-line pt-3">
          {row.svcDetail.map((d) => (
            <li
              key={String(d.key)}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                d.present ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-surface-3 text-fg-2"
              }`}
            >
              <Icon path={d.present ? UI_ICONS.check : UI_ICONS.close} size={11} strokeWidth={2.5} />
              <span className="sr-only">{labelValue(t, d.present ? s.af_svc_present : s.af_svc_absent, "")}</span>
              <span dir="auto">{d.name.split(" / ")[0]}</span>
              {d.present ? <span className="tabular-nums"> · {nf(d.free)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Fact({ label, value, sub, tint = "text-fg" }: { label: string; value: string; sub?: string; tint?: string }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2 text-xs">
      <dt className="shrink-0 text-fg-3">{label}</dt>
      <dd className="min-w-0 truncate text-end">
        <span className={`text-[13px] font-semibold tabular-nums ${tint}`}>{value}</span>
        {sub && <span className="tabular-nums text-fg-3"> · {sub}</span>}
      </dd>
    </div>
  );
}
