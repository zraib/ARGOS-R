// ============================================================================
// lib/store/slices/realtime.ts — temps réel (lot COMMS) : liaison, présence, non-lus
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { openRealtimeStream } from "@/lib/realtime/stream";
import type { ChannelMessage, Notice, PresenceUser } from "@/lib/types";
import { mergeNotice, noticeText } from "@/lib/notices";
import { playMessageTone, playNotificationTone } from "@/lib/sound";
import { api } from "@/lib/api";
import { rtHandleRef } from "@/lib/store/shared";
import { throttledReload } from "@/lib/realtime/throttle";
import type { VoiceParticipant, VoiceSignalEvent } from "@/lib/voice";
import { voiceCall } from "@/lib/voice-call";
import { boardKeyOf } from "@/lib/store/slices/field-hospitals";

/** Un signal de frappe s'éteint seul, passé ce délai sans nouveau signal. */
const TYPING_TTL_MS = 4_000;
/** On ne dit pas « j'écris » à chaque touche : au plus une fois par canal et par deux secondes. */
const TYPING_THROTTLE_MS = 2_000;
// Hors de l'état : des minuteurs et des horodatages, pas de quoi rendre un écran.
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
const typingSent = new Map<string, number>();

let domainReload: (() => void) | null = null;
let missionsReload: (() => void) | null = null;

export interface TypingSignal {
  matricule: string;
  nom: string;
  at: number;
}

export interface RealtimeSlice {
  // --- temps réel (lot COMMS) ---
  /** Comptes RÉELLEMENT connectés : la présence est la connexion, pas un drapeau. */
  rtOnline: PresenceUser[];
  rtStatus: "connecting" | "open" | "closed";
  /** Canal actuellement affiché ; ses messages ne comptent jamais comme non lus. */
  rtActiveChannel: string | null;
  /** Alertes adressées au compte (incident déclaré dans sa région…), la plus récente d'abord. */
  rtNotices: Notice[];
  /** Identifiants des alertes déjà ouvertes — le compte de la cloche ne les recompte pas. */
  rtNoticesSeen: string[];
  /** Qui écrit dans quel canal, à l'instant — un signal qui s'éteint seul. */
  rtTyping: Record<string, TypingSignal>;
  /** Monte à chaque changement qui touche la chaîne de prise en charge : une vue ouverte se relit. */
  careTurn: number;
  /** Monte quand un moyen, une demande, un convoi ou un tracé change : ce qu'une opération tient encore se relit. */
  heldTurn: number;
  /** Avance quand une famille d'un abri ou une recherche de proche change : les écrans qui les montrent relisent. */
  familiesTurn: number;
  /** Avance quand un bon de travail change : les écrans qui les montrent se relisent. */
  ordersTurn: number;
  // --- temps réel (lot COMMS) ---
  /** Ouvre le flux. Idempotent : appelée à chaque montage de la coquille. */
  rtConnect: () => void;
  rtDisconnect: () => void;
  /** Marque le canal ouvert au centre de communication : ses messages sont lus à mesure. */
  rtSetActiveChannel: (id: string | null) => void;
  rtMarkNoticeSeen: (id: string) => void;
  /** Note (ou éteint, `null`) le signal de frappe d'un canal. */
  rtNoteTyping: (channelId: string, who: { matricule: string; nom: string } | null) => void;
  /** Dit aux autres qu'on écrit (conversation directe, canal privé), sans marteler le serveur. */
  rtSendTyping: (channelId: string) => void;
}

/** Les changements qui déplacent une victime, un lit, une unité, une place. */
const CARE_EVENTS: ReadonlySet<string> = new Set(["domain", "triage", "missions", "fieldHospitals"]);
/** Ceux qui changent ce qu'une opération tient, en plus des précédents. */
const HELD_EVENTS: ReadonlySet<string> = new Set(["dispatch", "transport", "tracings", "engagements", "plans"]);

export const createRealtimeSlice: StateCreator<ArgosState, [], [], RealtimeSlice> = (set, get) => ({
  rtOnline: [],
  rtStatus: "closed",
  rtNotices: [],
  rtNoticesSeen: [],
  rtTyping: {},
  rtActiveChannel: null,
  careTurn: 0,
  heldTurn: 0,
  familiesTurn: 0,
  ordersTurn: 0,
  // --- temps réel (lot COMMS) ------------------------------------------------
  rtConnect: () => {
    // Un seul flux par onglet : rappeler `rtConnect` ne doit pas en ouvrir un
    // second, sinon chaque navigation ajouterait une session fantôme à la
    // liste des présents.
    if (rtHandleRef.current) return;
    rtHandleRef.current = openRealtimeStream(
      (e) => {
        const s = get();
        if (e.kind === "presence") {
          set({ rtOnline: (e.data as { online: PresenceUser[] }).online ?? [] });
          return;
        }
        if (e.kind === "message") {
          const d = e.data as { channelId: string; message: ChannelMessage };
          if (!d?.channelId || !d.message) return;
          const matricule = s.sessionUser?.matricule.toLowerCase();
          const mine = !!matricule && d.message.author?.toLowerCase() === matricule;
          const channel = s.comChannels.find((c) => c.id === d.channelId);
          s.onMessage(d.channelId, d.message);
          if (mine) return;
          // Celui qui vient de parler n'écrit plus.
          get().rtNoteTyping(d.channelId, null);
          // Ce qu'on ne lit qu'au titre du contrôle n'appelle pas l'attention.
          if (channel?.basis === "observer" || d.message.event) return;
          // Une conversation directe qui reçoit se signale d'elle-même : ses
          // têtes se déroulent, la fenêtre reste à ouvrir — elle ne saute pas
          // sur la carte au milieu d'un geste.
          if (channel?.kind === "direct") set({ chatDockOpen: true });
          // Un Flash à accuser a son propre signal, avec sa fenêtre.
          if (s.sounds.messages && !d.message.flash?.mine) playMessageTone();
          return;
        }
        if (e.kind === "messageErased") {
          const d = e.data as { channelId?: string; messageId?: number; at?: string };
          if (d.channelId && typeof d.messageId === "number") s.onErased(d.channelId, d.messageId, d.at ?? new Date().toISOString());
          return;
        }
        if (e.kind === "flash") {
          void s.onFlash().then((arrived) => {
            if (arrived && get().sounds.alerts) playNotificationTone();
          });
          return;
        }
        if (e.kind === "flashAck") {
          const a = e.data as { channelId?: string; messageId?: number; by?: string; acked?: number };
          if (a.channelId && a.messageId && a.by) s.onFlashAck(a.channelId, a.messageId, a.by, a.acked ?? 0);
          return;
        }
        if (e.kind === "receipt") {
          const r = e.data as { channelId?: string; by?: string; state?: "delivered" | "read"; upToId?: number };
          if (r.channelId && r.by && r.state && typeof r.upToId === "number") s.onReceipt(r.channelId, r.by, r.state, r.upToId);
          return;
        }
        if (e.kind === "typing") {
          const ty = e.data as { channelId?: string; matricule?: string; nom?: string };
          if (ty.channelId && ty.matricule) get().rtNoteTyping(ty.channelId, { matricule: ty.matricule, nom: ty.nom ?? ty.matricule });
          return;
        }
        if (e.kind === "notice") {
          // Une alerte adressée : gardée, dite à voix haute — d'une signature
          // sonore DISTINCTE de celle des messages — et, pour un incident, le
          // domaine est rechargé : il doit être sur la carte avant que
          // l'opérateur n'y aille.
          const n = (e.data as { notice?: Notice }).notice;
          if (!n?.id) return;
          set({ rtNotices: mergeNotice(s.rtNotices, n) });
          const dit = noticeText(n, s.dict, s.lang, s.modulesDict);
          s.showToast(`${dit.what} — ${dit.title}${n.kind === "password_reset_requested" ? ` (${n.matricule})` : ""}`);
          if (n.kind === "incident_declared" || n.kind === "command") void get().loadDomain();
          if (n.kind === "order") void get().loadMissions();
          if (n.kind === "alert_level") void get().loadPosture();
          if (n.kind === "signal") void get().loadSignals();
          if (n.kind === "release") void get().loadReleases();
          if (n.kind === "tracing") void get().loadTracings();
          if (n.kind === "exercise") void get().loadExercises();
          if (s.sounds.alerts) playNotificationTone();
          return;
        }
        if (CARE_EVENTS.has(e.kind)) set((x) => ({ careTurn: x.careTurn + 1, heldTurn: x.heldTurn + 1 }));
        if (HELD_EVENTS.has(e.kind)) set((x) => ({ heldTurn: x.heldTurn + 1 }));
        if (e.kind === "anticipation") {
          // La vigie a vu un niveau changer : le tableau se relit, et les écrans de détail avec lui.
          get().refreshWatch();
          return;
        }
        if (e.kind === "domain") {
          // Quelqu'un a changé un incident, une victime, une unité, un
          // hôpital… : on relit ce qu'on a le droit de voir, et les prévisions
          // (le serveur les recalcule une fois pour tous les postes).
          domainReload ??= throttledReload(() => void get().loadDomain());
          domainReload();
          return;
        }
        if (e.kind === "missions") {
          // Un ordre donné, empêché, tranché ou repris : l'unité et les PC le
          // voient aussitôt, sans attendre le relevé périodique.
          missionsReload ??= throttledReload(() => void get().loadMissions());
          missionsReload();
          // Une unité partie ou arrivée change les délais du retour d'expérience.
          if (get().analytics) get().reloadAnalytics();
          return;
        }
        if (e.kind === "orsec") {
          // Le plan, l'organisation ou la main courante a changé : on relit le
          // tableau, si on l'a déjà sous les yeux (sinon l'écran le lira).
          if (get().orsecBoard) void get().loadOrsec();
          return;
        }
        if (e.kind === "reports") {
          // Un compte rendu ou un point est publié : même règle, et la liste
          // des comptes rendus ouverte à l'écran se relit.
          set((x) => ({ reportsTurn: x.reportsTurn + 1 }));
          if (get().pointsBoard) void get().loadPoints();
          void get().loadPosture();
          return;
        }
        if (e.kind === "workorders") {
          // Un bon de travail a avancé ; il compte aussi dans ce qu'une opération tient encore.
          set((x) => ({ ordersTurn: x.ordersTurn + 1, heldTurn: x.heldTurn + 1 }));
          return;
        }
        if (e.kind === "signals") {
          // Un signalement a été envoyé ou tranché : même règle.
          if (get().signalsBoard) void get().loadSignals();
          return;
        }
        if (e.kind === "releases") {
          // Un communiqué a été rédigé, vérifié, approuvé ou diffusé : même règle.
          if (get().releasesBoard) void get().loadReleases();
          return;
        }
        if (e.kind === "tracings") {
          // Un périmètre, un barrage ou un itinéraire a changé : même règle.
          if (get().tracingsBoard) void get().loadTracings();
          return;
        }
        if (e.kind === "logbook") {
          // Une ligne inscrite, corrigée ou rayée : la main courante ouverte se relit.
          set((x) => ({ logTurn: x.logTurn + 1 }));
          return;
        }
        if (e.kind === "briefings") {
          // Un briefing signé, donné ou retiré : l'écran ouvert se relit.
          set((x) => ({ briefTurn: x.briefTurn + 1 }));
          return;
        }
        if (e.kind === "sketches") {
          // Un croquis a été dessiné, repris ou effacé : même règle.
          if (get().sketchesBoard) void get().loadSketches();
          return;
        }
        if (e.kind === "exercises") {
          // Un exercice s'est ouvert, fermé, ou quelqu'un y est entré : le menu du compte et la page le disent.
          void get().loadExercises();
          return;
        }
        if (e.kind === "damage") {
          // Une fiche a été ouverte, réévaluée ou retirée : même règle.
          if (get().damageBoard) void get().loadDamage();
          return;
        }
        if (e.kind === "plans") {
          // Un plan a été inscrit, modifié, déclenché, levé ou retiré : même règle.
          if (get().plansRegister) void get().loadPlans();
          // La couverture des aléas annoncés en dépend.
          if (get().watch) get().refreshWatch();
          return;
        }
        if (e.kind === "scenarios") {
          // Un scénario a été écrit, calculé, conclu ou retiré : même règle.
          if (get().scenariosRegister) void get().loadScenarios();
          return;
        }
        if (e.kind === "triage") {
          // Un point de tri ou une fiche a changé : même règle. Les délais
          // d'évacuation du retour d'expérience se relisent aussi.
          if (get().triageBoard) void get().loadTriage();
          if (get().analytics) get().reloadAnalytics();
          return;
        }
        if (e.kind === "families") {
          set((x) => ({ familiesTurn: x.familiesTurn + 1 }));
          if (get().arrivalsBoard) void get().loadArrivals();
          return;
        }
        if (e.kind === "ics") {
          // Un formulaire ICS a été ouvert, rédigé, approuvé ou retiré : même règle.
          if (get().icsBoard) void get().loadIcs();
          return;
        }
        if (e.kind === "dispatch") {
          // Un besoin a été inscrit, servi, annulé, ou est revenu dans la file
          // (son ordre est tombé) : même règle. Les engagements sont relus
          // avec : un besoin revenu libère l'unité dont l'ordre est tombé, et
          // l'écran ne doit pas la montrer encore engagée jusqu'au relevé suivant.
          if (get().dispatchBoard) {
            void get().loadDispatch();
            void get().loadMissions();
          }
          // Le poste d'un responsable suit les demandes de son entité.
          if (get().myRequests) void get().loadMyRequests();
          return;
        }
        if (e.kind === "inventory") {
          // Un mouvement de stock a été inscrit : même règle. Les stocks des
          // articles, eux, arrivent avec l'événement du domaine (catalogue).
          if (get().inventoryBoard) void get().loadInventory();
          if (get().meansStatus === "ready") void get().loadMeans();
          return;
        }
        if (e.kind === "roster") {
          // La liste nominative ou le parc d'une entité a changé : la fiche
          // ouverte se relit si son entité est de celles-là, et les
          // recherches du personnel et des moyens déjà ouvertes aussi.
          const holderIds = (e.data as { holderIds?: string[] }).holderIds ?? [];
          const open = get().rosterHolder;
          if (open && holderIds.includes(open.id)) void get().loadRoster();
          get().refreshDirectories();
          return;
        }
        if (e.kind === "engagements") {
          // Quelqu'un a engagé ou libéré : le registre et les recherches
          // ouvertes se relisent (les fiches arrivent avec « roster »).
          get().refreshDirectories();
          return;
        }
        if (e.kind === "fieldHospitals") {
          // Un hôpital de campagne a changé : le réseau se relit, et la fiche
          // ouverte si son établissement est de ceux-là.
          void get().reloadFieldNetwork();
          // Un rattachement vide : les hôpitaux de campagne autonomes.
          const hospitalIds = ((e.data as { hospitalIds?: string[] }).hospitalIds ?? []).map(boardKeyOf);
          const open = get().fieldBoardHospital;
          if (open && hospitalIds.includes(open)) void get().loadFieldBoard();
          return;
        }
        if (e.kind === "transport") {
          // Un mouvement a été inscrit, est parti, a fait le point, est arrivé
          // ou a été annulé : la carte et l'assistant s'en servent aussi, on
          // relit donc même quand l'écran de répartition n'est pas ouvert.
          void get().loadTransport();
          return;
        }
        if (e.kind === "voice") {
          // La liste d'une salle vocale a changé : l'écran la montre, et la
          // liaison de l'onglet ferme celles des partis (ou sort, si c'est nous).
          const d = e.data as { channelId: string; participants: VoiceParticipant[] };
          get().applyVoiceRoom(d.channelId, d.participants ?? []);
          return;
        }
        if (e.kind === "voiceSignal") {
          // Offre, réponse ou candidat d'un participant : pour la liaison, pas pour l'écran.
          voiceCall.onSignal(e.data as VoiceSignalEvent);
          return;
        }
        if (e.kind === "posts") {
          // Un poste a bougé quelque part : on relit ceux qu'on a le droit de voir.
          void get().loadPosts();
          return;
        }
        if (e.kind === "channel") {
          // Une invitation, une arrivée, un départ, un nom : la liste se relit.
          // Retiré d'un canal privé, on sort aussi de son appel.
          const id = (e.data as { channelId?: string }).channelId;
          if (!id) return;
          void get().onChannelChanged(id).then(() => {
            if (voiceCall.getSnapshot().channelId === id && !get().comChannels.some((c) => c.id === id)) void get().leaveVoiceRoom();
          });
        }
      },
      (rtStatus) => {
        const avant = get().rtStatus;
        set({ rtStatus });
        // Liaison revenue : des messages ont pu arriver pendant la coupure, et
        // le serveur a pu nous faire sortir d'un appel. On relit.
        if (rtStatus === "open" && avant !== "open") {
          void get().loadVoice();
          if (get().comStatus === "ready") void get().resyncComms();
        }
      },
    );
  },
  rtDisconnect: () => {
    // Plus de liaison temps réel (fin de session) : on sort aussi de la salle vocale.
    if (voiceCall.getSnapshot().status !== "idle") void get().leaveVoiceRoom();
    rtHandleRef.current?.close();
    rtHandleRef.current = null;
    for (const t of typingTimers.values()) clearTimeout(t);
    typingTimers.clear();
    set({ rtStatus: "closed", rtOnline: [], rtTyping: {} });
  },
  rtNoteTyping: (channelId, who) => {
    const en_cours = typingTimers.get(channelId);
    if (en_cours) clearTimeout(en_cours);
    typingTimers.delete(channelId);
    if (!who) {
      set((s) => {
        if (!(channelId in s.rtTyping)) return {};
        const { [channelId]: _fini, ...reste } = s.rtTyping;
        return { rtTyping: reste };
      });
      return;
    }
    set((s) => ({ rtTyping: { ...s.rtTyping, [channelId]: { ...who, at: Date.now() } } }));
    typingTimers.set(channelId, setTimeout(() => get().rtNoteTyping(channelId, null), TYPING_TTL_MS));
  },
  rtSendTyping: (channelId) => {
    const channel = get().comChannels.find((c) => c.id === channelId);
    if (!channel || channel.basis !== "member" || (channel.kind !== "direct" && channel.kind !== "private")) return;
    const now = Date.now();
    if (now - (typingSent.get(channelId) ?? 0) < TYPING_THROTTLE_MS) return;
    typingSent.set(channelId, now);
    void api.sendTyping(channelId);
  },
  rtMarkNoticeSeen: (id) => set((s) => (s.rtNoticesSeen.includes(id) ? {} : { rtNoticesSeen: [...s.rtNoticesSeen, id] })),
  rtSetActiveChannel: (id) => {
    set({ rtActiveChannel: id });
    if (id) get().markRead(id);
  },
});
