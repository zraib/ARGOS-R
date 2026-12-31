"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { StatTile } from "@/components/ui/StatTile";
import { UI_ICONS } from "@/lib/icons";
import { HREF, incidentHref } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { isSuperAdmin } from "@/lib/roles";
import { useHeldSides } from "@/lib/useHeldSides";
import { useCan } from "@/lib/usePermissions";
import { SideMark } from "@/components/console";
import type { Tracker } from "@/lib/tracking/tracker";
import { TRACKERS_POLL_MS, contactAge, isStale, onMap, trackedName } from "@/lib/tracking/tracker";
import { useShare } from "@/lib/tracking/share";
import { useShareError, useShareToggle } from "@/components/shell/ShareMenuItem";
import { DeleteTrackerModal } from "./_parts/DeleteTrackerModal";
import { TrackerModal } from "./_parts/TrackerModal";
import { Alerte, Compteur, ETAT_TEXTE, GRILLE_CARTES, Recherche, useNombre } from "@/components/opsnet/OpsnetParts";
import { useOpens } from "@/lib/useNavContext";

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

/** Périmètre de la liste : les traceurs en service, ou tous, archivés compris. */
type Perimetre = "actifs" | "tous";

const BOUTON_ICONE =
  "cible-tactile inline-flex items-center justify-center rounded-lg p-1.5 text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg disabled:opacity-40";

/** `useSearchParams` demande une frontière de chargement : la page l'enveloppe. */
export default function TraceursPage() {
  return (
    <Suspense fallback={null}>
      <Registre />
    </Suspense>
  );
}

function Registre() {
  const ouvert = useSearchParams().get("traceur");
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const n = useNombre();
  const role = useArgos((s) => s.role);

  const [list, setList] = useState<Tracker[]>([]);
  const [archives, setArchives] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [declarer, setDeclarer] = useState(false);
  const [edite, setEdite] = useState<Tracker | null>(null);
  const [aSupprimer, setASupprimer] = useState<Tracker | null>(null);
  const [mien, setMien] = useState<Tracker | null | undefined>(undefined);
  const [q, setQ] = useState("");

  const canDelete = isSuperAdmin(role);
  const canDeclare = useCan("tracking:create");
  const canEdit = useCan("tracking:update");
  // Un moyen de l'autre côté se lit ; seul son côté le règle.
  const sides = useHeldSides();

  // Mon partage : lu à part, parce qu'un compte de terrain n'a pas forcément le droit de voir le registre.
  const chargerMien = useCallback(async () => {
    const { data } = await api.getMyTracker();
    setMien(data?.tracker ?? null);
  }, []);
  const relireMien = useCallback(() => void chargerMien(), [chargerMien]);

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
    const timer = setInterval(() => void charger(), TRACKERS_POLL_MS);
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
    return list.filter((x) => `${x.label} ${x.imei} ${x.account ?? ""} ${x.target?.id ?? ""} ${x.means?.label ?? ""} ${x.means?.holderName ?? ""} ${x.incidentId ?? ""}`.toLocaleLowerCase().includes(motif));
  }, [list, q]);

  const enLecture = chargement && list.length === 0;
  const chiffre = (v: number) => (enLecture ? "—" : n(v));
  const perimetres: SegmentedOption<Perimetre>[] = [
    { value: "actifs", label: c.trackers.scope_active },
    { value: "tous", label: c.trackers.scope_all },
  ];

  return (
    <div className="flex flex-col gap-4">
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
          {canDeclare && (
            <button className="btn-primaire text-sm max-sm:w-full" onClick={() => setDeclarer(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.trk_declare}
            </button>
          )}
        </div>
      </div>

      {/* Ce que la déclaration ENGAGE, dit à l'endroit où on la fait. Reléguer
          cet avertissement dans une note laisserait croire à un rangement. */}
      {canDeclare && (
        <p className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[13px] leading-snug text-fg-2">
          <Icon path={UI_ICONS.shield} size={15} className={`mt-0.5 shrink-0 ${ETAT_TEXTE.tendu}`} />
          <span className="min-w-0">{t.trk_whitelist_note}</span>
        </p>
      )}

      {/* --- ma position : le partage du compte connecté ------------------------ */}
      <MaPosition mien={mien} reread={relireMien} />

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
            {canDeclare && <span className="mx-auto mt-1.5 block max-w-md leading-relaxed">{t.trk_none_hint}</span>}
          </EmptyState>
        ) : vus.length === 0 ? (
          <EmptyState carte label={m.common.none} />
        ) : (
          <ul className={GRILLE_CARTES}>
            {vus.map((x) => (
              <CarteTraceur key={x.id} tracker={x} focused={x.id === ouvert} onEdit={canEdit && sides.includes(x.side) ? () => setEdite(x) : undefined} onDelete={canDelete ? () => setASupprimer(x) : undefined} />
            ))}
          </ul>
        )}
      </section>

      {declarer && (
        <TrackerModal
          trackers={list}
          onClose={() => setDeclarer(false)}
          onDone={async () => {
            setDeclarer(false);
            await Promise.all([charger(), chargerMien()]);
          }}
        />
      )}
      {edite && (
        <TrackerModal
          trackers={list}
          tracker={edite}
          onClose={() => setEdite(null)}
          onDone={async () => {
            setEdite(null);
            await Promise.all([charger(), chargerMien()]);
          }}
        />
      )}
      {aSupprimer && (
        <DeleteTrackerModal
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

// --- ma position : le partage du compte connecté ------------------------------

/**
 * Le compte connecté pilote ici SON partage, du même geste que dans le menu du
 * compte. Un partage retiré du service se lit, ne se relance pas d'ici : c'est
 * au registre de le réactiver.
 */
function MaPosition({ mien, reread }: { mien: Tracker | null | undefined; reread: () => void }) {
  const t = useDict();
  const d = useModules().suivi.share;
  const { n, time } = useFormat();
  const share = useShare();
  const why = useShareError()(share.error);
  const { active, busy, toggle } = useShareToggle();
  // Ouvert ou arrêté d'ici ou du menu, le registre a changé : on relit le sien.
  useEffect(reread, [active, reread]);
  if (mien === undefined) return null;
  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="ma-position">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${active ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-surface-3 text-fg-2"}`}
          aria-hidden="true"
        >
          <Icon path={UI_ICONS.tracker} size={17} />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 id="ma-position" className="text-sm font-semibold text-fg">
            {t.trk_share_title}
          </h2>
          <p className="mt-0.5 text-xs leading-snug text-fg-2">{mien?.archived ? t.trk_share_archived : mien?.target?.kind === "unit" ? d.hint_unit : d.hint}</p>
        </div>
        {!mien?.archived && (
          <button className="btn-secondaire text-sm max-sm:w-full" disabled={busy} onClick={() => void toggle()}>
            <Icon path={active ? UI_ICONS.pause : UI_ICONS.play} size={14} />
            {active ? d.stop : d.start}
          </button>
        )}
      </div>
      {(active || why) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs tabular-nums">
          {active && <Pill tone="green" label={d.on} />}
          {active && !why && (
            <span className="text-fg-2">
              {share.lastAt ? tpl(d.sent, { time: time(share.lastAt) }) : d.waiting}
              {share.sent > 0 ? ` (${n(share.sent)})` : ""}
            </span>
          )}
          {why && (
            <span role="alert" className={`font-semibold ${ETAT_TEXTE.critique}`}>
              {why}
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
  focused,
  onEdit,
  onDelete,
}: {
  tracker: Tracker;
  /** Désigné par l'adresse (`?traceur=`) : amené à l'écran et cerné. */
  focused: boolean;
  /** Absent pour qui ne règle pas les moyens de ce côté. */
  onEdit?: () => void;
  /** Demande de suppression (elle se confirme ensuite) ; absente pour qui n'en a pas le droit. */
  onDelete?: () => void;
}) {
  const t = useDict();
  const c = useModules().capacite;
  const n = useNombre();
  const d = useModules().suivi;
  const router = useRouter();
  const mapOpen = useOpens()(HREF.map);
  const select = useArgos((s) => s.select);
  const shown = useRef(false);
  /** Le numéro ne s'ouvre que pour qui lit cette opération. */
  const incident = useArgos((s) => s.incidents.some((i) => i.id === tracker.incidentId));
  const muet = isStale(tracker);
  const age = contactAge(tracker);
  /** Un téléphone qui ne partage plus n'est pas un boîtier en panne. */
  const arrete = tracker.source === "app" && !tracker.last;

  return (
    // Un traceur retiré du service reste lisible, mais se voit retiré : contour
    // en pointillé et fond en retrait, sans baisser le contraste du texte.
    <li
      ref={(el) => {
        if (focused && el && !shown.current) {
          shown.current = true;
          el.scrollIntoView({ block: "center" });
        }
      }}
      className={`carte flex flex-col gap-3 p-4 ${tracker.archived ? "border-dashed bg-surface-2 shadow-none" : ""} ${focused ? "ring-2 ring-accent" : ""}`}
    >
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
          {onEdit && (
            <button className={BOUTON_ICONE} title={t.act_edit} aria-label={`${t.act_edit} — ${tracker.label}`} onClick={onEdit}>
              <Icon path={UI_ICONS.edit} size={15} />
            </button>
          )}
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
      <div className="flex flex-wrap items-center gap-1.5">
        <SideMark side={tracker.side} size="xs" />
        {/* « Muet » est écrit : la couleur de la date ne suffirait pas à le dire. */}
        {muet && <Pill tone="red" label={c.trackers.silent} />}
        {tracker.archived && <Pill tone="gray" label={t.tab_archived} />}
        {tracker.target && (
          <span className="min-w-0 max-w-full truncate rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-fg-2">
            {t[`trk_kind_${tracker.target.kind}` as const]} ·{" "}
            <bdi>
              {tracker.means
                ? [tracker.means.label, tracker.target.kind === "unit" ? "" : tracker.means.holderName].filter(Boolean).join(" · ")
                : tpl(d.off_register, { id: tracker.target.id })}
            </bdi>
          </span>
        )}
        {tracker.incidentElsewhere && <span className="rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-fg-2">{d.card.elsewhere}</span>}
        {tracker.incidentId && !incident && <span className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[11px] font-medium text-fg-2">{tracker.incidentId}</span>}
        {tracker.incidentId && incident && (
          <Link
            href={incidentHref(tracker.incidentId)}
            className="rounded-md bg-accent-fill/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent transition-colors hover:bg-accent-fill/25"
          >
            {tracker.incidentId}
          </Link>
        )}
      </div>

      {/* --- état : les DEUX dates, jamais fondues --------------------------- */}
      <div className="mt-auto border-t border-line pt-3 text-xs leading-relaxed">
        {tracker.last ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums text-fg-2">
            <span dir="ltr" className="font-mono text-fg">
              {tracker.last.ll[1].toFixed(5)}, {tracker.last.ll[0].toFixed(5)}
            </span>
            <span className="font-semibold">{tpl(c.trackers.speed, { v: n(tracker.last.speedKmh) })}</span>
            {tracker.source === "device" && (
              <span className="text-fg-3">
                {tracker.last.satellites} {t.trk_sats}
              </span>
            )}
          </div>
        ) : (
          // L'absence de fix est DITE. Un blanc se lirait comme une donnée
          // manquante, alors que c'est un fait sur le boîtier.
          <p className="text-fg-2">{arrete ? t.trk_share_off : t.trk_no_fix}</p>
        )}
        <p className={`mt-0.5 ${muet ? `font-semibold ${ETAT_TEXTE.critique}` : "text-fg-3"}`}>
          {tracker.lastSeenAt ? `${t.trk_last_seen} ${age}` : arrete ? null : t.trk_never_seen}
        </p>
        {mapOpen && onMap(tracker) && (
          <button
            className="btn-discret -ms-2 mt-1.5 text-xs max-lg:min-h-[44px]"
            aria-label={`${d.see} — ${trackedName(tracker)}`}
            onClick={() => {
              select("track", tracker.id);
              router.push(HREF.map);
            }}
          >
            <Icon path={UI_ICONS.map} size={14} />
            {d.see}
          </button>
        )}
      </div>
    </li>
  );
}
