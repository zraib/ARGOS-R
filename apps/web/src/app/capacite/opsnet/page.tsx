"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { hasPermission, mayRead } from "@/lib/permissions";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { UI_ICONS } from "@/lib/icons";
import { AddUnitModal } from "@/components/org/AddEntityModals";
import { OpsnetAffecteurIA } from "@/components/opsnet/OpsnetAffecteurIA";
import { Chargement, DISPOS, Recherche } from "@/components/opsnet/OpsnetParts";
import { ComposeLauncher, ConsoleBand, DISPO_SIGNAL, FilterChips, Insignia, NodeCard, NodeGroup, readinessSignal } from "@/components/console";
import { sideOfUnit } from "@/lib/sides";
import { CORPS_ICONS, CORPS_ORDER, corpsOf, type CorpsKey } from "@/lib/corps";
import type { ConsoleDict } from "@/lib/i18n/areas/console.fr";
import { UnitRecord } from "@/components/entites/UnitRecord";
import { OpsnetDashboard } from "@/components/dashboards/OpsnetDashboard";
import { useView } from "@/components/dashboards/useView";
import { UnitsEngagements } from "@/app/capacite/opsnet/_parts/UnitsEngagements";
import { PresentationToggle, UnitsTable, type Presentation } from "@/components/entites/ListParts";
import { useRecordParam } from "@/components/entites/useRecordParam";
import { UNIT_PARAM } from "@/lib/entites";
import { dispoLabel } from "@/lib/helpers";
import { unitCounts } from "@/lib/units";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { commanderOf } from "@/lib/responsibles";
import type { Unit } from "@/lib/types";

// ============================================================================
// Opsnet — le réseau des unités et leur gestion (ADR 0032)
//
// PENDANT D'HOSPINET, PAS SA COPIE. Hospinet tient le réseau de SOIN ; Opsnet
// tient le réseau D'ACTION : les unités qu'on engage. Les abris, qui y
// vivaient, ont leur écran (Abris) : un lieu d'accueil se gère par ses
// places et ses équipes, pas par une préparation.
//
// TROIS NIVEAUX DE LECTURE. Le tableau de bord (premier onglet) dit ce qui est
// engageable et ce qui manque ; l'onglet « Réseau » (`?vue=reseau`) compare et
// gère les unités (cartes ou tableau) ; la fiche d'une unité (`?unite=U2`,
// lien partageable) tient son personnel nommé, ses véhicules, son équipement
// et ce qui en est parti sur un incident.
//
// CE QUE L'ÉCRAN NE FAIT PAS TOUT SEUL. L'affecteur CLASSE et montre
// pourquoi ; engager reste un acte de commandement, tracé au registre des
// engagements (choisir des personnes ou des véhicules dans la fiche).
// ============================================================================

const VUES = ["tableau", "reseau", "engagements"] as const;
type Vue = (typeof VUES)[number];
/** La région que commutent les onglets. */
const PANEL = "opsnet-volet";
type Filtre = "all" | Unit["dispo"];

/** Ordre dans un rang : les prêtes d'abord (ce qu'on peut engager), les déployées ensuite. */
const RANG_DISPO: Record<Unit["dispo"], number> = { ready: 0, standby: 1, deployed: 2 };

/** Une unité répond à la recherche par son nom, sa ville, son commandant, son identifiant ou son corps. */
const correspond = (u: Unit, commander: string, motif: string, k: ConsoleDict): boolean => {
  const c = k.corps[corpsOf(u)];
  return `${u.nom} ${u.ville} ${commander} ${u.id} ${c.short} ${c.long}`.toLocaleLowerCase("fr").includes(motif);
};

export default function OpsnetPage() {
  // L'adresse porte la fiche ouverte : sa lecture attend le rendu client.
  return (
    <Suspense fallback={null}>
      <Opsnet />
    </Suspense>
  );
}

function Opsnet() {
  const units = useArgos((s) => s.units);
  const loaded = useArgos((s) => s.domainLoaded);
  const selUnit = useArgos((s) => s.selUnit);
  const setSelUnit = useArgos((s) => s.setSelUnit);
  const m = useModules();
  const fiche = useRecordParam(UNIT_PARAM, { id: selUnit, clear: () => setSelUnit(null) });

  if (fiche.id) {
    const unit = units.find((u) => u.id === fiche.id);
    if (unit) return <UnitRecord key={unit.id} unit={unit} onBack={fiche.close} />;
    if (!loaded) return <Chargement />;
    return (
      <div className="flex flex-col gap-3">
        <EmptyState carte label={m.entites.missing_unit} />
        <button type="button" className="btn-discret self-start text-sm max-lg:min-h-[44px]" onClick={fiche.close}>
          <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
          {m.entites.back_units}
        </button>
      </div>
    );
  }
  return <OpsnetListe onOpen={fiche.open} />;
}

function OpsnetListe({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const k = m.console;
  const o = k.opsnet;
  const { n, pct } = useFormat();
  const units = useArgos((s) => s.units);
  const loaded = useArgos((s) => s.domainLoaded);
  const permissions = useArgos((s) => s.permissions);
  const board = useArgos((s) => s.engagementsBoard);
  const loadEngagements = useArgos((s) => s.loadEngagements);

  const [vue, setVue] = useView<Vue>(VUES, "tableau");
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [corps, setCorps] = useState<CorpsKey | "all">("all");
  const [presentation, setPresentation] = useState<Presentation>("cards");
  const [ajout, setAjout] = useState(false);
  const [affecteurOpen, setAffecteurOpen] = useState(false);
  const [q, setQ] = useState("");
  const canAdd = hasPermission(permissions, "teams:create");
  const litRegistre = permissions !== null && mayRead(permissions, "assignments:view");

  useEffect(() => {
    if (litRegistre) void loadEngagements();
  }, [litRegistre, loadEngagements]);

  const compte = useMemo(() => unitCounts(units), [units]);
  const kpi = useMemo(() => {
    const eff = units.reduce((s, u) => s + u.eff, 0);
    const dispoEff = units.filter((u) => u.dispo === "ready").reduce((s, u) => s + u.eff, 0);
    // Préparation moyenne PONDÉRÉE par l'effectif : une section de dix à 40 %
    // ne fait pas baisser d'autant une brigade de cinq cents à 90 %.
    const prep = eff > 0 ? Math.round(units.reduce((s, u) => s + u.readiness * u.eff, 0) / eff) : null;
    // Part de l'effectif IMMÉDIATEMENT engageable — pas le nombre d'unités :
    // dix sections de dix hommes ne valent pas une brigade de cent.
    return { eff, dispoEff, dispoPct: eff > 0 ? Math.round((100 * dispoEff) / eff) : 0, prep };
  }, [units]);

  // Ce que chaque unité a de parti sur un incident, et qui doit être relevé.
  const engages = useMemo(() => {
    const map = new Map<string, { total: number; relief: number }>();
    for (const x of board?.open ?? []) {
      if (x.holderKind !== "unit") continue;
      const cur = map.get(x.holderId) ?? { total: 0, relief: 0 };
      cur.total += 1;
      if (x.relief) cur.relief += 1;
      map.set(x.holderId, cur);
    }
    return map;
  }, [board]);
  const totalEngages = [...engages.values()].reduce((s, v) => s + v.total, 0);
  const totalReleves = [...engages.values()].reduce((s, v) => s + v.relief, 0);

  const motif = q.trim().toLocaleLowerCase("fr");
  const holders = useArgos((s) => s.responsables);
  const vues = useMemo(
    () =>
      units.filter(
        (u) => (filtre === "all" || u.dispo === filtre) && (corps === "all" || corpsOf(u) === corps) && (!motif || correspond(u, commanderOf(holders, u), motif, k)),
      ),
    [units, holders, filtre, corps, motif, k],
  );
  const enCours = !loaded && units.length === 0;

  // Les rangs : un par corps, dans l'ordre du terrain ; « non déclaré » en dernier, seulement s'il sert.
  const rangs = useMemo(() => {
    const parCorps = new Map<CorpsKey, Unit[]>();
    for (const u of vues) {
      const key = corpsOf(u);
      parCorps.set(key, [...(parCorps.get(key) ?? []), u]);
    }
    return CORPS_ORDER.filter((key) => parCorps.has(key)).map((key) => ({
      key,
      // Dans un rang : les prêtes d'abord, puis la préparation décroissante.
      units: [...parCorps.get(key)!].sort((a, b) => RANG_DISPO[a.dispo] - RANG_DISPO[b.dispo] || b.readiness - a.readiness || a.nom.localeCompare(b.nom, "fr")),
    }));
  }, [vues]);
  const nbCorps = new Set(units.map(corpsOf).filter((x) => x !== "none")).size;

  const parCorpsTotal = useMemo(() => {
    const out: Partial<Record<CorpsKey, number>> = {};
    for (const u of units) out[corpsOf(u)] = (out[corpsOf(u)] ?? 0) + 1;
    return out;
  }, [units]);

  const pluriel: Record<Unit["dispo"], string> = { ready: t.ops_ready, standby: dispoLabel("standby", t), deployed: t.ops_deployed };
  const legende = (cle: string): string => (cle === "ready" || cle === "standby" || cle === "deployed" ? pluriel[cle] : cle);

  const caption =
    compte.ready === 0
      ? o.caption_none
      : tpl(compte.ready === 1 ? o.caption_ready_one : o.caption_ready, { n: n(compte.ready), p: pct(kpi.dispoPct) });

  const vide = canAdd ? tpl(c.units.empty_manage, { action: t.add_unit }) : c.units.empty;
  const vuesOptions: SegmentedOption<Vue>[] = [
    { value: "tableau", label: m.tableaux.tab },
    { value: "reseau", label: o.view_network, count: units.length },
    ...(litRegistre ? [{ value: "engagements" as const, label: o.view_engagements, count: board ? totalEngages : undefined }] : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* --- bandeau de télémétrie du réseau ------------------------------ */}
      <ConsoleBand
        eyebrow={tpl(o.eyebrow, { units: n(units.length), corps: n(nbCorps) })}
        caption={enCours ? undefined : caption}
        format={n}
        metrics={[
          { key: "units", label: o.m_units, value: enCours ? "—" : n(units.length) },
          {
            key: "available",
            label: o.m_available,
            value: kpi.eff > 0 ? n(kpi.dispoEff) : "—",
            sub: kpi.eff > 0 ? tpl(c.of_total, { t: n(kpi.eff) }) : undefined,
            signal: kpi.eff > 0 ? (kpi.dispoPct >= 40 ? "ok" : kpi.dispoPct >= 15 ? "warn" : "crit") : undefined,
          },
          { key: "prep", label: o.m_readiness, value: kpi.prep === null ? "—" : pct(kpi.prep), signal: kpi.prep === null ? undefined : readinessSignal(kpi.prep) },
          ...(litRegistre
            ? [
                { key: "engaged", label: o.m_engaged, value: board ? n(totalEngages) : "—", signal: totalEngages > 0 ? ("info" as const) : undefined },
                { key: "relief", label: o.m_relief, value: board ? n(totalReleves) : "—", signal: totalReleves > 0 ? ("warn" as const) : undefined },
              ]
            : []),
        ]}
        rail={DISPOS.map((d) => ({ key: d, label: legende(d), value: compte[d], signal: DISPO_SIGNAL[d] }))}
        railLabel={o.rail_label}
        activeSegment={filtre === "all" ? null : filtre}
        onSegment={(key) => {
          setFiltre((key as Filtre | null) ?? "all");
          setVue("reseau");
        }}
        actions={
          <>
            {canAdd && (
              <ComposeLauncher label={t.add_unit} onClick={() => setAjout(true)} />
            )}
            {/* L'affecteur n'est pas une vue : c'est un OUTIL qu'on ouvre par-dessus l'écran. */}
            <button type="button" onClick={() => setAffecteurOpen(true)} className="btn-secondaire cible-tactile whitespace-nowrap text-[13px] max-sm:flex-auto">
              <Icon path={UI_ICONS.target} size={15} strokeWidth={2} />
              <span className="tracking-wide">{t.af_launcher}</span>
            </button>
          </>
        }
      />

      {/* --- barre d'outils : vues, recherche, corps ------------------------ */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={vuesOptions} value={vue} onChange={setVue} label={o.views} controls={PANEL} />
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
            {/* Taper une recherche ramène au réseau : chercher sans voir où l'on cherche n'apprend rien. */}
            <Recherche
              value={q}
              onChange={(v) => {
                setQ(v);
                if (v.trim() && vue !== "reseau") setVue("reseau");
              }}
              label={c.units.search}
              className="min-w-0 max-sm:basis-full sm:w-72"
            />
            {vue === "reseau" && <PresentationToggle value={presentation} onChange={setPresentation} />}
          </div>
        </div>
        {vue === "reseau" && units.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <FilterChips<CorpsKey | "all">
              label={o.filter_corps}
              value={corps}
              onChange={setCorps}
              format={n}
              options={[
                { value: "all", label: k.all, count: units.length },
                ...CORPS_ORDER.filter((key) => (parCorpsTotal[key] ?? 0) > 0).map((key) => ({
                  value: key,
                  code: key === "none" ? undefined : k.corps[key].short,
                  label: k.corps[key].long,
                  count: parCorpsTotal[key] ?? 0,
                })),
              ]}
            />
            {(filtre !== "all" || corps !== "all" || motif) && (
              <p className="ms-auto flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                {tpl(k.shown, { n: n(vues.length), total: n(units.length) })}
                <button
                  type="button"
                  className="cible-tactile inline-flex items-center font-medium text-accent hover:underline"
                  onClick={() => {
                    setFiltre("all");
                    setCorps("all");
                    setQ("");
                  }}
                >
                  {k.reset}
                </button>
              </p>
            )}
          </div>
        )}
      </div>

      <div id={PANEL} role="tabpanel" aria-labelledby={`${PANEL}-${vue}`} className="flex min-w-0 flex-col gap-5">
        {/* --- le réseau, rangé par corps ---------------------------------- */}
        {vue === "reseau" &&
          (enCours ? (
            <Chargement />
          ) : vues.length === 0 ? (
            <EmptyState
              carte
              label={units.length === 0 ? vide : k.no_match}
            />
          ) : presentation === "table" ? (
            <>
              <div className="hidden md:block">
                <UnitsTable units={vues} onOpen={onOpen} />
              </div>
              <div className="md:hidden">{renderRangs()}</div>
            </>
          ) : (
            renderRangs()
          ))}

        {vue === "engagements" && <UnitsEngagements onOpen={onOpen} />}

        {vue === "tableau" && (enCours ? <Chargement /> : units.length === 0 ? <EmptyState carte label={vide} /> : <OpsnetDashboard onOpen={onOpen} />)}
      </div>

      {/* --- modales ------------------------------------------------------- */}
      <AddUnitModal open={ajout} onClose={() => setAjout(false)} onCreated={(id) => id && onOpen(id)} />

      <Modal open={affecteurOpen} onClose={() => setAffecteurOpen(false)} size="2xl" title={`${t.af_launcher} · ${t.nav_opsnet}`}>
        <OpsnetAffecteurIA />
      </Modal>
    </div>
  );

  /** Les rangs du réseau : un par corps, ses cartes en grille. */
  function renderRangs() {
    return (
      <div className="flex flex-col gap-6">
        {rangs.map((r) => {
          const nom = k.corps[r.key];
          const eff = r.units.reduce((s, u) => s + u.eff, 0);
          const pretes = r.units.filter((u) => u.dispo === "ready").length;
          return (
            <NodeGroup
              key={r.key}
              title={nom.long}
              count={r.units.length}
              insignia={<Insignia size="md" code={nom.short === "—" ? "?" : nom.short} icon={CORPS_ICONS[r.key]} />}
              summary={tpl(pretes === 0 ? o.group_summary_none : pretes === 1 ? o.group_summary_one : o.group_summary, { eff: n(eff), ready: n(pretes) })}
              rail={DISPOS.map((d) => ({ key: d, value: r.units.filter((u) => u.dispo === d).length, signal: DISPO_SIGNAL[d] }))}
              limit={8}
            >
              {r.units.map((u) => {
                const eng = engages.get(u.id);
                const sig = readinessSignal(u.readiness);
                return (
                  <NodeCard
                    key={u.id}
                    id={u.id}
                    title={u.nom}
                    place={u.ville}
                    side={sideOfUnit(u)}
                    openLabel={tpl(k.open_record, { name: u.nom })}
                    status={{ label: dispoLabel(u.dispo, t), signal: DISPO_SIGNAL[u.dispo] }}
                    insignia={r.key === "none" ? undefined : <Insignia size="xs" code={nom.short} title={nom.long} />}
                    meter={{ label: o.card_readiness, value: u.readiness, signal: sig, display: pct(u.readiness) }}
                    stats={[
                      { label: o.stat_eff, value: n(u.eff) },
                      { label: o.stat_engaged, value: board && litRegistre ? n(eng?.total ?? 0) : "—", signal: (eng?.total ?? 0) > 0 ? "info" : undefined },
                      { label: o.stat_caps, value: u.capabilities ? n(u.capabilities.length) : "—" },
                    ]}
                    note={eng && eng.relief > 0 ? { label: tpl(o.relief_note, { n: n(eng.relief) }), signal: "warn" } : undefined}
                    onOpen={() => onOpen(u.id)}
                  />
                );
              })}
            </NodeGroup>
          );
        })}
      </div>
    );
  }
}
