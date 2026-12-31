"use client";

// ============================================================================
// IRIS — Service morgue : le réseau des sites mortuaires, dans la console
//
// LE MÊME ÉCRAN QU'OPSNET, HOSPINET ET ABRIS (ADR 0034). Une bande de
// télémétrie (chiffres du réseau, rail des charges qui filtre, gestes du
// service : ajouter un site, déployer une morgue mobile), une barre d'outils
// (vues, échelons, région, recherche), puis le réseau rangé par échelon :
// les instituts médico-légaux (IML), les chambres mortuaires (CHM), les
// morgues mobiles (MOB), les plus chargés en tête de chaque rang.
//
// TROIS ONGLETS, tenus dans l'adresse. Le tableau de bord (parcours
// d'identification, prélèvements, places, provenance) ; le réseau
// (`?vue=reseau`, les cartes et la gestion) ; le registre des corps
// (`?vue=corps`, tous les sites : recherche avec auto-complétion, filtres,
// chaîne de garde, réceptions à confirmer, transferts, identification signée).
//
// LA FICHE EST UNE PAGE. `?site=MG-3` ouvre la fiche d'un site à la place de
// la liste (lien partageable, rouvert au rechargement ; « précédent » la
// referme), comme `?hopital=` dans Hospinet et `?abri=` dans Abris.
//
// La morgue suit la logique des hôpitaux : un service par région (l'institut
// médico-légal, grand et équipé) et par ville (la chambre mortuaire d'un
// établissement), chaque site rattaché à l'hôpital qui l'abrite ; des
// morgues mobiles en renfort sur le terrain. Doctrine INTERPOL DVI /
// OMS-OPS-CICR ; l'API reste l'autorité, l'écran ne propose que ce qu'elle
// accepte.
// ============================================================================

import { useCallback, useMemo, useState } from "react";
import { RESPONSIBILITY_OF_ROLE } from "@/lib/roles";
import { useCan } from "@/lib/usePermissions";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { Table, TD, TD_MUTED, TR } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { lastCustody, levelOf, presentBodies, sortRegistry, toIdentify, type SiteLevel } from "@/lib/morgue";
import { BlockTitle, DVI_TONES, FIELD, IconButton, choiceCls } from "@/components/responsibility/Shared";
import { AddMorgueModal } from "@/components/morgue/AddMorgueModal";
import { MorgueRecord } from "@/components/morgue/MorgueRecord";
import { DeployMobileModal } from "@/components/morgue/DeployMobileModal";
import { RecordDetailModal, quand } from "@/components/morgue/RecordDetailModal";
import { TransferModal } from "@/components/morgue/TransferModal";
import { IdentifyModal } from "@/components/morgue/IdentifyModal";
import { SearchBox, type Suggestion } from "@/components/ui/SearchBox";
import { namedAs, personName } from "@/lib/victims";
import { DVI_STATUSES, type DviStatus, type MorgueSite, type MortuaryRecord } from "@/lib/types";
import { ComposeLauncher, ConsoleBand, FilterChips, Insignia, NodeCard, NodeGroup } from "@/components/console";
import { Chargement, Recherche } from "@/components/opsnet/OpsnetParts";
import { useRecordParam } from "@/components/entites/useRecordParam";
import { LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { loadOfOccupancy } from "@/lib/soins";
import { MORGUE_LEVEL_ICONS, MORGUE_LEVEL_ORDER, MORGUE_LOADS, MORGUE_LOAD_SIGNAL, morgueLoad, morgueOccupancy, type MorgueLoad } from "@/components/morgue/morgueConsole";
import { MorguesDashboard } from "@/components/dashboards/MorguesDashboard";
import { useMortuaryRegistry } from "@/components/dashboards/useMortuaryRegistry";
import { useView } from "@/components/dashboards/useView";
import { maintainsSide, sideOfMorgue } from "@/lib/sides";
import { useResponsibility } from "@/lib/responsibility";

const VUES = ["tableau", "reseau", "corps"] as const;
type Vue = (typeof VUES)[number];
/** La région que commutent les onglets. */
const PANEL = "morgue-volet";

/** Action d'une ligne du registre : compacte au bureau, 44 px au doigt. */
const ROW_BTN = "cible-tactile px-2.5 py-1 text-xs";

export function MorgueService() {
  const m = useModules();
  const morgues = useArgos((s) => s.morgues);
  const registry = useMortuaryRegistry();
  const { id: siteId, open, close } = useRecordParam("site");

  if (siteId) {
    const site = morgues.find((s) => s.id === siteId);
    if (site) return <MorgueRecord key={site.id} site={site} records={registry.records} onBack={close} onChanged={registry.refresh} />;
    if (!registry.loaded) return <Chargement />;
    return (
      <div className="flex flex-col gap-3">
        <EmptyState carte label={m.console.morgues.missing} />
        <button type="button" className="btn-discret self-start text-sm max-lg:min-h-[44px]" onClick={close}>
          <Icon path={UI_ICONS.arrowLeft} size={14} className="rtl:rotate-180" />
          {tpl(m.console.back_to, { name: m.morgue.title })}
        </button>
      </div>
    );
  }
  return <MorgueConsole {...registry} onOpen={open} />;
}

function MorgueConsole({
  records,
  loaded,
  failed,
  refresh,
  onOpen,
}: {
  records: MortuaryRecord[];
  loaded: boolean;
  failed: boolean;
  refresh: () => void;
  onOpen: (id: string) => void;
}) {
  const m = useModules();
  const k = m.console;
  const km = k.morgues;
  const s = m.sante;
  const { n: nf, pct } = useFormat();
  const role = useArgos((st) => st.role);
  const morgues = useArgos((st) => st.morgues);
  const hospitals = useArgos((st) => st.hospitals);
  const incidents = useArgos((st) => st.incidents);
  const showToast = useArgos((st) => st.showToast);

  const [vue, setVue] = useView<Vue>(VUES, "tableau");
  // Le réseau
  const [charge, setCharge] = useState<MorgueLoad | "all">("all");
  const [echelon, setEchelon] = useState<SiteLevel | "all">("all");
  const [regionFilter, setRegionFilter] = useState("");
  const [siteQuery, setSiteQuery] = useState("");
  // Le registre
  const [statusFilter, setStatusFilter] = useState<DviStatus | "">("");
  const [identifying, setIdentifying] = useState<MortuaryRecord | null>(null);
  const [siteFilter, setSiteFilter] = useState("");
  const [incidentFilter, setIncidentFilter] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [detail, setDetail] = useState<MortuaryRecord | null>(null);
  const [transferring, setTransferring] = useState<MortuaryRecord | null>(null);

  // Qui agit : le service (admin) et les responsables de site ; les autres lisent.
  const canWrite = useCan("morgue:update");
  const mayCreate = useCan("morgue:create");
  // Un responsable tient son site ; il n'en ouvre pas d'autres.
  const canCreate = mayCreate && !RESPONSIBILITY_OF_ROLE[role];
  const canDeploy = useCan("morgue_deployment:create");
  const mine = useResponsibility();

  const levelLabel: Record<SiteLevel, string> = { regional: m.morgue.level_regional, city: m.morgue.level_city, mobile: m.morgue.level_mobile };
  // Une morgue mobile repliée n'est plus dans le réseau.
  const actifs = useMemo(() => morgues.filter((x) => !(x.kind === "mobile" && !x.deployment)), [morgues]);
  const presents = useMemo(() => new Map(actifs.map((x) => [x.id, presentBodies(x, records)])), [actifs, records]);
  const presentOf = (x: MorgueSite) => presents.get(x.id) ?? 0;
  const chargeOf = (x: MorgueSite) => morgueLoad(x, presentOf(x));
  const ouverts = actifs.filter((x) => x.statut !== "closed");
  const totalPlaces = ouverts.reduce((a, x) => a + x.capacity, 0);
  const presentsOuverts = ouverts.reduce((a, x) => a + presentOf(x), 0);
  const libres = ouverts.reduce((a, x) => a + Math.max(0, x.capacity - presentOf(x)), 0);
  const occGlobale = totalPlaces > 0 ? Math.min(100, (100 * presentsOuverts) / totalPlaces) : null;
  const aIdentifier = records.filter(toIdentify).length;
  const enAttente = records.filter((r) => r.pendingReceipt).length;
  const regions = useMemo(() => [...new Set(actifs.map((x) => x.region).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, "fr")), [actifs]);
  const hospitalOf = (x: MorgueSite) => (x.hospitalId ? hospitals.find((h) => h.id === x.hospitalId) : undefined);
  const byLoad = MORGUE_LOADS.reduce((acc, l) => ({ ...acc, [l]: actifs.filter((x) => chargeOf(x) === l).length }), {} as Record<MorgueLoad, number>);
  const parEchelon = (l: SiteLevel) => actifs.filter((x) => levelOf(x) === l).length;

  // Les sites filtrés, rangés par échelon, les plus chargés en tête.
  const motif = siteQuery.trim().toLocaleLowerCase("fr");
  const vus = actifs.filter((x) => {
    if (charge !== "all" && chargeOf(x) !== charge) return false;
    if (echelon !== "all" && levelOf(x) !== echelon) return false;
    if (regionFilter && x.region !== regionFilter) return false;
    if (!motif) return true;
    return [x.nom, x.ville, x.region, x.province, x.id, hospitalOf(x)?.nom, km.code[levelOf(x)]].some((v) => v?.toLocaleLowerCase("fr").includes(motif));
  });
  const rangs = MORGUE_LEVEL_ORDER.map((l) => ({
    level: l,
    list: vus
      .filter((x) => levelOf(x) === l)
      .sort((a, b) => morgueOccupancy(b, presentOf(b)) - morgueOccupancy(a, presentOf(a)) || a.nom.localeCompare(b.nom, "fr")),
  })).filter((r) => r.list.length > 0);
  const filtreSites = charge !== "all" || echelon !== "all" || regionFilter !== "" || motif !== "";

  // Un dossier « répond » à la recherche si l'un de ses repères contient chaque mot tapé.
  const matches = useCallback((r: MortuaryRecord, q: string) => {
    const mots = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (mots.length === 0) return true;
    const site = morgues.find((s) => s.id === r.mid);
    const champs = [r.reference, r.identifiedAs, personName(r), r.cni, r.incidentId, r.foundAt, r.origin?.label, site?.nom, site?.ville].map((v) => (v ?? "").toLowerCase());
    return mots.every((mot) => champs.some((c) => c.includes(mot)));
  }, [morgues]);

  const visibles = useMemo(() => {
    return sortRegistry(
      records.filter((r) => {
        if (siteFilter && r.mid !== siteFilter) return false;
        if (incidentFilter && r.incidentId !== incidentFilter) return false;
        if (statusFilter && r.status !== statusFilter) return false;
        if (pendingOnly && !r.pendingReceipt) return false;
        return matches(r, query);
      }),
    );
  }, [records, siteFilter, incidentFilter, statusFilter, pendingOnly, query, matches]);

  // Les suggestions de la recherche : huit dossiers au plus, référence et identité en tête, le site en sous-titre.
  const suggestions = useMemo<Suggestion[]>(() => {
    if (!query.trim()) return [];
    return records
      .filter((r) => matches(r, query))
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        label: `${r.reference} — ${namedAs(r, { ...m.victims, unidentified: m.morgue.unknown })}`,
        sub: `${morgues.find((s) => s.id === r.mid)?.nom ?? r.mid} · ${m.resp.dvi_status[r.status]}${r.incidentId ? ` · ${r.incidentId}` : ""}`,
      }));
  }, [records, query, matches, morgues, m]);
  const parStatut = (st: DviStatus) => records.filter((r) => r.status === st).length;

  const siteOf = (mid: string) => morgues.find((s) => s.id === mid);
  const refuse = (res: { error?: unknown; response?: Response }) => {
    const code = res.response?.status;
    if (res.error || (code !== undefined && code >= 400)) {
      showToast(code === 409 ? `${m.morgue.err_conflict} ${(res.error as { message?: string } | undefined)?.message ?? ""}` : m.morgue.err_denied);
      return true;
    }
    return false;
  };
  const receptionner = async (r: MortuaryRecord) => {
    if (refuse(await api.receiveBody(r.mid, r.id))) return;
    showToast(m.morgue.received);
    refresh();
  };
  const origine = (r: MortuaryRecord) =>
    r.origin ? (r.origin.kind === "hospital" ? `${m.morgue.origin_hospital} · ${r.origin.label}` : `${m.morgue.origin_field}${r.origin.label ? ` · ${r.origin.label}` : ""}`) : (r.foundAt ?? "—");
  const derniere = (r: MortuaryRecord) => {
    const c = lastCustody(r);
    return c ? `${m.morgue.custody[c.step]} · ${quand(c.at)}` : `${m.resp.g_admit} · ${quand(r.admittedAt)}`;
  };

  const filtreRegistre = siteFilter !== "" || incidentFilter !== "" || statusFilter !== "" || pendingOnly || query.trim() !== "";
  const identite = (r: MortuaryRecord) => (r.namesHidden && r.status !== "unidentified" ? m.victims.reserved : (r.identifiedAs ?? personName(r)));
  /** Ce compte tient-il les dossiers de CE site ? Un responsable les siens, une cellule ceux de son côté. */
  const tient = (mid: string) => {
    if (!canWrite) return false;
    if (mine.kind) return mine.kind === "morgue" && mine.entityId === mid;
    const site = siteOf(mid);
    return !!site && maintainsSide(role, sideOfMorgue(site, hospitals));
  };

  const actions = (r: MortuaryRecord) => (
    // Sur une ligne dans la table : repliées, elles doublaient la hauteur de chaque dossier.
    <div className="flex flex-wrap items-center gap-1 md:flex-nowrap">
      <IconButton icon={UI_ICONS.info} label={`${m.morgue.detail} — ${r.reference}`} onClick={() => setDetail(r)} />
      {tient(r.mid) && r.pendingReceipt && (
        <button type="button" onClick={() => void receptionner(r)} className={`btn-secondaire ${ROW_BTN}`}>
          <Icon path={UI_ICONS.check} size={13} />
          {m.morgue.receive}
        </button>
      )}
      {tient(r.mid) && !r.pendingReceipt && !r.namesHidden && r.status !== "released" && (
        <button type="button" onClick={() => setIdentifying(r)} className={`btn-secondaire ${ROW_BTN}`}>
          {r.status === "identified" ? m.morgue.edit : m.morgue.identify}
        </button>
      )}
      {tient(r.mid) && !r.pendingReceipt && r.status !== "released" && (
        <button type="button" onClick={() => setTransferring(r)} className={`btn-discret ${ROW_BTN}`}>
          {m.morgue.transfer}
        </button>
      )}
    </div>
  );
  const RESET = "cible-tactile inline-flex items-center font-medium text-accent hover:underline";
  const pastilles = (r: MortuaryRecord) => (
    <span className="flex flex-wrap gap-1">
      <Pill tone={DVI_TONES[r.status]} label={m.resp.dvi_status[r.status]} />
      {r.pendingReceipt && <Pill tone="amber" label={m.morgue.pending_badge} />}
    </span>
  );

  // La phrase de la bande : ce qui est plein, sous tension, en attente — ou que tout va.
  const caption = (() => {
    const parts: string[] = [];
    if (byLoad.full > 0) parts.push(byLoad.full === 1 ? km.cap_full_one : tpl(km.cap_full, { n: nf(byLoad.full) }));
    if (byLoad.tight > 0) parts.push(byLoad.tight === 1 ? km.cap_tight_one : tpl(km.cap_tight, { n: nf(byLoad.tight) }));
    if (enAttente > 0) parts.push(enAttente === 1 ? km.cap_pending_one : tpl(km.cap_pending, { n: nf(enAttente) }));
    return parts.length === 0 ? tpl(km.cap_calm, { n: nf(libres) }) : parts.join(km.cap_sep) + km.cap_end;
  })();
  const eyebrow = [
    km.eyebrow,
    actifs.length === 1 ? km.count_sites_one : tpl(km.count_sites, { n: nf(actifs.length) }),
    regions.length === 1 ? km.count_regions_one : tpl(km.count_regions, { n: nf(regions.length) }),
  ].join(" · ");
  const enCours = !loaded && actifs.length === 0;

  const vuesOptions: SegmentedOption<Vue>[] = [
    { value: "tableau", label: m.tableaux.tab },
    { value: "reseau", label: km.view_network, count: actifs.length },
    { value: "corps", label: km.view_bodies, count: records.length },
  ];

  return (
    <section className="flex flex-col gap-5">
      {/* --- bandeau de télémétrie du réseau ------------------------------ */}
      <ConsoleBand
        eyebrow={eyebrow}
        caption={enCours ? undefined : caption}
        format={nf}
        metrics={[
          { key: "sites", label: km.m_sites, value: enCours ? "—" : nf(actifs.length), sub: tpl(km.m_sites_sub, { n: nf(ouverts.length) }) },
          {
            key: "free",
            label: km.m_free,
            value: nf(libres),
            sub: tpl(k.of, { t: nf(totalPlaces) }),
            signal: occGlobale === null ? undefined : LOAD_SIGNAL[loadOfOccupancy(occGlobale)],
          },
          {
            key: "occupancy",
            label: km.m_occupancy,
            value: occGlobale === null ? "—" : pct(occGlobale),
            signal: occGlobale === null ? undefined : LOAD_SIGNAL[loadOfOccupancy(occGlobale)],
          },
          { key: "to_identify", label: km.m_to_identify, value: loaded ? nf(aIdentifier) : "—", signal: aIdentifier > 0 ? "warn" : undefined },
          { key: "pending", label: km.m_pending, value: loaded ? nf(enAttente) : "—", signal: enAttente > 0 ? "warn" : undefined },
        ]}
        rail={MORGUE_LOADS.filter((l) => l !== "closed" || byLoad.closed > 0).map((l) => ({ key: l, label: km.load_pl[l], value: byLoad[l], signal: MORGUE_LOAD_SIGNAL[l] }))}
        railLabel={km.rail_label}
        activeSegment={charge === "all" ? null : charge}
        onSegment={(key) => {
          setCharge((key as MorgueLoad | null) ?? "all");
          setVue("reseau");
        }}
        actions={
          <>
            {canCreate && <ComposeLauncher label={km.add_site} onClick={() => setAdding(true)} />}
            {canDeploy && (
              <button type="button" onClick={() => setDeploying(true)} className="btn-secondaire cible-tactile text-[13px]">
                <Icon path={MORGUE_LEVEL_ICONS.mobile} size={15} strokeWidth={2} />
                <span className="tracking-wide">{km.deploy_mobile}</span>
              </button>
            )}
            <IconButton icon={UI_ICONS.refresh} label={m.morgue.refresh} onClick={refresh} />
          </>
        }
      />

      {/* --- barre d'outils : vues, recherche, échelons, région ------------ */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={vuesOptions} value={vue} onChange={setVue} label={km.views} controls={PANEL} />
          {vue === "reseau" && (
            <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
              <select className={`${FIELD} max-sm:flex-1 sm:w-auto`} value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} aria-label={km.all_regions}>
                <option value="">{km.all_regions}</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <Recherche value={siteQuery} onChange={setSiteQuery} label={km.search} className="min-w-0 max-sm:basis-full sm:w-72" />
            </div>
          )}
        </div>
        {vue === "reseau" && actifs.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <FilterChips<SiteLevel | "all">
              label={km.filter_level}
              value={echelon}
              onChange={setEchelon}
              format={nf}
              options={[
                { value: "all", label: k.all, count: actifs.length },
                ...MORGUE_LEVEL_ORDER.filter((l) => parEchelon(l) > 0).map((l) => ({ value: l, code: km.code[l], label: levelLabel[l], count: parEchelon(l) })),
              ]}
            />
            {filtreSites && (
              <p className="ms-auto flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                {tpl(k.shown, { n: nf(vus.length), total: nf(actifs.length) })}
                <button
                  type="button"
                  className={RESET}
                  onClick={() => {
                    setCharge("all");
                    setEchelon("all");
                    setRegionFilter("");
                    setSiteQuery("");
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
        {/* --- le réseau, rangé par échelon ---------------------------------- */}
        {vue === "reseau" &&
          (enCours ? (
            <Chargement />
          ) : actifs.length === 0 ? (
            <EmptyState carte label={canCreate ? tpl(km.empty_manage, { action: km.add_site }) : km.empty} />
          ) : rangs.length === 0 ? (
            <EmptyState carte label={k.no_match} />
          ) : (
            <div className="flex flex-col gap-6">
              {rangs.map((r) => {
                const p = r.list.reduce((a, x) => a + presentOf(x), 0);
                const f = r.list.filter((x) => x.statut !== "closed").reduce((a, x) => a + Math.max(0, x.capacity - presentOf(x)), 0);
                return (
                  <NodeGroup
                    key={r.level}
                    title={levelLabel[r.level]}
                    count={r.list.length}
                    insignia={<Insignia size="md" code={km.code[r.level]} icon={MORGUE_LEVEL_ICONS[r.level]} />}
                    summary={tpl(km.group_summary, { p: nf(p), f: nf(f) })}
                    rail={MORGUE_LOADS.map((l) => ({ key: l, value: r.list.filter((x) => chargeOf(x) === l).length, signal: MORGUE_LOAD_SIGNAL[l] }))}
                    limit={9}
                  >
                    {r.list.map((x) => {
                      const pr = presentOf(x);
                      const l = chargeOf(x);
                      const occ = morgueOccupancy(x, pr);
                      const attente = records.filter((rec) => rec.mid === x.id && rec.pendingReceipt).length;
                      const sansNom = records.filter((rec) => rec.mid === x.id && toIdentify(rec)).length;
                      const libresSite = Math.max(0, x.capacity - pr);
                      const mission = x.deployment ? [x.deployment.site, x.deployment.incidentId].filter(Boolean).join(" · ") : "";
                      return (
                        <NodeCard
                          key={x.id}
                          id={x.id}
                          title={x.nom}
                          place={[x.ville, x.region].filter(Boolean).join(" · ")}
                          side={sideOfMorgue(x, hospitals)}
                          openLabel={tpl(k.open_record, { name: x.nom })}
                          status={{ label: km.load[l], signal: MORGUE_LOAD_SIGNAL[l] }}
                          insignia={<Insignia size="xs" code={km.code[r.level]} title={levelLabel[r.level]} />}
                          meter={{ label: km.card_occupancy, value: x.capacity > 0 ? occ : null, signal: MORGUE_LOAD_SIGNAL[l], display: x.capacity > 0 ? pct(occ) : undefined }}
                          stats={[
                            { label: km.stat_free, value: nf(libresSite), sub: tpl(k.of, { t: nf(x.capacity) }), signal: libresSite === 0 && l !== "closed" ? "crit" : undefined },
                            { label: km.stat_to_identify, value: nf(sansNom), signal: sansNom > 0 ? "warn" : undefined },
                            { label: km.stat_staff, value: nf(x.staff) },
                          ]}
                          note={
                            attente > 0
                              ? { label: attente === 1 ? km.note_pending_one : tpl(km.note_pending, { n: nf(attente) }), signal: "warn" }
                              : mission
                                ? { label: mission, signal: "info" }
                                : undefined
                          }
                          onOpen={() => onOpen(x.id)}
                        />
                      );
                    })}
                  </NodeGroup>
                );
              })}
            </div>
          ))}

        {vue === "tableau" &&
          (!loaded ? (
            <Chargement />
          ) : failed ? (
            <EmptyState carte label={s.mg_failed} />
          ) : actifs.length === 0 ? (
            <EmptyState carte label={canCreate ? tpl(km.empty_manage, { action: km.add_site }) : km.empty} />
          ) : (
            <MorguesDashboard
              records={records}
              onOpen={onOpen}
              onStatus={(st) => {
                setStatusFilter(st);
                setVue("corps");
              }}
            />
          ))}

        {vue === "corps" && (
          <>
            {/* --- recherche avec auto-complétion, puis les filtres ------------------ */}
            <div className="carte flex flex-col gap-3 p-3 sm:p-4" role="search" aria-label={s.mg_filters}>
              <SearchBox
                value={query}
                onChange={setQuery}
                suggestions={suggestions}
                placeholder={m.morgue.search_bodies_ph}
                hint={m.morgue.sugg_hint}
                emptyLabel={m.morgue.sugg_none}
                onPick={(sug) => {
                  const r = records.find((x) => x.id === sug.id);
                  if (!r) return;
                  setQuery(r.reference);
                  setDetail(r);
                }}
              />
              <div role="group" aria-label={s.mg_status_filter} className="-mx-3 flex min-w-0 gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                <button type="button" className={choiceCls(statusFilter === "")} onClick={() => setStatusFilter("")} aria-pressed={statusFilter === ""}>
                  {m.morgue.status_all}
                  <span className="font-normal tabular-nums">{nf(records.length)}</span>
                </button>
                {DVI_STATUSES.map((st) => (
                  <button key={st} type="button" className={choiceCls(statusFilter === st)} onClick={() => setStatusFilter(statusFilter === st ? "" : st)} aria-pressed={statusFilter === st}>
                    {m.resp.dvi_status[st]}
                    <span className="font-normal tabular-nums">{nf(parStatut(st))}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select className={`${FIELD} min-w-0 max-sm:w-full sm:w-auto sm:max-w-[16rem]`} value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} aria-label={m.morgue.filter_site}>
                  <option value="">{m.morgue.filter_site}</option>
                  {morgues.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
                </select>
                <select className={`${FIELD} min-w-0 max-sm:w-full sm:w-auto sm:max-w-[16rem]`} value={incidentFilter} onChange={(e) => setIncidentFilter(e.target.value)} aria-label={m.morgue.filter_incident}>
                  <option value="">{m.morgue.filter_incident}</option>
                  {incidents.map((i) => <option key={i.id} value={i.id}>{i.id} — {i.titre}</option>)}
                </select>
                <label className="cible-tactile flex cursor-pointer items-center gap-2 text-[13px] text-fg-2">
                  <input type="checkbox" className="size-4 accent-[rgb(var(--accent-fill))]" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} />
                  {m.morgue.filter_pending}
                </label>
              </div>
            </div>

            <BlockTitle
              title={m.morgue.registry}
              actions={
                <p className="flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                  {tpl(s.mg_shown, { n: nf(visibles.length), total: nf(records.length) })}
                  {filtreRegistre && (
                    <button type="button" className={RESET} onClick={() => { setSiteFilter(""); setIncidentFilter(""); setStatusFilter(""); setPendingOnly(false); setQuery(""); }}>
                      {s.hn_reset_filters}
                    </button>
                  )}
                </p>
              }
            />

            {visibles.length === 0 ? (
              <EmptyState carte label={!loaded ? s.mg_loading : failed ? s.mg_failed : m.morgue.no_record}>
                {loaded && failed && (
                  <button type="button" className="btn-secondaire mx-auto mt-3 flex text-xs" onClick={refresh}>
                    <Icon path={UI_ICONS.refresh} size={13} />
                    {m.morgue.refresh}
                  </button>
                )}
              </EmptyState>
            ) : (
              <>
                {/* Tableau à partir de md ; une carte par dossier en dessous. */}
                <div className="hidden md:block">
                  <Table caption={m.morgue.registry} headers={[m.morgue.col_ref, m.morgue.col_site, m.morgue.col_status, m.morgue.col_identity, m.morgue.col_origin, m.morgue.col_last, m.morgue.col_actions]}>
                    {visibles.map((r) => (
                      <tr key={r.id} className={TR}>
                        <td className={`${TD} whitespace-nowrap font-mono text-xs text-fg`}>{r.reference}</td>
                        <td dir="auto" className={`${TD} text-[13px] text-fg [text-align:match-parent]`}>{siteOf(r.mid)?.nom ?? r.mid}</td>
                        <td className={TD}>{pastilles(r)}</td>
                        <td dir="auto" className={`${TD} text-[13px] [text-align:match-parent] ${identite(r) ? "text-fg" : "text-fg-3"}`}>{identite(r) ?? "—"}</td>
                        <td className={TD_MUTED}>{origine(r)}</td>
                        <td className={TD_MUTED}>{derniere(r)}</td>
                        <td className={TD}>{actions(r)}</td>
                      </tr>
                    ))}
                  </Table>
                </div>
                <ul className="flex flex-col gap-2 md:hidden">
                  {visibles.map((r) => (
                    <li key={r.id} className="carte p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate font-mono text-[13px] font-semibold text-fg">{r.reference}</span>
                        <span className="shrink-0">{pastilles(r)}</span>
                      </div>
                      <p dir="auto" className="mt-1.5 text-[13px] text-fg [text-align:match-parent]">{identite(r) ?? m.morgue.unknown}</p>
                      <p dir="auto" className="text-xs text-fg-2 [text-align:match-parent]">{siteOf(r.mid)?.nom ?? r.mid}</p>
                      <p className="mt-1 text-xs leading-relaxed text-fg-3">
                        {origine(r)} · {derniere(r)}
                      </p>
                      <div className="mt-2 border-t border-line pt-2">{actions(r)}</div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>

      {adding && <AddMorgueModal onClose={() => setAdding(false)} onDone={() => { setAdding(false); refresh(); }} onCreated={onOpen} />}
      {deploying && <DeployMobileModal onClose={() => setDeploying(false)} onDone={() => { setDeploying(false); refresh(); }} />}
      {detail && <RecordDetailModal record={detail} sites={morgues} onClose={() => setDetail(null)} />}
      {identifying && <IdentifyModal record={identifying} onClose={() => setIdentifying(null)} onDone={() => { setIdentifying(null); refresh(); }} />}
      {transferring && <TransferModal record={transferring} sites={morgues} records={records} onClose={() => setTransferring(null)} onDone={() => { setTransferring(null); refresh(); }} />}
    </section>
  );
}
