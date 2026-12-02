"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import { labelValue, tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { isSuperAdmin } from "@/lib/roles";
import type { Tracker, TrackerSource, TrackerTargetKind } from "@/lib/tracking/tracker";
import { TRACKER_TARGET_KINDS, contactAge, isStale } from "@/lib/tracking/tracker";
import { startSharing, stopSharing, useShare } from "@/lib/tracking/share";
import { Alerte, Compteur, ETAT_TEXTE, GRILLE_CARTES, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";

// ============================================================================
// Traceurs GPS FMC920 (lot N-2)
//
// CE QUE CET ÉCRAN EST. Le registre des boîtiers — et le registre n'est pas un
// inventaire : c'est la LISTE BLANCHE de l'écouteur TCP. Le protocole Teltonika
// ne porte ni secret ni certificat ; l'IMEI est la seule identité présentée, et
// un IMEI absent d'ici est refusé à la poignée de main (ADR 0008). Déclarer un
// traceur, c'est autoriser un boîtier à écrire dans la carte de l'état-major.
// L'écran le dit, parce qu'un opérateur qui croit ranger un inventaire ne
// mesure pas ce qu'il accorde.
//
// DEUX DATES, JAMAIS FONDUES. `last` est la dernière position EXPLOITABLE ;
// `lastSeenAt` le dernier contact, fix ou non. Un boîtier peut émettre
// fidèlement depuis un sous-sol sans jamais se localiser : le confondre avec un
// boîtier muet enverrait chercher une panne qui n'existe pas.
//
// DEUX SOURCES (ADR 0008, révision) : le boîtier FMC920 (IMEI, entrée TCP) et
// le PARTAGE PAR L'APPLICATION — le téléphone d'un compte, qui ne peut verser
// que sa propre position sur son partage déclaré. La carte « Ma position »
// pilote ce partage pour le compte connecté.
// ============================================================================

/** Rafraîchissement de la liste. Le FMC920 émet typiquement toutes les 30 s. */
const REFRESH_MS = 20_000;

/** Périmètre de la liste : les traceurs en service, ou tous, archivés compris. */
type Perimetre = "actifs" | "tous";

const LABEL = "mb-1 block text-xs font-medium text-fg-2";
const AIDE = "mt-1 text-xs leading-snug text-fg-3";
const BOUTON_ICONE =
  "cible-tactile inline-flex items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40";

export default function TraceursPage() {
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const n = useNombre();
  const role = useArgos((s) => s.role);

  const [list, setList] = useState<Tracker[]>([]);
  const [archives, setArchives] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [declarer, setDeclarer] = useState<false | "device" | "app">(false);
  const [edite, setEdite] = useState<Tracker | null>(null);
  const [aSupprimer, setASupprimer] = useState<Tracker | null>(null);
  const [mien, setMien] = useState<Tracker | null | undefined>(undefined);
  const [q, setQ] = useState("");

  const canDelete = isSuperAdmin(role);

  // Mon partage : lu à part, parce qu'un compte de terrain n'a pas forcément le droit de voir le registre.
  const chargerMien = useCallback(async () => {
    const { data } = await api.getMyTracker();
    setMien(data?.tracker ?? null);
  }, []);
  useEffect(() => { void chargerMien(); }, [chargerMien]);

  const charger = useCallback(async () => {
    const { data, error } = await api.getTrackers(archives);
    if (error) {
      setErreur(t.trk_load_failed);
    } else {
      setErreur(null);
      setList(data ?? []);
    }
    setChargement(false);
  }, [archives, t]);

  useEffect(() => {
    void charger();
    // Relance périodique : sans elle l'écran fige la situation au chargement,
    // ce qui est exactement le contraire de ce qu'on attend d'un suivi.
    const timer = setInterval(() => void charger(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [charger]);

  const compte = useMemo(
    () => ({
      total: list.length,
      localises: list.filter((x) => x.last).length,
      muets: list.filter((x) => isStale(x)).length,
    }),
    [list],
  );
  const vus = useMemo(() => {
    const motif = q.trim().toLocaleLowerCase();
    if (!motif) return list;
    return list.filter((x) => `${x.label} ${x.imei} ${x.account ?? ""} ${x.target?.id ?? ""} ${x.incidentId ?? ""}`.toLocaleLowerCase().includes(motif));
  }, [list, q]);

  const enLecture = chargement && list.length === 0;
  const chiffre = (v: number) => (enLecture ? "—" : n(v));
  const perimetres: SegmentedOption<Perimetre>[] = [
    { value: "actifs", label: c.trackers.scope_active },
    { value: "tous", label: c.trackers.scope_all },
  ];

  // Le report sur la carte viendra avec la couche de traceurs — un bouton qui
  // n'irait nulle part serait pire que son absence.

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={c.trackers.kpi_declared} value={chiffre(compte.total)} icon={UI_ICONS.tracker} tint="gray" />
        <StatTile label={c.trackers.kpi_located} value={chiffre(compte.localises)} icon={UI_ICONS.target} tint="green" />
        <StatTile label={c.trackers.kpi_no_fix} value={chiffre(compte.total - compte.localises)} icon={UI_ICONS.eyeOff} tint="gray" />
        <StatTile label={c.trackers.kpi_silent} value={chiffre(compte.muets)} icon={UI_ICONS.alert} tint={compte.muets > 0 ? "danger" : "gray"} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={perimetres} value={archives ? "tous" : "actifs"} onChange={(v) => setArchives(v === "tous")} label={c.trackers.scope} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={c.trackers.search} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          <Compteur n={vus.length} total={list.length} />
          <button className="btn-primaire text-sm max-sm:w-full" onClick={() => setDeclarer("device")}>
            <Icon path={UI_ICONS.plus} size={15} />
            {t.trk_declare}
          </button>
        </div>
      </div>

      {/* Ce que la déclaration ENGAGE, dit à l'endroit où on la fait. Reléguer
          cet avertissement dans une note laisserait croire à un rangement. */}
      <p className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[13px] leading-snug text-fg-2">
        <Icon path={UI_ICONS.shield} size={15} className={`mt-0.5 shrink-0 ${ETAT_TEXTE.tendu}`} />
        <span className="min-w-0">{t.trk_whitelist_note}</span>
      </p>

      {/* --- ma position : le partage du compte connecté ------------------------ */}
      <MaPosition mien={mien} onDeclare={() => setDeclarer("app")} />

      {erreur && <Alerte vif>{erreur}</Alerte>}

      <section aria-labelledby="registre-traceurs">
        <h2 id="registre-traceurs" className="sr-only">
          {c.trackers.registry}
        </h2>
        {enLecture ? (
          <div className={GRILLE_CARTES} role="status" aria-busy="true">
            <span className="sr-only">{c.loading}</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className="carte h-[132px] animate-pulse motion-reduce:animate-none" aria-hidden />
            ))}
          </div>
        ) : list.length === 0 ? (
          <EmptyState carte label={t.trk_none}>
            {/* Pas de second bouton ici : « Déclarer un traceur » est déjà dans la barre, juste au-dessus. */}
            <span className="mx-auto mt-1.5 block max-w-md leading-relaxed">{t.trk_none_hint}</span>
          </EmptyState>
        ) : vus.length === 0 ? (
          <EmptyState carte label={m.common.none} />
        ) : (
          <ul className={GRILLE_CARTES}>
            {vus.map((x) => (
              <CarteTraceur key={x.id} tracker={x} onEdit={() => setEdite(x)} onDelete={canDelete ? () => setASupprimer(x) : undefined} />
            ))}
          </ul>
        )}
      </section>

      {declarer && (
        <FormulaireTraceur
          sourceInitiale={declarer}
          onClose={() => setDeclarer(false)}
          onDone={async () => {
            setDeclarer(false);
            await Promise.all([charger(), chargerMien()]);
          }}
        />
      )}
      {edite && (
        <FormulaireTraceur
          tracker={edite}
          onClose={() => setEdite(null)}
          onDone={async () => {
            setEdite(null);
            await Promise.all([charger(), chargerMien()]);
          }}
        />
      )}
      {aSupprimer && (
        <SuppressionTraceur
          tracker={aSupprimer}
          onClose={() => setASupprimer(null)}
          onDone={async () => {
            setASupprimer(null);
            await Promise.all([charger(), chargerMien()]);
          }}
        />
      )}
    </div>
  );
}

// --- suppression définitive : demandée, puis confirmée -------------------------

/**
 * La suppression ne se rattrape pas : elle se confirme, le traceur nommé dans
 * le titre et la conséquence écrite. Un refus du serveur est dit et laisse la
 * fenêtre ouverte — le traceur est toujours au registre.
 */
function SuppressionTraceur({ tracker, onClose, onDone }: { tracker: Tracker; onClose: () => void; onDone: () => Promise<void> }) {
  const t = useDict();
  const c = useModules().capacite;
  const showToast = useArgos((s) => s.showToast);
  const [busy, setBusy] = useState(false);

  const supprimer = async () => {
    if (busy) return;
    setBusy(true);
    const { error } = await api.deleteTracker(tracker.id).catch(() => ({ error: true }));
    if (error) {
      showToast(c.trackers.delete_failed);
      setBusy(false);
      return;
    }
    showToast(c.trackers.deleted);
    await onDone();
  };

  return (
    <Modal open title={tpl(c.trackers.delete_title, { nom: tracker.label })} onClose={busy ? () => {} : onClose} size="sm">
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-fg-2">{c.trackers.delete_text}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          <button type="button" className="btn-danger cible-tactile text-sm" onClick={() => void supprimer()} disabled={busy}>
            <Icon path={UI_ICONS.trash} size={15} />
            {busy ? c.trackers.deleting : t.act_delete}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// --- ma position : le partage du compte connecté ------------------------------

/**
 * Le compte connecté pilote ici SON partage : démarrer, arrêter, voir la
 * dernière position envoyée. Sans partage déclaré, un seul geste : le déclarer
 * (le formulaire s'ouvre prérempli). Un partage archivé se lit, ne se relance
 * pas d'ici — c'est au registre de le réactiver.
 */
function MaPosition({ mien, onDeclare }: { mien: Tracker | null | undefined; onDeclare: () => void }) {
  const t = useDict();
  const { n, time } = useFormat();
  const share = useShare();
  if (mien === undefined) return null;
  const actif = share.active && share.trackerId === mien?.id;
  const erreurs: Record<NonNullable<typeof share.error>, string> = {
    unsupported: t.trk_share_unsupported, geo: t.trk_share_err_geo, send: t.trk_share_err_send, archived: t.trk_share_archived,
  };
  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="ma-position">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${actif ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-surface-3 text-fg-2"}`}
          aria-hidden="true"
        >
          <Icon path={UI_ICONS.tracker} size={17} />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 id="ma-position" className="text-sm font-semibold text-fg">
            {t.trk_share_title}
          </h2>
          <p className="mt-0.5 text-xs leading-snug text-fg-2">{mien ? (mien.archived ? t.trk_share_archived : t.trk_share_hint) : t.trk_share_none}</p>
        </div>
        {mien ? (
          !mien.archived && (
            <button className="btn-secondaire text-sm max-sm:w-full" onClick={() => (actif ? stopSharing() : startSharing(mien.id))} aria-pressed={actif}>
              <Icon path={actif ? UI_ICONS.pause : UI_ICONS.play} size={14} />
              {actif ? t.trk_share_stop : t.trk_share_start}
            </button>
          )
        ) : (
          <button className="btn-secondaire text-sm max-sm:w-full" onClick={onDeclare}>
            {t.trk_share_declare}
          </button>
        )}
      </div>
      {mien && !mien.archived && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs tabular-nums">
          <Pill tone={actif ? "green" : "gray"} label={actif ? t.trk_share_on : t.trk_share_off} />
          <span className="text-fg-2">
            {labelValue(t, t.trk_share_last, share.lastAt ? time(share.lastAt) : "—")}
            {share.sent > 0 ? ` (${n(share.sent)})` : ""}
          </span>
          {/* Chasse fixe sur les seuls codes : un libellé peut être écrit en arabe. */}
          <span className="min-w-0 break-words text-fg-3">
            <span dir="auto">{mien.label}</span>
            {mien.target && (
              <>
                {" · "}
                {t[`trk_kind_${mien.target.kind}` as const]} <span className="font-mono">{mien.target.id}</span>
              </>
            )}
            {mien.incidentId && (
              <>
                {" · "}
                <span className="font-mono">{mien.incidentId}</span>
              </>
            )}
          </span>
          {share.error && (
            <span role="alert" className={`font-semibold ${ETAT_TEXTE.critique}`}>
              {erreurs[share.error]}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

// --- une carte de traceur ----------------------------------------------------

function CarteTraceur({
  tracker,
  onEdit,
  onDelete,
}: {
  tracker: Tracker;
  onEdit: () => void;
  /** Demande de suppression (elle se confirme ensuite) ; absente pour qui n'en a pas le droit. */
  onDelete?: () => void;
}) {
  const t = useDict();
  const c = useModules().capacite;
  const n = useNombre();
  const muet = isStale(tracker);
  const age = contactAge(tracker);

  return (
    // Un traceur retiré du service reste lisible, mais se voit retiré : contour
    // en pointillé et fond en retrait, sans baisser le contraste du texte.
    <li className={`carte flex flex-col gap-3 p-4 ${tracker.archived ? "border-dashed bg-surface-2 shadow-none" : ""}`}>
      <div className="flex items-start gap-3">
        {/* La flèche porte le CAP relevé : sans elle, deux moyens au même point
            se lisent identiques alors qu'ils vont en sens opposés. */}
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tracker.last ? "bg-sec/10 text-sec" : "bg-surface-3 text-fg-2"}`}
          aria-hidden="true"
        >
          {tracker.last ? (
            <svg width={18} height={18} viewBox="0 0 24 24" style={{ transform: `rotate(${tracker.last.headingDeg}deg)` }}>
              <path d="M12 3l7 17-7-4-7 4z" fill="currentColor" />
            </svg>
          ) : (
            <Icon path={UI_ICONS.tracker} size={17} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <h3 dir="auto" className="truncate text-sm font-semibold text-fg [text-align:match-parent]" title={tracker.label}>
            {tracker.label}
          </h3>
          {/* Chasse fixe sur le matricule ou l'IMEI seulement, pas sur le mot qui les précède. */}
          <p className="mt-0.5 truncate text-xs text-fg-2">
            {tracker.source === "app" ? (
              <>
                {t.trk_app_badge} · <span className="font-mono">{tracker.account ?? ""}</span>
              </>
            ) : (
              <span className="font-mono tabular-nums">{tracker.imei}</span>
            )}
          </p>
        </div>

        <div className="-me-1.5 -mt-1 flex shrink-0 gap-0.5">
          <button className={BOUTON_ICONE} title={t.act_edit} aria-label={`${t.act_edit} — ${tracker.label}`} onClick={onEdit}>
            <Icon path={UI_ICONS.edit} size={15} />
          </button>
          {onDelete && (
            <button
              className={`${BOUTON_ICONE} hover:!text-red-700 dark:hover:!text-danger-400`}
              title={t.act_delete}
              aria-label={`${t.act_delete} — ${tracker.label}`}
              onClick={onDelete}
            >
              <Icon path={UI_ICONS.trash} size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Rattachement et engagement, quand ils sont connus. */}
      {(tracker.target || tracker.incidentId || tracker.archived || muet) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {/* « Muet » est écrit : la couleur de la date ne suffirait pas à le dire. */}
          {muet && <Pill tone="red" label={c.trackers.silent} />}
          {tracker.archived && <Pill tone="gray" label={t.tab_archived} />}
          {tracker.target && (
            <span className="rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-fg-2">
              {t[`trk_kind_${tracker.target.kind}` as const]} · <span dir="auto">{tracker.target.id}</span>
            </span>
          )}
          {tracker.incidentId && (
            <Link
              href={incidentHref(tracker.incidentId)}
              className="rounded-md bg-accent-fill/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent transition-colors hover:bg-accent-fill/25"
            >
              {tracker.incidentId}
            </Link>
          )}
        </div>
      )}

      {/* --- état : les DEUX dates, jamais fondues --------------------------- */}
      <div className="mt-auto border-t border-line pt-3 text-xs leading-relaxed">
        {tracker.last ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-fg-2">
            <span className="font-mono text-fg">
              {tracker.last.ll[1].toFixed(5)}, {tracker.last.ll[0].toFixed(5)}
            </span>
            <span className="font-semibold">{tpl(c.trackers.speed, { v: n(tracker.last.speedKmh) })}</span>
            <span className="text-fg-3">
              {tracker.last.satellites} {t.trk_sats}
            </span>
          </div>
        ) : (
          // L'absence de fix est DITE. Un blanc se lirait comme une donnée
          // manquante, alors que c'est un fait sur le boîtier.
          <p className="text-fg-2">{t.trk_no_fix}</p>
        )}
        <p className={`mt-0.5 ${muet ? `font-semibold ${ETAT_TEXTE.critique}` : "text-fg-3"}`}>
          {tracker.lastSeenAt ? `${t.trk_last_seen} ${age}` : t.trk_never_seen}
        </p>
      </div>
    </li>
  );
}

// --- déclaration / modification ---------------------------------------------

function FormulaireTraceur({
  tracker,
  sourceInitiale = "device",
  onClose,
  onDone,
}: {
  tracker?: Tracker;
  sourceInitiale?: TrackerSource;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const t = useDict();
  const sessionUser = useArgos((s) => s.sessionUser);
  const incidents = useArgos((s) => s.incidents);
  const modif = !!tracker;
  const [source, setSource] = useState<TrackerSource>(tracker?.source ?? sourceInitiale);
  const [imei, setImei] = useState(tracker?.source === "app" ? "" : tracker?.imei ?? "");
  const [account, setAccount] = useState(tracker?.account ?? sessionUser?.matricule ?? "");
  const [label, setLabel] = useState(tracker?.label ?? "");
  const [kind, setKind] = useState<TrackerTargetKind | "">(tracker?.target?.kind ?? "");
  const [targetId, setTargetId] = useState(tracker?.target?.id ?? "");
  const [incidentId, setIncidentId] = useState(tracker?.incidentId ?? "");
  const [archived, setArchived] = useState(tracker?.archived ?? false);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const imeiOk = /^\d{15}$/.test(imei);
  // Partage par l'application : sans compte saisi, le serveur prend celui qui déclare.
  const identiteOk = source === "app" ? true : imeiOk;
  const valide = identiteOk && label.trim().length > 0 && (kind === "" || targetId.trim().length > 0);
  // Les incidents à proposer : les actifs, plus celui déjà rattaché (même archivé), pour ne pas le perdre.
  const choixIncidents = incidents.filter((i) => !i.archived || i.id === incidentId);

  const enregistrer = async () => {
    if (!valide || busy) return;
    setBusy(true);
    setErreur(null);
    const target = kind === "" ? undefined : { kind, id: targetId.trim() };
    const res = modif
      ? await api.updateTracker(tracker.id, {
          label: label.trim(),
          ...(target ? { target } : {}),
          ...(incidentId.trim() ? { incidentId: incidentId.trim() } : {}),
          archived,
        })
      : await api.declareTracker({
          source,
          ...(source === "app" ? (account.trim() ? { account: account.trim() } : {}) : { imei }),
          label: label.trim(),
          ...(target ? { target } : {}),
          ...(incidentId.trim() ? { incidentId: incidentId.trim() } : {}),
        });
    if (res.error) {
      // 400 = IMEI mal formé ou déjà déclaré, ou compte partageant déjà ; les deux se corrigent au clavier.
      setErreur(res.response.status === 400 ? (source === "app" ? t.trk_account_taken : t.trk_imei_taken) : t.trk_save_failed);
      setBusy(false);
      return;
    }
    await onDone();
  };

  return (
    <Modal open title={modif ? t.trk_edit_title : t.trk_declare_title} onClose={busy ? () => {} : onClose} size="md">
      <div className="flex flex-col gap-4">
        {/* La source se choisit à la déclaration ; elle ne se change pas ensuite (c'est l'identité du traceur). */}
        {!modif && (
          <fieldset>
            <legend className={LABEL}>{t.trk_source}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(["device", "app"] as TrackerSource[]).map((k) => (
                <label
                  key={k}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors ${
                    source === k ? "border-accent bg-accent-fill/10" : "border-line hover:border-line-strong"
                  }`}
                >
                  <input type="radio" name="trk-source" className="mt-0.5 accent-accent-fill" checked={source === k} onChange={() => { setSource(k); setErreur(null); }} disabled={busy} />
                  <span className="text-[13px] leading-snug">
                    <span className="block font-semibold text-fg">{k === "device" ? t.trk_source_device : t.trk_source_app}</span>
                    <span className="mt-0.5 block text-xs text-fg-2">{k === "device" ? t.trk_source_device_help : t.trk_source_app_help}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {source === "app" ? (
          <div>
            <label htmlFor="trk-account" className={LABEL}>
              {t.trk_account}
            </label>
            <input
              id="trk-account"
              value={account}
              placeholder={sessionUser?.matricule ?? ""}
              onChange={(e) => setAccount(e.target.value.trim().toLowerCase())}
              disabled={modif || busy}
              autoComplete="off"
              aria-describedby="trk-account-aide"
              className="input-champ w-full font-mono text-base md:text-sm"
            />
            <p id="trk-account-aide" className={AIDE}>
              {t.trk_account_help}
            </p>
          </div>
        ) : (
          <div>
            <label htmlFor="trk-imei" className={LABEL}>
              {t.trk_imei}
            </label>
            <input
              id="trk-imei"
              value={imei}
              onChange={(e) => setImei(e.target.value.replace(/\D/g, "").slice(0, 15))}
              // L'IMEI ne se modifie pas : il EST l'identité présentée par le
              // boîtier. Le changer reviendrait à créer un autre traceur — et à
              // laisser l'ancien admis sans que personne l'ait voulu.
              disabled={modif || busy}
              inputMode="numeric"
              autoComplete="off"
              placeholder="356307042441013"
              aria-describedby="trk-imei-aide"
              aria-invalid={imei !== "" && !imeiOk}
              className={`input-champ w-full font-mono text-base tracking-wider md:text-sm ${imei && !imeiOk ? "border-danger-500/70" : ""}`}
            />
            <p id="trk-imei-aide" className={AIDE}>
              {modif ? t.trk_imei_locked : t.trk_imei_help}
            </p>
          </div>
        )}

        <div>
          <label htmlFor="trk-label" className={LABEL}>
            {t.trk_label}
          </label>
          <input
            id="trk-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            disabled={busy}
            maxLength={60}
            placeholder={t.trk_label_ph}
            className="input-champ w-full text-base md:text-sm"
          />
        </div>

        <fieldset>
          <legend className={LABEL}>{t.trk_target}</legend>
          <div className="flex gap-2">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as TrackerTargetKind | "")}
              disabled={busy}
              aria-label={t.trk_target_kind}
              className="input-champ w-[46%] text-base md:text-sm"
            >
              <option value="">{t.trk_target_none}</option>
              {TRACKER_TARGET_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t[`trk_kind_${k}` as const]}
                </option>
              ))}
            </select>
            <input
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              disabled={busy || kind === ""}
              placeholder={t.trk_target_id}
              aria-label={t.trk_target_id}
              className="input-champ min-w-0 flex-1 font-mono text-base placeholder:font-sans md:text-sm"
            />
          </div>
        </fieldset>

        <div>
          <label htmlFor="trk-inc" className={LABEL}>
            {t.trk_incident}
          </label>
          {/* L'incident se choisit par son nom : le moyen est déployé SUR une opération, pas sur un identifiant. */}
          <select id="trk-inc" value={incidentId} onChange={(e) => setIncidentId(e.target.value)} disabled={busy} className="input-champ w-full text-base md:text-sm">
            <option value="">{t.trk_incident_none}</option>
            {choixIncidents.map((i) => (
              <option key={i.id} value={i.id}>
                {i.titre} — {i.id}
              </option>
            ))}
          </select>
        </div>

        {modif && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} disabled={busy} className="mt-0.5 h-4 w-4 accent-accent-fill" />
            <span className="text-[13px] leading-snug">
              <span className="block font-semibold text-fg">{t.trk_archive}</span>
              <span className="mt-0.5 block text-xs text-fg-2">{t.trk_archive_help}</span>
            </span>
          </label>
        )}

        {erreur && <Alerte vif>{erreur}</Alerte>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-discret cible-tactile text-sm" onClick={onClose} disabled={busy}>
            {t.cancel}
          </button>
          <button className="btn-primaire text-sm" onClick={() => void enregistrer()} disabled={!valide || busy}>
            {busy ? t.trk_saving : modif ? t.save : t.trk_declare}
          </button>
        </div>
      </div>
    </Modal>
  );
}
