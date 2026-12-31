"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TR, TD, TD_STRONG } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Champ, ETAT_TEXTE, useNombre } from "@/components/opsnet/OpsnetParts";
import { rankShelters, rankUnits, type ShelterRow, type UnitRow } from "@/lib/ai/opsnetAffecteur";
import { useUnitsInPlace } from "@/lib/useUnitsInPlace";

// ============================================================================
// OPSnet — affecteur
//
// DEUX BESOINS, PAS UN. « Engager » et « héberger » ne se ramènent pas l'un à
// l'autre : on cherche des unités par trajet, effectif et préparation ; des
// abris par trajet, places libres et approvisionnement. Un onglet commun avec
// des colonnes différentes tromperait sur ce qui est comparé.
//
// LE CLASSEMENT EST CALCULÉ, PAS DEVINÉ. Le score vient d'une fonction pure
// (`lib/ai/opsnetAffecteur.ts`) dont les sous-scores sont AFFICHÉS : un
// classement qu'on ne peut pas contredire n'est pas un outil d'aide à la
// décision, c'est un oracle. Le chef doit pouvoir voir pourquoi le deuxième est
// deuxième, et décider autrement.
//
// LE CUMUL PLUTÔT QUE LE VAINQUEUR. On n'envoie pas « la meilleure unité », on
// envoie autant d'unités qu'il en faut. Le rang auquel le besoin est couvert
// est l'information utile.
// ============================================================================

const BLOC = "rounded-xl border border-line bg-surface-2 p-3 sm:p-4";
const LABEL = "mb-1 block text-xs font-medium text-fg-2";
const CHAMP = "input-champ w-full text-base md:text-sm";
const NOTE = "text-xs leading-snug text-fg-2";
/** Cellule chiffrée, alignée à la fin de ligne comme son en-tête. */
const TD_NB = `${TD} text-end text-[13px] tabular-nums text-fg-2`;
const TD_CUMUL = `${TD} text-end text-[13px] font-semibold tabular-nums text-fg`;

type Mode = "engage" | "heberge";

/** En-tête d'une colonne chiffrée. */
function Fin({ children }: { children: ReactNode }) {
  return <span className="block text-end">{children}</span>;
}

export function OpsnetAffecteurIA() {
  const t = useDict();
  const c = useModules().capacite;
  const units = useUnitsInPlace();
  const cities = useArgos((s) => s.cities);
  const shelters = useArgos((s) => s.catalog.shelters);
  const incidents = useArgos((s) => s.incidents);

  const [mode, setMode] = useState<Mode>("engage");
  const [lng, setLng] = useState("-8.24");
  const [lat, setLat] = useState("31.22");
  const [effectif, setEffectif] = useState(120);
  const [personnes, setPersonnes] = useState(250);
  const [rayon, setRayon] = useState(120);
  const [avecDeployees, setAvecDeployees] = useState(false);

  const ll = useMemo<[number, number]>(() => [Number(lng) || 0, Number(lat) || 0], [lng, lat]);
  const valide = Number.isFinite(Number(lng)) && Number.isFinite(Number(lat)) && lng.trim() !== "" && lat.trim() !== "";

  const rUnits = useMemo(
    () => (valide ? rankUnits({ ll, effectif, radiusKm: rayon, includeDeployed: avecDeployees }, units) : null),
    [valide, ll, effectif, rayon, avecDeployees, units],
  );
  const rShelters = useMemo(
    () => (valide ? rankShelters({ ll, personnes, radiusKm: rayon }, shelters, cities) : null),
    [valide, ll, personnes, rayon, shelters, cities],
  );

  /** Reprendre le point d'un incident en cours plutôt que le retaper. */
  const depuisIncident = (id: string) => {
    const inc = incidents.find((i) => i.id === id);
    if (!inc?.ll) return;
    setLng(String(inc.ll[0]));
    setLat(String(inc.ll[1]));
  };

  const modes: SegmentedOption<Mode>[] = [
    { value: "engage", label: t.ops_mode_engage },
    { value: "heberge", label: t.ops_mode_shelter },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* --- saisie du besoin --------------------------------------------- */}
      <section className={BLOC} aria-labelledby="ops-besoin-titre">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h3 id="ops-besoin-titre" className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Icon path={UI_ICONS.target} size={16} className="text-fg-3" />
            {c.opsnet.need}
          </h3>
          <Segmented options={modes} value={mode} onChange={setMode} label={t.ops_affect_title} className="ms-auto" />
        </div>

        <p className={`mb-3 max-w-3xl ${NOTE}`}>{mode === "engage" ? t.ops_affect_engage_help : t.ops_affect_shelter_help}</p>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div>
            <label className={LABEL} htmlFor="ops-lng">
              {t.wz_lng}
            </label>
            <input id="ops-lng" className={CHAMP + " font-mono"} value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" />
          </div>
          <div>
            <label className={LABEL} htmlFor="ops-lat">
              {t.wz_lat}
            </label>
            <input id="ops-lat" className={CHAMP + " font-mono"} value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" />
          </div>
          <div>
            <label className={LABEL} htmlFor="ops-besoin">
              {mode === "engage" ? t.ops_need_strength : t.ops_need_people}
            </label>
            <input
              id="ops-besoin"
              type="number"
              min={1}
              className={CHAMP + " tabular-nums"}
              value={mode === "engage" ? effectif : personnes}
              onChange={(e) => {
                const v = Math.max(1, Number(e.target.value) || 0);
                if (mode === "engage") setEffectif(v);
                else setPersonnes(v);
              }}
            />
          </div>
          <div>
            <label className={LABEL} htmlFor="ops-rayon">
              {t.ops_radius}
            </label>
            <input
              id="ops-rayon"
              type="number"
              min={0}
              className={CHAMP + " tabular-nums"}
              value={rayon}
              onChange={(e) => setRayon(Math.max(0, Number(e.target.value) || 0))}
            />
          </div>
        </div>

        {(incidents.length > 0 || mode === "engage") && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            {incidents.length > 0 && (
              <label className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-fg-2 max-sm:w-full">
                {t.ops_from_incident}
                <select
                  className="input-champ w-auto min-w-0 max-w-full text-base max-sm:w-full md:text-sm"
                  defaultValue=""
                  onChange={(e) => depuisIncident(e.target.value)}
                >
                  <option value="">—</option>
                  {incidents.filter((i) => !i.archived).map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.id} — {i.titre}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === "engage" && (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-fg-2 lg:min-h-0">
                <input type="checkbox" checked={avecDeployees} onChange={(e) => setAvecDeployees(e.target.checked)} className="h-4 w-4 accent-accent-fill" />
                {t.ops_include_deployed}
              </label>
            )}
          </div>
        )}
      </section>

      {/* --- résultat ------------------------------------------------------ */}
      <section className="flex flex-col gap-3" aria-label={c.opsnet.result}>
        {!valide ? (
          <p className={`${BLOC} text-[13px] text-fg-2`} role="status">
            {t.ops_need_point}
          </p>
        ) : mode === "engage" ? (
          <ResultatUnites r={rUnits!} besoin={effectif} />
        ) : (
          <ResultatAbris r={rShelters!} besoin={personnes} />
        )}
      </section>
    </div>
  );
}

// --- rendu du classement -----------------------------------------------------

/**
 * Verdict de couverture. `besoin` rappelle ce qui était demandé, libellé du
 * champ compris. `abris` : le classement est celui des abris, pas des unités.
 */
function Couverture({ rang, besoin, abris = false }: { rang: number | null; besoin: string; abris?: boolean }) {
  const t = useDict();
  const c = useModules().capacite;
  const n = useNombre();
  return (
    <p
      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[13px] font-semibold leading-snug ${
        rang === null ? `border-danger-500/30 bg-danger-500/10 ${ETAT_TEXTE.critique}` : `border-emerald-500/30 bg-emerald-500/10 ${ETAT_TEXTE.ok}`
      }`}
      // `role="status"` : le verdict change à chaque réglage, et c'est LUI que
      // l'on cherche — il doit être annoncé sans voler le focus.
      role="status"
    >
      <Icon path={rang === null ? UI_ICONS.alert : UI_ICONS.check} size={15} strokeWidth={2.2} className="mt-0.5 shrink-0" />
      <span>
        {rang === null
          ? tpl(c.opsnet.cover_none, { besoin })
          : tpl(c.opsnet.cover_ok, {
              verdict: rang > 1 ? tpl(abris ? t.ops_ranks_shelter : t.ops_ranks, { n: n(rang) }) : abris ? t.ops_rank_shelter : t.ops_rank,
              besoin,
            })}
      </span>
    </p>
  );
}

/** Les trois sous-scores, dans l'ordre des libellés : un seul ton, c'est leur longueur qui se compare. */
function BarreScore({ parts, labels }: { parts: number[]; labels: string[] }) {
  const t = useDict();
  return (
    <span className="flex gap-0.5" role="img" aria-label={parts.map((p, i) => labelValue(t, labels[i], p)).join(" · ")}>
      {parts.map((p, i) => (
        <span key={labels[i]} className="relative h-1.5 w-8 overflow-hidden rounded-full bg-surface-3" title={labelValue(t, labels[i], p)}>
          <span className="absolute inset-y-0 start-0 rounded-full bg-accent-fill" style={{ width: `${Math.min(100, p)}%` }} />
        </span>
      ))}
    </span>
  );
}

function Score({ score, parts, labels }: { score: number; parts: number[]; labels: string[] }) {
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono text-[13px] font-semibold tabular-nums text-fg">{score}</span>
      <BarreScore parts={parts} labels={labels} />
    </span>
  );
}

/** Une ligne qui contribue à couvrir le besoin est surlignée ; le bandeau au-dessus dit jusqu'à quel rang. */
const ligne = (couvre: boolean) => `${TR} ${couvre ? "bg-accent-fill/10" : ""}`;

function Legende({ labels }: { labels: string[] }) {
  const t = useDict();
  return (
    <p className={NOTE}>{labelValue(t, t.ops_score, labels.join(" · "))}</p>
  );
}

/** Un candidat du classement, tel que le téléphone le montre. */
interface Candidat {
  id: string;
  nom: string;
  ville: string;
  couvre: boolean;
  score: ReactNode;
  champs: { label: string; value: ReactNode }[];
}

/**
 * Sous `md`, le classement en cartes : sept colonnes ne tiennent pas sur un
 * téléphone, et un tableau qu'on fait défiler de côté cache le cumul — la
 * colonne qu'on est venu lire.
 */
function CartesClassement({ candidats }: { candidats: Candidat[] }) {
  return (
    <ol className="flex flex-col gap-2 md:hidden">
      {candidats.map((k, i) => (
        // Qui couvre le besoin porte un liseré d'accent, pas un fond teinté : les
        // libellés discrets y perdraient leur contraste.
        <li key={k.id} className={`flex flex-col gap-2.5 rounded-xl border bg-surface p-3 ${k.couvre ? "border-accent/50 border-s-[3px] border-s-accent" : "border-line"}`}>
          <div className="flex items-start gap-2.5">
            <span className="mt-px w-5 shrink-0 font-mono text-[13px] font-semibold tabular-nums text-fg-2">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div dir="auto" className="break-words text-sm font-semibold leading-snug text-fg [text-align:match-parent]">{k.nom}</div>
              <div dir="auto" className="mt-0.5 text-xs text-fg-2 [text-align:match-parent]">{k.ville}</div>
            </div>
            <span className="mt-0.5 shrink-0">{k.score}</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 ps-[30px]">
            {k.champs.map((ch) => (
              <Champ key={ch.label} label={ch.label}>
                {ch.value}
              </Champ>
            ))}
          </dl>
        </li>
      ))}
    </ol>
  );
}

function ResultatUnites({ r, besoin }: { r: ReturnType<typeof rankUnits>; besoin: number }) {
  const t = useDict();
  const c = useModules().capacite;
  const n = useNombre();
  const labels = [t.ops_part_travel, t.ops_part_strength, t.ops_part_readiness];
  const couvre = (i: number) => r.couvertAuRang !== null && i < r.couvertAuRang;
  return (
    <>
      <Couverture rang={r.couvertAuRang} besoin={labelValue(t, t.ops_need_strength, n(besoin))} />
      {r.rows.length === 0 ? (
        <p className={`${BLOC} text-[13px] text-fg-2`}>{t.ops_no_candidate}</p>
      ) : (
        <>
          <div className="hidden md:block">
            <Table
              caption={c.opsnet.units_ranking}
              headers={[
                "#",
                t.ops_unit,
                <Fin key="eta">{t.ops_eta}</Fin>,
                <Fin key="km">{t.ops_distance}</Fin>,
                <Fin key="eff">{t.ops_strength}</Fin>,
                <Fin key="cumul">{t.ops_cumulative}</Fin>,
                t.ops_score,
              ]}
            >
              {r.rows.map((row: UnitRow, i) => (
                <tr key={row.unit.id} className={ligne(couvre(i))}>
                  <td className={`${TD} font-mono text-[13px] font-semibold tabular-nums text-fg`}>{i + 1}</td>
                  <td className={`${TD_STRONG} min-w-[180px]`}>
                    <span dir="auto">{row.unit.nom}</span>
                    <span dir="auto" className="ms-2 text-xs font-normal text-fg-2">{row.unit.ville}</span>
                  </td>
                  <td className={TD_NB}>{tpl(c.opsnet.minutes, { n: n(row.etaMin) })}</td>
                  <td className={TD_NB}>{tpl(c.opsnet.km, { n: n(row.km) })}</td>
                  <td className={TD_NB}>{n(row.unit.eff)}</td>
                  <td className={TD_CUMUL}>{n(r.cumul[i])}</td>
                  <td className={TD}>
                    <Score score={row.score} parts={[row.parts.travel, row.parts.strength, row.parts.readiness]} labels={labels} />
                  </td>
                </tr>
              ))}
            </Table>
          </div>
          <CartesClassement
            candidats={r.rows.map((row: UnitRow, i) => ({
              id: row.unit.id,
              nom: row.unit.nom,
              ville: row.unit.ville,
              couvre: couvre(i),
              score: <Score score={row.score} parts={[row.parts.travel, row.parts.strength, row.parts.readiness]} labels={labels} />,
              champs: [
                { label: t.ops_eta, value: tpl(c.opsnet.minutes, { n: n(row.etaMin) }) },
                { label: t.ops_distance, value: tpl(c.opsnet.km, { n: n(row.km) }) },
                { label: t.ops_strength, value: n(row.unit.eff) },
                { label: t.ops_cumulative, value: <span className="font-semibold">{n(r.cumul[i])}</span> },
              ],
            }))}
          />
        </>
      )}
      {r.rows.length > 0 && <Legende labels={labels} />}
      {/* Les écartées sont DITES, avec leur motif : une unité absente du
          classement sans explication passe pour une unité oubliée. */}
      {r.ecartes.length > 0 && <p className={NOTE}>{tpl(c.opsnet.excluded_units, { n: n(r.ecartes.length) })}</p>}
    </>
  );
}

function ResultatAbris({ r, besoin }: { r: ReturnType<typeof rankShelters>; besoin: number }) {
  const t = useDict();
  const c = useModules().capacite;
  const { n, pct } = useFormat();
  const labels = [t.ops_part_travel, t.ops_part_capacity, t.ops_part_supplies];
  const couvre = (i: number) => r.couvertAuRang !== null && i < r.couvertAuRang;
  // Une position inconnue est DITE, jamais convertie en tiret muet : l'abri est
  // classé sans trajet, et le chef doit le savoir avant d'y envoyer une colonne.
  const trajet = (row: ShelterRow): ReactNode =>
    row.etaMin === null ? (
      <span className={`text-xs font-semibold ${ETAT_TEXTE.tendu}`}>{t.ops_pos_unknown}</span>
    ) : (
      tpl(c.opsnet.minutes, { n: n(row.etaMin) })
    );
  return (
    <>
      <Couverture rang={r.couvertAuRang} besoin={labelValue(t, t.ops_need_people, n(besoin))} abris />
      {r.rows.length === 0 ? (
        <p className={`${BLOC} text-[13px] text-fg-2`}>{t.ops_no_candidate}</p>
      ) : (
        <>
          <div className="hidden md:block">
            <Table
              caption={c.opsnet.shelters_ranking}
              headers={[
                "#",
                t.ops_shelter,
                <Fin key="eta">{t.ops_eta}</Fin>,
                <Fin key="libres">{t.ops_free}</Fin>,
                <Fin key="occ">{t.ops_occupancy}</Fin>,
                <Fin key="cumul">{t.ops_cumulative}</Fin>,
                t.ops_score,
              ]}
            >
              {r.rows.map((row: ShelterRow, i) => (
                <tr key={row.shelter.id} className={ligne(couvre(i))}>
                  <td className={`${TD} font-mono text-[13px] font-semibold tabular-nums text-fg`}>{i + 1}</td>
                  <td className={`${TD_STRONG} min-w-[180px]`}>
                    <span dir="auto">{row.shelter.nom}</span>
                    <span dir="auto" className="ms-2 text-xs font-normal text-fg-2">{row.shelter.ville}</span>
                  </td>
                  <td className={TD_NB}>{trajet(row)}</td>
                  <td className={TD_NB}>{n(row.libres)}</td>
                  <td className={TD_NB}>{pct(row.occPct)}</td>
                  <td className={TD_CUMUL}>{n(r.cumul[i])}</td>
                  <td className={TD}>
                    <Score score={row.score} parts={[row.parts.travel, row.parts.capacity, row.parts.supplies]} labels={labels} />
                  </td>
                </tr>
              ))}
            </Table>
          </div>
          <CartesClassement
            candidats={r.rows.map((row: ShelterRow, i) => ({
              id: row.shelter.id,
              nom: row.shelter.nom,
              ville: row.shelter.ville,
              couvre: couvre(i),
              score: <Score score={row.score} parts={[row.parts.travel, row.parts.capacity, row.parts.supplies]} labels={labels} />,
              champs: [
                { label: t.ops_eta, value: trajet(row) },
                { label: t.ops_free, value: n(row.libres) },
                { label: t.ops_occupancy, value: pct(row.occPct) },
                { label: t.ops_cumulative, value: <span className="font-semibold">{n(r.cumul[i])}</span> },
              ],
            }))}
          />
        </>
      )}
      {r.rows.length > 0 && <Legende labels={labels} />}
      {r.sansPosition > 0 && <p className={NOTE}>{tpl(c.opsnet.no_position, { n: n(r.sansPosition) })}</p>}
      {r.ecartes.length > 0 && <p className={NOTE}>{tpl(c.opsnet.excluded_shelters, { n: n(r.ecartes.length) })}</p>}
    </>
  );
}
