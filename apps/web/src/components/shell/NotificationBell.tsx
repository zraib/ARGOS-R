"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePopover } from "@/components/shell/usePopover";
import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { noticeEntity, noticeText, noticeTime, unseenNotices } from "@/lib/notices";
import type { Notice } from "@/lib/types";
import { channelFullName, totalUnread } from "@/lib/comms/channels";
import { UnreadBadge, channelIcon } from "@/components/comms/marks";
import { useLastLine, useUnreadLabel } from "@/components/comms/useComms";
import { isResponsibleRole, useMyEntities } from "@/lib/responsibility";
import { POSTE_TABS } from "@/lib/poste";
import { HOME_HREF, HREF, SIGNALS_HREF, channelHref, exerciseHref, forecastHref, incidentHref, morgueHref, movementHref, planHref, needHref, orderHref, relativeHref, briefingHref, icsHref, releaseHref, reportHref, victimHref } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";

// ============================================================================
// Cloche de notification (lot COMMS)
//
// CE QU'ELLE COMPTE. Les messages arrivés dans des canaux que l'on ne regarde
// pas. Le canal ouvert à l'écran ne compte jamais : une pastille qui s'allume
// pour ce qu'on est en train de lire n'apprend rien et finit par être ignorée —
// et une pastille ignorée ne sert plus quand elle compte vraiment.
//
// LES ALERTES ADRESSÉES Y SONT AUSSI. L'incident déclaré dans la région d'un
// wali ou d'une place d'armes arrive ici, en tête, et son ouverture centre la
// carte sur l'incident ; la demande d'un compte qui a oublié son mot de passe
// mène à la gestion des utilisateurs ; une demande de moyens, ou sa réponse,
// ouvre la demande sur le bureau de répartition ; un PC FAR activé, une clôture
// proposée, un signalement mènent à la fiche ou au registre, un niveau d'alerte
// à sa fenêtre : la cloche ne dit pas seulement qu'il s'est passé quelque chose,
// elle y mène.
//
// L'ÉTAT DE LA LIAISON EST DIT. Un écran de commandement qui a cessé de
// recevoir est pire qu'un écran vide : il continue d'AVOIR L'AIR à jour. La
// cloche porte donc aussi l'état du flux — et le porte en TEXTE dans le
// libellé, pas seulement par une teinte.
// ============================================================================

/** Le pictogramme de chaque alerte ; rouge pour un événement ou une posture, ambre pour ce qui attend une suite. */
const LOOK: Record<Notice["kind"], { icon: string; urgent: boolean }> = {
  incident_declared: { icon: UI_ICONS.alert, urgent: true },
  alert_level: { icon: UI_ICONS.bell, urgent: true },
  signal: { icon: UI_ICONS.flag, urgent: true },
  command: { icon: UI_ICONS.shield, urgent: false },
  means_requested: { icon: NAV_ICONS.dispatch, urgent: false },
  means_answered: { icon: NAV_ICONS.dispatch, urgent: false },
  means_overdue: { icon: UI_ICONS.clock, urgent: true },
  order: { icon: NAV_ICONS.res, urgent: true },
  work_order: { icon: NAV_ICONS.dis, urgent: false },
  bed: { icon: UI_ICONS.ambulance, urgent: true },
  body: { icon: NAV_ICONS.morgue, urgent: false },
  sitrep: { icon: NAV_ICONS.reports, urgent: false },
  sitrep_due: { icon: UI_ICONS.clock, urgent: true },
  point: { icon: NAV_ICONS.reports, urgent: false },
  briefing: { icon: UI_ICONS.easel, urgent: false },
  ics: { icon: UI_ICONS.file, urgent: false },
  password_reset_requested: { icon: UI_ICONS.key, urgent: false },
  arrival: { icon: NAV_ICONS.shelters, urgent: true },
  relative: { icon: UI_ICONS.search, urgent: false },
  release: { icon: UI_ICONS.megaphone, urgent: false },
  tracing: { icon: UI_ICONS.outline, urgent: false },
  convoy: { icon: NAV_ICONS.dispatch, urgent: true },
  hazard: { icon: UI_ICONS.nrbc, urgent: true },
  watch: { icon: UI_ICONS.eye, urgent: true },
  plan: { icon: NAV_ICONS.plans, urgent: true },
  means: { icon: UI_ICONS.tent, urgent: false },
  channel_invite: { icon: UI_ICONS.users, urgent: false },
  exercise: { icon: UI_ICONS.flag, urgent: false },
};

export function NotificationBell() {
  const t = useDict();
  const m = useModules();
  const avis = m.moyens.notice;
  const { ordres } = m;
  const dispositif = m.dispositif.notice;
  const router = useRouter();
  const opens = useOpens();
  const status = useArgos((s) => s.rtStatus);
  const channels = useArgos((s) => s.comChannels);
  const notices = useArgos((s) => s.rtNotices);
  const seen = useArgos((s) => s.rtNoticesSeen);
  const markSeen = useArgos((s) => s.rtMarkNoticeSeen);
  const incidents = useArgos((s) => s.incidents);
  const lang = useArgos((s) => s.lang);
  const role = useArgos((s) => s.role);
  const focusIncident = useArgos((s) => s.focusIncident);
  const select = useArgos((s) => s.select);
  const setMapCenter = useArgos((s) => s.setMapCenter);
  const openCommand = useArgos((s) => s.openCommand);
  const dismissToast = useArgos((s) => s.dismissToast);

  const { held, active, pass } = useMyEntities();

  const dernier = useLastLine();
  const nonLus = useUnreadLabel();

  const [ouvert, setOuvert] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  const totalMessages = useMemo(() => totalUnread(channels), [channels]);
  const fraiches = useMemo(() => unseenNotices(notices, seen), [notices, seen]);
  const total = totalMessages + fraiches.length;

  // Le canal où l'on a parlé en dernier d'abord : c'est là qu'on attend une réponse.
  const lignes = useMemo(() => channels.filter((c) => c.unread > 0).sort((a, b) => (b.last?.id ?? 0) - (a.last?.id ?? 0)), [channels]);

  // Ouvrir la liste, c'est lire l'annonce : elle ne reste pas par-dessus.
  useEffect(() => {
    if (ouvert) dismissToast();
  }, [ouvert, dismissToast]);

  usePopover({ open: ouvert, close: () => setOuvert(false), root: zone, trigger: bouton });

  const allerAuCanal = (id: string) => {
    setOuvert(false);
    router.push(channelHref(id));
  };

  /** Sur la carte ; un compte qui n'a pas la carte lit la fiche de l'incident. */
  const left = (n: Notice) => n.kind === "command" && (n.step === "relieved" || n.step === "ended") && !incidents.some((i) => i.id === n.incidentId);
  const onMap = (incidentId: string) => router.push(opens(HREF.map) ? HREF.map : incidentHref(incidentId));

  /** Ouvre une alerte : la carte se centre sur l'incident, la gestion des comptes ou la demande de moyens s'ouvre. */
  const ouvrirAlerte = async (n: Notice) => {
    markSeen(n.id);
    setOuvert(false);
    // L'alerte regarde l'autre entité du compte : on y passe avant de l'ouvrir.
    const ailleurs = noticeEntity(n, held, active);
    if (ailleurs && !(await pass(ailleurs))) return;
    if (n.kind === "password_reset_requested") {
      router.push(HREF.users);
      return;
    }
    const need = n.kind === "means_requested" || n.kind === "means_answered" || n.kind === "means_overdue";
    if (need && isResponsibleRole(role)) {
      // Sa demande, ou celle d'un de ses hôpitaux de campagne : elle se lit sur son poste, pas dans la file des PC.
      router.push(`${HREF.myresp}?volet=${POSTE_TABS.requests}`);
      return;
    }
    if (n.kind === "means_requested" || n.kind === "means_answered" || n.kind === "means_overdue") {
      router.push(needHref(n.needId));
      return;
    }
    if (n.kind === "order") {
      // Un responsable lit ses ordres sur son poste ; les PC, sur la fiche de l'incident.
      router.push(isResponsibleRole(role) ? HREF.myresp : incidentHref(n.incidentId));
      return;
    }
    if (n.kind === "work_order") {
      router.push(orderHref(n.orderId));
      return;
    }
    if (n.kind === "bed") {
      // L'établissement sollicité lit ses arrivées ; l'équipe de tri, la fiche de la victime.
      const received = n.step === "asked" || n.step === "departed" || n.step === "withdrawn";
      router.push(received && isResponsibleRole(role) ? `${HREF.myresp}?volet=${POSTE_TABS.arrivals}` : victimHref(n.victimId));
      return;
    }
    if (n.kind === "body") {
      // Une morgue lit ses corps ; un établissement, les siens et leur morgue ; les PC, le site au registre.
      const mine = n.step === "announced" || active?.kind === "morgue" ? "bodies" : "morgue";
      router.push(isResponsibleRole(role) ? `${HREF.myresp}?volet=${mine}` : morgueHref(n.morgueId));
      return;
    }
    if (n.kind === "alert_level") {
      openCommand({ kind: "alert" });
      return;
    }
    // Relevé, ou son PC FAR terminé : l'opération n'est plus sous ses yeux.
    if (left(n)) return router.push(HOME_HREF);
    if (n.kind === "command" || n.kind === "means") {
      // Le responsable d'un site, ou d'une unité relevée, trouve sur son poste ce qui le concerne.
      router.push(n.about && isResponsibleRole(role) ? HREF.myresp : incidentHref(n.incidentId));
      return;
    }
    if (n.kind === "sitrep_due") {
      router.push(HREF.myresp);
      return;
    }
    if (n.kind === "sitrep" || n.kind === "point") {
      router.push(n.kind === "sitrep" ? reportHref(n.sitrepId, "cr") : reportHref(n.pointId, "point"));
      return;
    }
    if (n.kind === "ics") {
      router.push(icsHref(n.incidentId, n.formId));
      return;
    }
    if (n.kind === "briefing") {
      router.push(briefingHref(n.incidentId, n.briefingId));
      return;
    }
    if (n.kind === "channel_invite") {
      // Acceptée, l'invitation est devenue un canal ; sinon, elle attend en tête du centre.
      router.push(channels.some((c) => c.id === n.channelId) ? channelHref(n.channelId) : HREF.comms);
      return;
    }
    if (n.kind === "release") {
      router.push(releaseHref(n.releaseId));
      return;
    }
    if (n.kind === "tracing") {
      select("trace", n.tracingId);
      onMap(n.incidentId);
      return;
    }
    if (n.kind === "convoy") {
      // Ceux qui conduisent les convois ouvrent le leur ; le responsable d'un véhicule voit le barrage sur la carte.
      if (opens(HREF.dispatch)) return router.push(movementHref(n.movementId));
      select("trace", n.tracingId);
      onMap(n.incidentId);
      return;
    }
    if (n.kind === "exercise") {
      router.push(exerciseHref(n.exerciseId));
      return;
    }
    if (n.kind === "arrival") {
      // Les familles attendues sont en tête du registre de l'abri, sur le poste de son responsable.
      router.push(isResponsibleRole(role) ? `${HREF.myresp}?volet=fam` : `${HREF.shelters}?abri=${encodeURIComponent(n.shelterId)}&volet=fam`);
      return;
    }
    if (n.kind === "relative") {
      router.push(relativeHref(n.requestId));
      return;
    }
    if (n.kind === "watch") {
      // Une vigilance qui monte se lit dans la prévision de sa région.
      router.push(opens(forecastHref(n.region)) ? forecastHref(n.region) : HOME_HREF);
      return;
    }
    if (n.kind === "plan") {
      // La fiche du plan porte les actions à cocher.
      router.push(planHref(n.planId));
      return;
    }
    if (n.kind === "hazard") {
      // La substance et ses distances sont sur la fiche, pour le responsable comme pour les PC.
      router.push(incidentHref(n.incidentId));
      return;
    }
    if (n.kind === "signal") {
      // L'incident qui en est sorti, sinon le registre des signalements.
      router.push(n.incidentId ? incidentHref(n.incidentId) : SIGNALS_HREF);
      return;
    }
    const inc = incidents.find((i) => i.id === n.incidentId);
    if (inc) focusIncident(inc);
    else setMapCenter(n.ll, 10, n.titre);
    onMap(n.incidentId);
  };

  // Le libellé porte le compte ET l'état de la liaison : lu d'un trait par un
  // lecteur d'écran, il dit tout ce que la pastille et la teinte disent à l'œil.
  const parts: string[] = [];
  if (fraiches.length > 0) parts.push(`${fraiches.length} ${fraiches.length > 1 ? t.notif_alert_many : t.notif_alert_one}`);
  if (totalMessages > 0) parts.push(`${totalMessages} ${totalMessages > 1 ? t.notif_unread_many : t.notif_unread_one}`);
  const libelle = `${t.notif_title} — ${parts.length ? parts.join(" · ") : t.notif_none}${
    status !== "open" ? ` · ${status === "connecting" ? t.notif_connecting : t.notif_offline}` : ""
  }`;

  const etat = status === "open" ? t.notif_live : status === "connecting" ? t.notif_connecting : t.notif_offline;
  const carte = opens(HREF.map) ? t.notif_open_map : dispositif.open_incident;
  /** Ce qu'ouvre une alerte, dit au survol. */
  const ouvre: Record<Notice["kind"], string> = {
    incident_declared: carte,
    password_reset_requested: t.notif_reset_open,
    means_requested: avis.open,
    means_answered: avis.open,
    means_overdue: avis.open,
    order: ordres.notice.open,
    work_order: m.bons.notice.open,
    bed: m.evacuation.notice.open,
    body: m.deces.notice.open,
    sitrep: m.points.notice.open,
    sitrep_due: ordres.notice.open,
    point: m.points.notice.open,
    briefing: m.briefing.notice.open,
    ics: m.fiches.notice.open,
    command: dispositif.open_incident,
    signal: dispositif.open_signals,
    alert_level: dispositif.open_alert,
    arrival: m.familles.notice.open,
    relative: avis.open,
    release: m.points.notice.open,
    tracing: carte,
    convoy: opens(HREF.dispatch) ? m.conduite.transport.notice.open : carte,
    hazard: dispositif.open_incident,
    watch: m.veille.notice.open,
    plan: m.anticipation.plans.notice.open,
    means: avis.open_site,
    channel_invite: m.comms.invitation.open,
    exercise: m.exercice.notice.open,
  };
  // Ligne du panneau, dans le style des menus de la barre du haut.
  const ligne =
    "flex w-full gap-3 px-4 py-2.5 text-start transition-colors hover:bg-surface-3 max-lg:min-h-[44px]";

  return (
    <div ref={zone} className="relative shrink-0">
      <button
        ref={bouton}
        onClick={() => setOuvert((v) => !v)}
        title={libelle}
        aria-label={libelle}
        aria-haspopup="dialog"
        aria-expanded={ouvert}
        className="cible-tactile relative flex shrink-0 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg lg:h-9 lg:min-w-9 lg:px-1.5"
      >
        <Icon path={UI_ICONS.bell} size={18} />
        {total > 0 && (
          <span
            aria-hidden="true"
            className="absolute end-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 font-mono text-[10px] font-bold leading-none text-white ring-2 ring-surface dark:ring-surface-2 lg:-end-0.5 lg:-top-0.5"
          >
            {total > 99 ? "99+" : total}
          </span>
        )}
        {/* Liaison rompue : un point, DOUBLÉ par le libellé accessible et par
            la ligne d'état du panneau — la couleur ne porte jamais seule. */}
        {total === 0 && status !== "open" && (
          <span
            aria-hidden="true"
            className={`absolute end-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-surface dark:ring-surface-2 lg:end-0.5 lg:top-0.5 ${
              status === "connecting" ? "bg-amber-500" : "bg-fg-3"
            }`}
          />
        )}
      </button>

      {ouvert && (
        <div
          role="dialog"
          aria-label={t.notif_title}
          className="absolute end-0 top-full z-50 mt-2 w-[272px] overflow-hidden rounded-xl border border-line bg-surface shadow-overlay sm:w-[340px]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
            <h2 className="surtitre">{t.notif_title}</h2>
            {/* L'état est ÉCRIT, jamais seulement coloré. */}
            <span
              className={`flex items-center gap-1.5 text-xs font-medium ${
                status === "open"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : status === "connecting"
                    ? "text-amber-800 dark:text-amber-400"
                    : "text-fg-3"
              }`}
            >
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
              {etat}
            </span>
          </div>

          {lignes.length === 0 && notices.length === 0 ? (
            <p className="flex flex-col items-center gap-2 px-4 py-7 text-center text-[13px] text-fg-3">
              <Icon path={UI_ICONS.bell} size={20} />
              {t.notif_none}
            </p>
          ) : (
            <ul className="max-h-[min(360px,60dvh)] overflow-y-auto overscroll-contain py-1.5">
              {notices.map((n) => {
                const fraiche = !seen.includes(n.id);
                const vue = LOOK[n.kind];
                const dit = noticeText(n, t, lang, m);
                return (
                  <li key={n.id}>
                    <button onClick={() => void ouvrirAlerte(n)} title={left(n) ? m.shell.locked_back : ouvre[n.kind]} className={`${ligne} items-start`}>
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                          !fraiche
                            ? "bg-surface-2 text-fg-3"
                            : vue.urgent || (n.kind === "sitrep" && n.state === "overwhelmed")
                              ? "bg-danger-500/15 text-red-700 dark:text-danger-400"
                              : "bg-amber-500/15 text-amber-800 dark:text-amber-400"
                        }`}
                      >
                        <Icon path={vue.icon} size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`line-clamp-2 text-[13px] ${fraiche ? "font-semibold text-fg" : "font-medium text-fg-2"}`}>
                          <bdi>{dit.title}</bdi>
                        </span>
                        {/* Une alerte se lit en entier : c'est la fin de la phrase qui dit quoi faire. */}
                        <span className="line-clamp-3 text-xs leading-snug text-fg-3">
                          {dit.detail ? `${dit.what} · ${dit.detail}` : dit.what}
                        </span>
                      </span>
                      <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-fg-3">{noticeTime(n.at)}</span>
                    </button>
                  </li>
                );
              })}
              {lignes.map((c) => (
                <li key={c.id}>
                  <button onClick={() => allerAuCanal(c.id)} className={`${ligne} items-center`}>
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg-3">
                      <Icon path={channelIcon(c)} size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-fg">{channelFullName(c, m)}</span>
                      <span dir="auto" className="block truncate text-xs text-fg-3 [text-align:match-parent]">{dernier(c)}</span>
                    </span>
                    <UnreadBadge n={c.unread} label={nonLus(c.unread)} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
