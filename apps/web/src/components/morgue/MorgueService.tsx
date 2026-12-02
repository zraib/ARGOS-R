"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { Table, TD, TD_MUTED, TR } from "@/components/ui/Table";
import { KPI_ICONS, NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { freePlaces, lastCustody, levelOf, presentBodies, sortRegistry, sortSites, type SiteLevel } from "@/lib/morgue";
import {
  BlockTitle, DVI_TONES, FIELD, Gauge, IconButton, MORGUE_SITE_TONES, choiceCls, loadLevel, type LoadLevel,
} from "@/components/responsibility/Shared";
import { AddMorgueModal } from "@/components/morgue/AddMorgueModal";
import { MorgueDetailModal } from "@/components/morgue/MorgueDetailModal";
import { DeployMobileModal } from "@/components/morgue/DeployMobileModal";
import { RecordDetailModal, quand } from "@/components/morgue/RecordDetailModal";
import { TransferModal } from "@/components/morgue/TransferModal";
import { IdentifyModal } from "@/components/morgue/IdentifyModal";
import { SearchBox, type Suggestion } from "@/components/ui/SearchBox";
import { personName } from "@/lib/victims";
import { DVI_STATUSES, type DviStatus, type MorgueSite, type MortuaryRecord } from "@/lib/types";
import { HREF } from "@/lib/nav";
import { StatTile } from "@/components/ui/StatTile";

// ============================================================================
// Service morgue — la vue d'ensemble de l'état-major sur la gestion des corps
//
// La morgue suit la logique des hôpitaux : un service par région (la morgue
// régionale, institut médico-légal, grande et équipée) et par ville (la
// chambre mortuaire d'un établissement), chaque site rattaché à l'hôpital
// qui l'abrite ; des morgues mobiles en renfort sur le terrain. Deux vues,
// séparées parce qu'on ne les lit pas pour la même chose : les SITES (par
// région, filtrés par échelon, créés comme un hôpital) et les DÉCÉDÉS (le
// registre de tous les sites : recherche avec auto-complétion, filtres,
// chaîne de garde, réceptions à confirmer, transferts, identification signée).
// Doctrine INTERPOL DVI / OMS-OPS-CICR ; l'API reste l'autorité, l'écran ne
// propose que ce qu'elle accepte.
// ============================================================================

type Vue = "sites" | "bodies";

const LEVEL_TINT: Record<LoadLevel, "green" | "amber" | "danger"> = { ok: "green", tight: "amber", critical: "danger" };
/** Action d'une ligne du registre : compacte au bureau, 44 px au doigt. */
const ROW_BTN = "cible-tactile px-2.5 py-1 text-xs";

export function MorgueService() {
  const m = useModules();
  const { n: nf } = useFormat();
  const router = useRouter();
  const role = useArgos((s) => s.role);
  const morgues = useArgos((s) => s.morgues);
  const hospitals = useArgos((s) => s.hospitals);
  const incidents = useArgos((s) => s.incidents);
  const reloadMorgues = useArgos((s) => s.reloadMorgues);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const showToast = useArgos((s) => s.showToast);
  const [records, setRecords] = useState<MortuaryRecord[]>([]);
  const [tab, setTab] = useState<Vue>("sites");
  // Registre pas encore reçu, ou serveur muet : à dire, plutôt qu'un « aucun dossier » trompeur.
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // Repli d'une morgue mobile : geste sans retour, confirmé dans une fenêtre.
  const [recalling, setRecalling] = useState<MorgueSite | null>(null);
  const [statusFilter, setStatusFilter] = useState<DviStatus | "">("");
  const [identifying, setIdentifying] = useState<MortuaryRecord | null>(null);
  const [regionFilter, setRegionFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState<SiteLevel | "">("");
  const [siteFilter, setSiteFilter] = useState("");
  const [incidentFilter, setIncidentFilter] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [siteQuery, setSiteQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [detail, setDetail] = useState<MortuaryRecord | null>(null);
  const [transferring, setTransferring] = useState<MortuaryRecord | null>(null);
  // La fiche d'un site : ouverte par un clic sur sa carte, ou par `?site=` (depuis la carte de la situation).
  const params = useSearchParams();
  const [openSite, setOpenSite] = useState<string | null>(params.get("site"));
  const siteOuvert = openSite ? morgues.find((s) => s.id === openSite) ?? null : null;

  // Qui agit : le service (admin) et les responsables de site ; les autres lisent.
  const canWrite = role === "superadmin" || role === "admin" || role === "resp_morgue";
  const canCreate = role === "superadmin" || role === "admin";

  const load = useCallback(async () => {
    const res = await api.getMortuaryRegistry();
    setRecords(res.data ?? []);
    setFailed(!res.data);
    setLoaded(true);
  }, []);
  useEffect(() => {
    void load();
    void reloadMorgues();
  }, [load, reloadMorgues]);
  const refresh = () => {
    void load();
    void reloadMorgues();
  };

  const levelLabel: Record<SiteLevel, string> = { regional: m.morgue.level_regional, city: m.morgue.level_city, mobile: m.morgue.level_mobile };
  const actifs = morgues.filter((s) => !(s.kind === "mobile" && !s.deployment));
  const parEchelon = (l: SiteLevel) => actifs.filter((s) => levelOf(s) === l).length;
  const ouverts = actifs.filter((s) => s.statut !== "closed");
  const totalPlaces = ouverts.reduce((n, s) => n + s.capacity, 0);
  const libres = ouverts.reduce((n, s) => n + Math.max(0, freePlaces(s, records)), 0);
  const nonIdentifies = records.filter((r) => r.status === "unidentified").length;
  const enAttente = records.filter((r) => r.pendingReceipt).length;
  const regions = useMemo(() => [...new Set(actifs.map((s) => s.region).filter((r): r is string => !!r))].sort((a, b) => a.localeCompare(b, "fr")), [actifs]);
  const hospitalOf = (s: MorgueSite) => (s.hospitalId ? hospitals.find((h) => h.id === s.hospitalId) : undefined);

  // Les sites, par région (les régionales en tête de chaque groupe), filtrés.
  const groupes = useMemo(() => {
    const q = siteQuery.trim().toLowerCase();
    const sites = sortSites(actifs).filter((s) => {
      if (regionFilter && s.region !== regionFilter) return false;
      if (levelFilter && levelOf(s) !== levelFilter) return false;
      if (!q) return true;
      return [s.nom, s.ville, s.region, s.province, hospitalOf(s)?.nom].some((v) => v?.toLowerCase().includes(q));
    });
    const map = new Map<string, MorgueSite[]>();
    for (const s of sites) {
      const k = s.region ?? m.morgue.region_none;
      map.set(k, [...(map.get(k) ?? []), s]);
    }
    return [...map.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actifs, regionFilter, levelFilter, siteQuery, hospitals]);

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
        label: `${r.reference} — ${r.identifiedAs ?? personName(r) ?? m.morgue.unknown}`,
        sub: `${morgues.find((s) => s.id === r.mid)?.nom ?? r.mid} · ${m.resp.dvi_status[r.status]}${r.incidentId ? ` · ${r.incidentId}` : ""}`,
      }));
  }, [records, query, matches, morgues, m]);
  const parStatut = (st: DviStatus) => records.filter((r) => r.status === st).length;

  const siteOf = (mid: string) => morgues.find((s) => s.id === mid);
  const sur = (site: MorgueSite) => {
    if (!site.ll) return;
    setMapCenter(site.ll, 12, site.nom);
    router.push(HREF.map);
  };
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
  const replier = async (site: MorgueSite) => {
    setRecalling(null);
    if (refuse(await api.recallMorgue(site.id))) return;
    showToast(m.morgue.recalled);
    refresh();
  };
  const origine = (r: MortuaryRecord) =>
    r.origin ? (r.origin.kind === "hospital" ? `${m.morgue.origin_hospital} · ${r.origin.label}` : `${m.morgue.origin_field}${r.origin.label ? ` · ${r.origin.label}` : ""}`) : (r.foundAt ?? "—");
  const derniere = (r: MortuaryRecord) => {
    const c = lastCustody(r);
    return c ? `${m.morgue.custody[c.step]} · ${quand(c.at)}` : `${m.resp.g_admit} · ${quand(r.admittedAt)}`;
  };

  const s = m.sante;
  const occGlobale = totalPlaces > 0 ? Math.round((100 * (totalPlaces - libres)) / totalPlaces) : 0;
  const filtreSites = regionFilter !== "" || levelFilter !== "" || siteQuery.trim() !== "";
  const filtreRegistre = siteFilter !== "" || incidentFilter !== "" || statusFilter !== "" || pendingOnly || query.trim() !== "";
  const nbSitesVisibles = groupes.reduce((n, [, sites]) => n + sites.length, 0);
  const identite = (r: MortuaryRecord) => r.identifiedAs ?? personName(r);

  const actions = (r: MortuaryRecord) => (
    // Sur une ligne dans la table : repliées, elles doublaient la hauteur de chaque dossier.
    <div className="flex flex-wrap items-center gap-1 md:flex-nowrap">
      <IconButton icon={UI_ICONS.info} label={`${m.morgue.detail} — ${r.reference}`} onClick={() => setDetail(r)} />
      {canWrite && r.pendingReceipt && (
        <button type="button" onClick={() => void receptionner(r)} className={`btn-secondaire ${ROW_BTN}`}>
          <Icon path={UI_ICONS.check} size={13} />
          {m.morgue.receive}
        </button>
      )}
      {canWrite && !r.pendingReceipt && r.status !== "released" && (
        <button type="button" onClick={() => setIdentifying(r)} className={`btn-secondaire ${ROW_BTN}`}>
          {r.status === "identified" ? m.morgue.edit : m.morgue.identify}
        </button>
      )}
      {canWrite && !r.pendingReceipt && r.status !== "released" && (
        <button type="button" onClick={() => setTransferring(r)} className={`btn-discret ${ROW_BTN}`}>
          {m.morgue.transfer}
        </button>
      )}
    </div>
  );
  // Créer un site, déployer une morgue mobile : les gestes du service viennent
  // APRÈS les filtres et la recherche de la vue, empilés en pleine largeur au
  // téléphone — côte à côte, leurs libellés s'y coupaient sur deux lignes.
  const actionsService = (canCreate || canWrite) && (
    <div role="group" aria-label={s.mg_actions} className="ms-auto flex items-center gap-2 max-sm:w-full max-sm:flex-col max-sm:items-stretch">
      {canCreate && (
        <button type="button" className="btn-secondaire text-sm" onClick={() => setAdding(true)}>
          <Icon path={UI_ICONS.plus} size={15} />
          {m.morgue.add}
        </button>
      )}
      {canWrite && (
        <button type="button" className="btn-primaire text-sm" onClick={() => setDeploying(true)}>
          <Icon path={UI_ICONS.truck} size={15} />
          {m.morgue.deploy}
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

  return (
    <section className="flex animate-fade-in flex-col gap-4">
      {/* --- chiffres clés du service ----------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.morgue.sites} value={nf(actifs.length)} sub={tpl(s.mg_sites_open, { n: nf(ouverts.length) })} icon={NAV_ICONS.morgue} tint="gray" />
        <StatTile
          label={m.morgue.places_free}
          value={nf(libres)}
          sub={tpl(s.rs_of_total, { t: nf(totalPlaces) })}
          icon={KPI_ICONS.beds}
          tint={totalPlaces > 0 ? LEVEL_TINT[loadLevel(occGlobale, 85)] : "gray"}
        />
        <StatTile label={m.morgue.unidentified} value={nf(nonIdentifies)} icon={UI_ICONS.users} tint={nonIdentifies > 0 ? "amber" : "gray"} />
        <StatTile label={m.morgue.pending} value={nf(enAttente)} icon={UI_ICONS.clock} tint={enAttente > 0 ? "amber" : "gray"} />
      </div>

      {/* --- vue du service, et l'actualisation en bout de ligne ------------------ */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<Vue>
          label={s.mg_view_label}
          value={tab}
          onChange={setTab}
          options={[
            { value: "sites", label: m.morgue.tab_sites, count: actifs.length },
            { value: "bodies", label: m.morgue.tab_bodies, count: records.length },
          ]}
        />
        <span className="ms-auto">
          <IconButton icon={UI_ICONS.refresh} label={m.morgue.refresh} onClick={refresh} />
        </span>
      </div>

      {tab === "sites" && (
        <>
          {/* --- filtres des sites ------------------------------------------- */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {/* Les puces défilent sur une ligne au téléphone plutôt que de se replier.
                La marge négative reprend la marge de la page (12 px), pas plus. */}
            <div role="group" aria-label={s.mg_level_filter} className="-mx-3 flex min-w-0 gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
              <button type="button" className={choiceCls(levelFilter === "")} onClick={() => setLevelFilter("")} aria-pressed={levelFilter === ""}>
                {m.morgue.filter_level_all}
                <span className="font-normal tabular-nums">{nf(actifs.length)}</span>
              </button>
              {(["regional", "city", "mobile"] as SiteLevel[]).map((l) => (
                <button key={l} type="button" className={choiceCls(levelFilter === l)} onClick={() => setLevelFilter(levelFilter === l ? "" : l)} aria-pressed={levelFilter === l}>
                  {levelLabel[l]}
                  <span className="font-normal tabular-nums">{nf(parEchelon(l))}</span>
                </button>
              ))}
            </div>
            <div className="ms-auto flex flex-wrap items-center gap-2 max-sm:w-full">
              <select className={`${FIELD} max-sm:flex-1 sm:w-auto`} value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)} aria-label={m.morgue.filter_region_all}>
                <option value="">{m.morgue.filter_region_all}</option>
                {regions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <div className="relative max-sm:w-full sm:w-[240px]">
                <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
                <input className={`${FIELD} ps-9`} type="search" placeholder={m.morgue.search_ph} aria-label={m.morgue.search_ph} value={siteQuery} onChange={(e) => setSiteQuery(e.target.value)} />
              </div>
            </div>
          </div>
          {/* Ce que le filtre laisse voir, puis les gestes du service. */}
          {(filtreSites || actionsService) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {filtreSites && (
                <p className="flex items-center gap-3 text-xs tabular-nums text-fg-2" aria-live="polite">
                  {tpl(s.mg_shown, { n: nf(nbSitesVisibles), total: nf(actifs.length) })}
                  <button type="button" className={RESET} onClick={() => { setRegionFilter(""); setLevelFilter(""); setSiteQuery(""); }}>
                    {s.hn_reset_filters}
                  </button>
                </p>
              )}
              {actionsService}
            </div>
          )}

          {/* --- sites, par région -------------------------------------------- */}
          {groupes.length === 0 && <EmptyState carte label={actifs.length === 0 && !loaded ? s.mg_loading : m.morgue.no_site} />}
          {/* Une région d'un seul site n'occupe qu'une colonne : en pleine
              largeur, quatre régions faisaient quatre écrans presque vides. */}
          <div className="grid grid-cols-1 items-start gap-x-3 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
          {groupes.map(([region, sites]) => (
            <section key={region} className={`flex min-w-0 flex-col gap-2 ${sites.length >= 3 ? "md:col-span-2 xl:col-span-3" : sites.length === 2 ? "md:col-span-2" : ""}`}>
              <h2 className="surtitre">
                <span dir="auto">{region}</span> <span className="tabular-nums">· {nf(sites.length)}</span>
              </h2>
              <ul className={`grid grid-cols-1 gap-3 ${sites.length >= 3 ? "md:grid-cols-2 xl:grid-cols-3" : sites.length === 2 ? "md:grid-cols-2" : ""}`}>
                {sites.map((site) => {
                  const presents = presentBodies(site, records);
                  const pct = site.capacity > 0 ? Math.round((presents / site.capacity) * 100) : 0;
                  const attente = records.filter((r) => r.mid === site.id && r.pendingReceipt).length;
                  const echelon = levelOf(site);
                  const hosp = hospitalOf(site);
                  return (
                    <li key={site.id} className="carte relative flex flex-col gap-3 p-4 transition-[border-color,box-shadow] duration-150 focus-within:border-sec/50 hover:border-sec/50 hover:shadow-raised">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          {/* L'échelon est une catégorie, pas un état : il se lit en clair, sans couleur. */}
                          <p className="surtitre truncate">{levelLabel[echelon]}</p>
                          <h3 className="mt-0.5 break-words text-sm font-semibold leading-snug text-fg">
                            {/* Le titre porte l'ouverture de la fiche et couvre la carte. */}
                            <button
                              type="button"
                              onClick={() => setOpenSite(site.id)}
                              title={m.morgue.open_detail}
                              className="text-start outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]"
                            >
                              <span dir="auto">{site.nom}</span>
                            </button>
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-fg-2">
                            {site.ville}
                            {site.province && site.province !== site.ville ? ` · ${site.province}` : ""}
                            {site.type ? ` · ${m.morgue.types[site.type]}` : ""}
                            {site.deployment?.incidentId ? ` · ${site.deployment.incidentId}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 pt-0.5">
                          <Pill tone={MORGUE_SITE_TONES[site.statut]} label={m.resp.morgue_statut[site.statut]} />
                        </span>
                      </div>

                      <p className="flex items-center gap-1.5 text-xs text-fg-2">
                        <Icon path={NAV_ICONS.hospitals} size={13} className="shrink-0 text-fg-3" />
                        <span dir="auto" className="truncate [text-align:match-parent]">{hosp ? `${m.morgue.attached} ${hosp.nom}` : m.morgue.not_attached}</span>
                      </p>

                      <Gauge label={m.morgue.present} value={presents} total={site.capacity} pct={pct} />

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-xs text-fg-2">
                        <span className="tabular-nums">{tpl(s.mg_staff_n, { n: nf(site.staff) })}</span>
                        {attente > 0 && <Pill tone="amber" label={tpl(s.mg_pending_n, { n: nf(attente) })} />}
                        {/* Au-dessus de la cible de la carte : ces gestes restent distincts. */}
                        <span className="relative z-10 ms-auto flex flex-wrap items-center justify-end gap-1">
                          {presents > 0 && (
                            <button type="button" onClick={() => { setSiteFilter(site.id); setTab("bodies"); }} className={`btn-discret ${ROW_BTN} text-accent`}>
                              {tpl(s.mg_see_bodies, { n: nf(presents) })}
                            </button>
                          )}
                          {canWrite && echelon === "mobile" && (
                            <button type="button" onClick={() => setRecalling(site)} className={`btn-discret ${ROW_BTN}`}>
                              {m.morgue.recall}
                            </button>
                          )}
                          {role === "resp_morgue" && (
                            <Link href={HREF.myrespManage} className={`btn-discret ${ROW_BTN} text-accent`}>
                              {m.morgue.open_site}
                            </Link>
                          )}
                          {site.ll && <IconButton icon={NAV_ICONS.map} label={`${m.morgue.map} — ${site.nom}`} onClick={() => sur(site)} />}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          </div>
        </>
      )}

      {tab === "bodies" && (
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

          {actionsService && <div className="flex flex-wrap items-center gap-2">{actionsService}</div>}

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

      {siteOuvert && <MorgueDetailModal site={siteOuvert} records={records} onClose={() => setOpenSite(null)} onChanged={refresh} />}
      {adding && <AddMorgueModal onClose={() => setAdding(false)} onDone={() => { setAdding(false); refresh(); }} />}
      {deploying && <DeployMobileModal onClose={() => setDeploying(false)} onDone={() => { setDeploying(false); refresh(); }} />}
      {detail && <RecordDetailModal record={detail} sites={morgues} onClose={() => setDetail(null)} />}
      {identifying && <IdentifyModal record={identifying} onClose={() => setIdentifying(null)} onDone={() => { setIdentifying(null); refresh(); }} />}
      {transferring && <TransferModal record={transferring} sites={morgues} records={records} onClose={() => setTransferring(null)} onDone={() => { setTransferring(null); refresh(); }} />}

      <Modal open={!!recalling} onClose={() => setRecalling(null)} size="sm" title={m.morgue.recall}>
        <div className="flex flex-col gap-4">
          <p className="text-sm leading-relaxed text-fg-2">
            <strong dir="auto" className="block font-semibold text-fg [text-align:match-parent]">{recalling?.nom}</strong>
            {m.morgue.recall_confirm}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-discret cible-tactile text-sm" onClick={() => setRecalling(null)}>{m.resp.cancel}</button>
            <button type="button" className="btn-danger cible-tactile text-sm" onClick={() => recalling && void replier(recalling)}>
              {m.morgue.recall}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
