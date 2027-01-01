import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { Subject, type Observable } from "rxjs";
import type { MeansKind } from "@/shared/sides";

// ============================================================================
// ARGOS — temps réel : diffusion d'événements et présence (lot COMMS)
//
// POURQUOI SSE, ET PAS UN WEBSOCKET. Le besoin est ASYMÉTRIQUE : le serveur
// pousse (messages, arrivées, départs, canaux), le client envoie par des POST
// ordinaires déjà audités et gardés par le RBAC. Un WebSocket demanderait
// `@nestjs/websockets` et `socket.io` — deux dépendances nouvelles, un second
// protocole à sécuriser, et un chemin d'écriture qui contournerait les gardes
// HTTP existantes. Les Server-Sent Events tiennent sur `rxjs`, déjà présent :
// aucune dépendance ajoutée (MASTER_PLAN §4.3), et l'écriture reste sur la
// route HTTP qui la journalise.
//
// LA PRÉSENCE EST LA CONNEXION. Un utilisateur est « en ligne » tant que son
// flux est ouvert — pas parce qu'un booléen a été mis à `true` quelque part et
// jamais remis à `false`. C'est ce qui rend la liste HONNÊTE : une fermeture
// d'onglet, une coupure réseau, une mise en veille retirent l'utilisateur sans
// que personne ait à le déclarer. Un état déclaratif finit toujours par mentir.
// ============================================================================

/** Ce qui est poussé aux clients. Le type est le contrat du flux. */
export type RealtimeEvent =
  /** Un message est arrivé dans un canal : poussé à ceux qui le lisent, et à eux seuls. */
  | { kind: "message"; channelId: string; message: unknown }
  /** Un message a été supprimé par son auteur. */
  | { kind: "messageErased"; channelId: string; messageId: number; at: string }
  /** Un message Flash attend ce compte, ou ne l'attend plus : il relit ce qu'il doit accuser. */
  | { kind: "flash"; channelId: string; messageId: number }
  /** Un accusé de plus sur un message Flash : poussé à ceux qui lisent le canal. */
  | { kind: "flashAck"; channelId: string; messageId: number; by: string; acked: number }
  /** Un canal privé ou une conversation directe est apparu, a changé ou a disparu pour ce compte : il relit sa liste. */
  | { kind: "channel"; channelId: string }
  /** La liste des présents a changé. */
  | { kind: "presence"; online: PresenceUser[] }
  /** Une alerte adressée à des comptes précis — jamais diffusée à tous. */
  | { kind: "notice"; notice: Notice }
  /** Les postes d'une opération ont changé : chaque poste relit ceux qu'il a le droit de voir. */
  | { kind: "posts"; incidentId: string }
  /** Le domaine a changé (incident, victime, unité, hôpital, abri, morgue…) : chaque poste relit ce qu'il a le droit de voir. */
  | { kind: "domain" }
  /** Les prévisions (risques, situation) ont été recalculées par le modèle : les écrans qui les montrent relisent. */
  /** La vigilance a changé quelque part : le poste relit le tableau (`GET /anticipation/watch`). */
  | { kind: "anticipation" }
  /** Le tableau ORSEC a changé (activation, organisation, permanence, main courante) : les écrans qui le montrent relisent. */
  | { kind: "orsec" }
  /** Le relevé des dommages a changé (fiche ouverte, réévaluée ou retirée) : les écrans qui le montrent relisent. */
  | { kind: "damage" }
  /** Le registre des plans a changé (inscription, état, déclenchement) : les écrans qui le montrent relisent. */
  | { kind: "plans" }
  /** Le triage a changé (point de tri, fiche enregistrée, retriée, déplacée) : les écrans qui le montrent relisent. */
  | { kind: "triage" }
  /** Le registre des familles d'un abri ou une recherche de proche a changé : les écrans qui les montrent relisent. */
  | { kind: "families" }
  /** Les formulaires ICS ont changé (ouverts, modifiés, approuvés, retirés) : les écrans qui les montrent relisent ceux qu'ils voient. */
  | { kind: "ics" }
  /** Le registre des signalements a changé : chaque poste relit ceux qu'il voit. */
  | { kind: "signals" }
  /** La file du répartiteur a changé (besoin inscrit, servi, annulé, revenu dans la file) : les écrans qui la montrent relisent ce qu'ils voient. */
  | { kind: "dispatch" }
  /** Un compte rendu ou un point d'opération est publié : les écrans qui les montrent relisent. */
  | { kind: "reports" }
  /** Un communiqué de presse a changé (rédigé, vérifié, approuvé, diffusé) : même règle. */
  | { kind: "releases" }
  | { kind: "tracings" }
  /** Un croquis a été dessiné, repris ou effacé : chaque carte relit ceux qu'elle voit. */
  | { kind: "sketches" }
  /** Une ligne de main courante a été inscrite, corrigée ou rayée : la fiche ouverte relit la sienne. */
  | { kind: "logbook" }
  /** Un briefing est signé, donné ou retiré : les écrans qui le montrent relisent. */
  | { kind: "briefings" }
  /** Un exercice s'ouvre, se ferme, ou quelqu'un y entre. */
  | { kind: "exercises" }
  /** Le registre des scénarios a changé (inscrit, modifié, calculé, conclu, archivé) : les écrans qui le montrent relisent. */
  | { kind: "scenarios" }
  /** Un ordre, une tâche ou un transfert a bougé : chacun relit ses missions, avec ses droits. */
  | { kind: "missions" }
  /** Un bon de travail a changé : les écrans qui les montrent relisent ceux qu'ils suivent. */
  | { kind: "workorders" }
  /** Le journal des mouvements de stock a changé (mouvement inscrit) : les écrans qui le montrent le relisent. */
  | { kind: "inventory" }
  /** La liste nominative ou le parc de véhicules d'entités (unités, hôpitaux, abris, sites mortuaires) a changé (fiche inscrite, modifiée, mutée, engagée, libérée, retirée) : les écrans qui montrent ces entités relisent ce qu'ils voient. */
  | { kind: "roster"; holderIds: string[] }
  /** Le registre des engagements a changé (personnes, véhicules ou matériel engagés sur un incident, ou libérés) : les écrans qui le montrent relisent. */
  | { kind: "engagements" }
  /** Les hôpitaux de campagne d'établissements ont changé (déployé, modifié, replié, rouvert, retiré) : les écrans relisent le réseau, et la fiche de ces établissements s'ils l'ont ouverte. */
  | { kind: "fieldHospitals"; hospitalIds: string[] }
  /** Les mouvements de transport ont changé (inscrit, modifié, parti, point de situation, arrivé, annulé) : les écrans relisent ceux qu'ils voient. */
  | { kind: "transport" }
  /** La liste d'une salle vocale a changé (arrivée, départ, micro coupé ou rouvert) : poussée à ceux qui lisent son canal. */
  | { kind: "voice"; channelId: string; participants: readonly VoiceParticipantEvent[] }
  /** Un message de mise en relation pour UNE session d'un participant : jamais diffusé à tous. */
  | ({ kind: "voiceSignal" } & VoiceSignalEventData)
  /** Accusé d'une conversation directe ou d'un canal privé : ce compte a reçu (« remis ») ou lu les messages jusqu'à `upToId`. */
  | { kind: "receipt"; channelId: string; by: string; state: "delivered" | "read"; upToId: number }
  /** Le correspondant écrit — transitoire, jamais gardé. */
  | { kind: "typing"; channelId: string; matricule: string; nom: string };

/** Ce que toute alerte adressée porte : de quoi la ranger et l'horodater. */
interface NoticeBase {
  id: string;
  /** ISO 8601. */
  at: string;
  /**
   * Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui
   * en tient deux passe à la bonne en l'ouvrant (ADR 0058).
   */
  about?: string[];
}

/**
 * L'incident déclaré dans la région d'un wali, d'une place d'armes ou d'un
 * responsable d'établissement. Elle porte de quoi l'afficher ET de quoi
 * centrer la carte sans rien recharger.
 */
export interface IncidentNotice extends NoticeBase {
  kind: "incident_declared";
  incidentId: string;
  titre: string;
  region: string;
  ll: [number, number];
  sev: string;
  type: string;
}

/**
 * Un compte a oublié son mot de passe : l'administration doit lui régénérer un
 * code provisoire et le lui remettre. Adressée aux seuls administrateurs qui
 * peuvent gérer ce compte.
 */
export interface PasswordResetNotice extends NoticeBase {
  kind: "password_reset_requested";
  userId: string;
  matricule: string;
  nom: string;
}

/**
 * Une demande arrive à ce compte : au chef du PC où elle attend et à la cellule
 * que sa nature désigne (ADR 0045) ; pour un concours, « le COIA est dans la boucle ».
 */
export interface MeansRequestedNotice extends NoticeBase {
  kind: "means_requested";
  needId: string;
  incidentId: string;
  label: string;
  urgency: string;
  /** Le côté qui demande. */
  from: "military" | "civil";
  /** Qui demande : le nom d'un compte, ou celui de l'entité au nom de laquelle son responsable demande. */
  byName: string;
}

/** Ce que devient une demande, pour celui qui l'a faite et ceux qui l'ont transmise. */
export interface MeansAnsweredNotice extends NoticeBase {
  kind: "means_answered";
  needId: string;
  incidentId: string;
  label: string;
  /** `served` : une unité part ; `convoy` : un convoi part ; `arrived` : ils sont là ; `reopened` : ils n'iront pas, la demande attend de nouveau. */
  outcome: "served" | "convoy" | "arrived" | "reopened" | "settled" | "forwarded" | "refused";
  /** L'unité ou le convoi, ce qui a été fait, le niveau à qui elle est transmise, ou le motif du refus. */
  detail: string;
}

/** Une demande est restée sans réponse passé son délai : le niveau au-dessus est alerté. */
export interface MeansOverdueNotice extends NoticeBase {
  kind: "means_overdue";
  needId: string;
  incidentId: string;
  label: string;
  urgency: string;
  /** Où elle attend : `hospital`, `pct`, `far`, `coia` ou `pco`. */
  level: string;
  /** Le délai passé, en minutes. */
  minutes: number;
}

/** Un pas d'un ordre donné à une unité, pour celui qui doit agir ou savoir (ADR 0046). */
export const ORDER_STEPS = ["received", "impeded", "maintained", "released", "taken", "on_site", "assigned", "declined", "done", "withdrawn"] as const;
export type OrderStep = (typeof ORDER_STEPS)[number];

export interface OrderNotice extends NoticeBase {
  kind: "order";
  step: OrderStep;
  missionId: string;
  incidentId: string;
  unitId: string;
  unit: string;
  byName: string;
  /** L'objet de l'ordre, le motif de l'empêchement, la consigne, ou l'incident qui prend l'unité. */
  note?: string;
}

/** Un pas du dispositif militaire ou de la clôture d'un incident (ADR 0042). */
export const COMMAND_STEPS = [
  "requested", "activated", "tactical_installed", "designated", "relieved", "joined", "left", "end_proposed", "ended", "handed_over",
  "closure_proposed", "closure_refused", "closed", "reopened", "aggravated",
] as const;
export type CommandStep = (typeof COMMAND_STEPS)[number];

export interface CommandNotice extends NoticeBase {
  kind: "command";
  step: CommandStep;
  incidentId: string;
  titre: string;
  byName: string;
  /** Ce qu'a écrit celui qui a fait le geste, ou la zone d'un PC tactique. */
  note?: string;
  /** Une fonction change de mains : laquelle, et l'officier qui la prend ou la laisse. */
  seat?: { name: string; role: string };
}

/** Un signalement à confirmer, ou la réponse à celui qu'on a envoyé. */
export interface SignalNotice extends NoticeBase {
  kind: "signal";
  step: "received" | "confirmed" | "attached" | "rejected";
  signalId: string;
  titre: string;
  region: string;
  byName: string;
  /** L'incident ouvert, ou celui auquel il est rattaché. */
  incidentId?: string;
  note?: string;
}

/** Le niveau d'alerte national a changé. */
export interface AlertLevelNotice extends NoticeBase {
  kind: "alert_level";
  level: number;
  from: number;
  byName: string;
  note?: string;
}

/** Un pas d'une demande de lit pour un blessé (ADR 0048). */
export const BED_STEPS = ["asked", "accepted", "refused", "withdrawn", "departed"] as const;
export type BedStepName = (typeof BED_STEPS)[number];

export interface BedNotice extends NoticeBase {
  kind: "bed";
  step: BedStepName;
  victimId: string;
  /** Le numéro de l'étiquette accrochée sur la victime. */
  tag: string;
  color: "red" | "yellow" | "green" | "black";
  /** L'établissement sollicité. */
  site: string;
  byName: string;
  /** Le service dont elle a besoin (clé des spécialités de soins). */
  specialty?: string;
  /** Le motif d'un refus. */
  note?: string;
  /** L'établissement proposé après un refus. */
  next?: string;
}

/** Un responsable vient de rendre compte : aux postes qui conduisent l'opération qu'il sert. */
export interface SitrepNotice extends NoticeBase {
  kind: "sitrep";
  sitrepId: string;
  /** L'entité qui rend compte. */
  nom: string;
  state: "nominal" | "strained" | "overwhelmed";
  byName: string;
  incidentId?: string;
  /** Les besoins écrits par le responsable. */
  note?: string;
}

/** Le terrain envoie des familles à un abri : ceux qui le tiennent les attendent (ADR 0092). */
export interface ArrivalNotice extends NoticeBase {
  kind: "arrival";
  arrivalId: string;
  shelterId: string;
  shelter: string;
  incidentId: string;
  /** D'où elles viennent. */
  from: string;
  people: number;
  byName: string;
}

/** Le PC qui conduit a publié une synthèse (COIA) ou un point de situation (autorités civiles). */
export interface PointNotice extends NoticeBase {
  kind: "point";
  pointId: string;
  incidentId: string;
  titre: string;
  audience: "coia" | "civil";
  state: "nominal" | "strained" | "overwhelmed";
  /** Publié par le PC opérationnel, aucun PC FAR ne conduisant l'opération (ADR 0064). */
  desk?: "pco";
  byName: string;
}

/** Un briefing vient d'être signé de votre côté, ou l'autre côté vous en donne une version (ADR 0091). */
export interface BriefingNotice extends NoticeBase {
  kind: "briefing";
  briefingId: string;
  n: number;
  incidentId: string;
  titre: string;
  /** Donné par l'autre côté. */
  given: boolean;
  byName: string;
}

/** Un formulaire ICS attend votre approbation, ou ce qu'est devenu celui que vous avez soumis (ADR 0093). */
export interface IcsNotice extends NoticeBase {
  kind: "ics";
  step: "review" | "approved" | "returned";
  formId: string;
  /** Sa nature, par son numéro ICS. */
  form: string;
  incidentId: string;
  titre: string;
  byName: string;
  /** Pourquoi il est renvoyé. */
  note?: string;
}

/** La recherche d'un proche : une nouvelle piste, ou ce qu'est devenue la personne reconnue (ADR 0051). */
export interface RelativeNotice extends NoticeBase {
  kind: "relative";
  step: "hit" | "outcome";
  requestId: string;
  incidentId: string;
  /** La personne cherchée. */
  sought: string;
  /** Où la piste mène : un abri, un hôpital, une morgue, un lieu. */
  place: string;
  state: "sheltered" | "left" | "injured" | "missing" | "dead";
}

/** Un compte rendu se fait attendre : celui qui conduit relance le responsable (ADR 0075). */
export interface SitrepDueNotice extends NoticeBase {
  kind: "sitrep_due";
  nom: string;
  byName: string;
}

/** Un communiqué de presse : c'est votre tour, il vous revient, ou il est diffusé (ADR 0055). */
export interface ReleaseNotice extends NoticeBase {
  kind: "release";
  step: "check" | "approval" | "approved" | "returned" | "out";
  releaseId: string;
  incidentId: string;
  /** Le titre du communiqué. */
  titre: string;
  byName: string;
  /** Le motif d'un renvoi. */
  note?: string;
}

/** Un périmètre, un barrage ou un itinéraire : à mettre en place, en place, déplacé ou levé (ADR 0057). */
export interface TracingNotice extends NoticeBase {
  kind: "tracing";
  step: "planned" | "active" | "moved" | "lifted";
  tracingId: string;
  incidentId: string;
  shape: "perimeter" | "roadblock" | "route";
  rule: string;
  name: string;
  byName: string;
  /** La raison d'une levée, ou la remarque du tracé. */
  note?: string;
}

/** La route d'un convoi se ferme devant lui : un barrage ou une zone la coupe, ou son itinéraire est levé (ADR 0073). */
export interface ConvoyNotice extends NoticeBase {
  kind: "convoy";
  step: "barred" | "road_closed";
  movementId: string;
  label: string;
  incidentId: string;
  /** L'itinéraire suivi. */
  road: string;
  /** Ce qui coupe la route, ou l'itinéraire fermé. */
  tracingId: string;
  bar?: string;
  byName: string;
}

/** La nature du danger NRBC est identifiée ou corrigée : les distances changent pour tous (ADR 0065). */
export interface HazardNotice extends NoticeBase {
  kind: "hazard";
  incidentId: string;
  titre: string;
  family: "N" | "R" | "B" | "C";
  /** Famille chimique : la substance, nommée dans les trois langues, et son isolement initial en mètres. */
  substance?: { fr: string; en: string; ar: string };
  isolationM?: number;
  byName: string;
}

/** Un plan d'urgence vous fait agir, ou se lève : combien d'actions vous reviennent (ADR 0084). */
export interface PlanNotice extends NoticeBase {
  kind: "plan";
  step: "triggered" | "stood_down";
  planId: string;
  name: string;
  /** Les actions de la fonction au déclenchement ; celles qui restaient à la levée. */
  tasks: number;
  incidentId?: string;
  byName: string;
}

/** La vigie voit monter un ou plusieurs aléas en orange ou en rouge dans une région (ADR 0083). */
export interface WatchNotice extends NoticeBase {
  kind: "watch";
  region: string;
  /** Le plus haut niveau atteint : 3 orange, 4 rouge. */
  level: number;
  hazards: { hazard: string; level: number; date: string; province: string }[];
}

/** Un pas d'un bon de travail, pour celui qui doit agir ensuite : l'unité qui l'exécute ou la logistique qui le contrôle (ADR 0066). */
export const WORK_ORDER_STEPS = ["requested", "given", "approved", "changed", "withdrawn", "done", "returned", "cancelled", "late"] as const;
export type WorkOrderStep = (typeof WORK_ORDER_STEPS)[number];

export interface WorkOrderNotice extends NoticeBase {
  kind: "work_order";
  step: WorkOrderStep;
  orderId: string;
  subject: string;
  unit: string;
  /** Vide quand c'est l'heure qui a passé. */
  byName: string;
  /** Le motif d'un renvoi ou d'une annulation. */
  note?: string;
}

/** Un site s'ouvre pour l'opération ou la quitte ; un moyen militaire est partagé avec les civils (ADR 0062). */
export const MEANS_STEPS = ["opened", "folded", "shared"] as const;
export type MeansStep = (typeof MEANS_STEPS)[number];

export interface MeansNotice extends NoticeBase {
  kind: "means";
  step: MeansStep;
  means: MeansKind;
  meansId: string;
  name: string;
  incidentId: string;
  byName: string;
}

/** Un corps est annoncé à une morgue, qui prépare une place ; puis reçu, et celui qui l'a confié le sait (ADR 0070). Sans nom. */
export const BODY_STEPS = ["announced", "received"] as const;
export type BodyStep = (typeof BODY_STEPS)[number];

export interface BodyNotice extends NoticeBase {
  kind: "body";
  step: BodyStep;
  recordId: string;
  /** La référence provisoire du dossier. */
  reference: string;
  morgueId: string;
  morgue: string;
  /** Le lieu que le corps a quitté. */
  from: string;
  byName: string;
  incidentId?: string;
}

/** Un exercice s'ouvre, et chacun peut y entrer ; ou il se ferme, avec ce qu'on en retient (ADR 0060). */
export interface ExerciseNotice extends NoticeBase {
  kind: "exercise";
  step: "opened" | "closed";
  exerciseId: string;
  name: string;
  byName: string;
  /** L'objectif à l'ouverture, le bilan à la fermeture. */
  note?: string;
}

/** On est invité dans un canal privé : accepter, ou décliner (ADR 0052). */
export interface ChannelInviteNotice extends NoticeBase {
  kind: "channel_invite";
  channelId: string;
  name: string;
  byName: string;
}

/** Une alerte adressée — discriminée par `kind`, pour que l'écran sache quoi en faire. */
export type Notice = IncidentNotice | PasswordResetNotice | MeansRequestedNotice | MeansAnsweredNotice | MeansOverdueNotice | OrderNotice | WorkOrderNotice | CommandNotice | SignalNotice | BedNotice | SitrepNotice | SitrepDueNotice | PointNotice | BriefingNotice | IcsNotice | ArrivalNotice | AlertLevelNotice | RelativeNotice | ReleaseNotice | TracingNotice | ConvoyNotice | HazardNotice | WatchNotice | PlanNotice | MeansNotice | BodyNotice | ExerciseNotice | ChannelInviteNotice;

/** Ce que l'émetteur fournit : tout sauf l'identifiant et l'heure, posés à l'émission. */
export type NoticeInput = { [K in Notice["kind"]]: Omit<Extract<Notice, { kind: K }>, "id" | "at"> }[Notice["kind"]];

/** Un participant d'une salle vocale, tel qu'il est poussé aux postes. */
export interface VoiceParticipantEvent {
  matricule: string;
  name: string;
  initials: string;
  session: string;
  muted: boolean;
  joinedAt: string;
}

/** Un message de mise en relation WebRTC relayé d'un participant à un autre. */
export interface VoiceSignalEventData {
  channelId: string;
  from: { matricule: string; session: string; name: string };
  toSession: string;
  description?: { type: "offer" | "answer"; sdp: string };
  candidate?: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
}

/** Un compte en ligne : son flux temps réel est ouvert. */
export interface PresenceUser {
  matricule: string;
  role: string;
  /** Nombre de flux ouverts — un même compte peut avoir deux onglets. */
  sessions: number;
  since: string;
}

/** Les comptes actuellement connectés, un par compte quel que soit le nombre d'onglets. */
export interface Presence {
  online: PresenceUser[];
}

/**
 * Un flux inactif est fermé au-delà de ce délai sans battement.
 *
 * Les intermédiaires (proxy, APN mobile) coupent les connexions muettes sans
 * prévenir : le battement les garde ouvertes ET sert de preuve de vie.
 */
export const HEARTBEAT_MS = 25_000;

/** Une session, pour dire qui la voit en ligne. */
export type Present = Pick<PresenceUser, "matricule" | "role">;

@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly log = new Logger("Realtime");

  /** Un sujet par connexion. La clé est un identifiant de flux, pas de compte. */
  private readonly flux = new Map<string, { subject: Subject<RealtimeEvent>; matricule: string; role: string; since: string; tab?: string }>();

  private compteur = 0;

  /** Ce présent est-il montré à ce compte ? Posée par qui connaît les comptes et leur côté (le centre de communication). */
  private shows: (viewer: Present, other: Present) => boolean = () => true;

  /** Ceux qui veulent savoir qu'un onglet n'a plus de liaison ouverte (les salles vocales). */
  private readonly tabClosedListeners: ((tab: string) => void)[] = [];

  /**
   * Ouvre un flux pour un compte et rend l'observable à servir en SSE.
   *
   * Rend aussi la fonction de fermeture : c'est l'appelant (le contrôleur, qui
   * seul connaît la requête HTTP) qui sait quand la connexion tombe.
   *
   * `tab` nomme l'onglet qui ouvre le flux (tiré au hasard par le poste à son
   * chargement). Il sert aux salles vocales : une participation tient tant que
   * l'onglet qui l'a ouverte garde sa liaison.
   */
  open(matricule: string, role: string, tab?: string): { events: Observable<RealtimeEvent>; close: () => void } {
    const id = `f${++this.compteur}`;
    const subject = new Subject<RealtimeEvent>();
    this.flux.set(id, { subject, matricule, role, since: new Date().toISOString(), ...(tab ? { tab } : {}) });
    this.log.log(`${matricule} connecté (${this.flux.size} flux ouverts)`);
    // La présence est annoncée à TOUS, y compris au nouvel arrivant : il doit
    // voir la liste complète sans avoir à la demander séparément.
    this.diffuserPresence();

    return {
      events: subject.asObservable(),
      close: () => {
        const f = this.flux.get(id);
        if (!f) return;
        f.subject.complete();
        this.flux.delete(id);
        this.log.log(`${matricule} déconnecté (${this.flux.size} flux restants)`);
        this.diffuserPresence();
        if (f.tab && !this.isTabOpen(f.tab)) for (const listener of this.tabClosedListeners) listener(f.tab);
      },
    };
  }

  /**
   * Qui est en ligne, agrégé par compte.
   *
   * Deux onglets d'un même officier ne font pas deux présents : ils font un
   * présent avec deux sessions. Compter les flux ferait gonfler l'effectif
   * apparent du poste de commandement.
   */
  online(): PresenceUser[] {
    const parCompte = new Map<string, PresenceUser>();
    for (const f of this.flux.values()) {
      const existant = parCompte.get(f.matricule);
      if (existant) {
        existant.sessions++;
        // On garde la PLUS ANCIENNE connexion : « en ligne depuis » doit dire
        // depuis quand l'officier est là, pas depuis quand il a ouvert un onglet.
        if (f.since < existant.since) existant.since = f.since;
      } else {
        parCompte.set(f.matricule, { matricule: f.matricule, role: f.role, sessions: 1, since: f.since });
      }
    }
    return [...parCompte.values()].sort((a, b) => a.matricule.localeCompare(b.matricule, "fr"));
  }

  /** Les présents, tels que ce compte peut les voir. Il s'y voit toujours lui-même. */
  onlineFor(viewer: Present): PresenceUser[] {
    return this.online().filter((p) => p.matricule === viewer.matricule || this.shows(viewer, p));
  }

  /** Dit qui voit qui en ligne. */
  restrictPresence(shows: (viewer: Present, other: Present) => boolean): void {
    this.shows = shows;
  }

  /** Cet onglet a-t-il une liaison ouverte ? */
  isTabOpen(tab: string): boolean {
    for (const f of this.flux.values()) if (f.tab === tab) return true;
    return false;
  }

  /** Appelle `listener` chaque fois que la DERNIÈRE liaison d'un onglet se ferme. */
  onTabClosed(listener: (tab: string) => void): void {
    this.tabClosedListeners.push(listener);
  }

  /** Pousse un événement à tous les flux ouverts. */
  emit(event: RealtimeEvent): void {
    for (const f of this.flux.values()) f.subject.next(event);
  }

  /**
   * Pousse un événement aux seuls flux de ces comptes. Ce qui ne concerne
   * que deux personnes (une conversation directe) ou une région (l'alerte
   * de son wali) ne traverse pas le fil de tout le monde.
   */
  emitTo(matricules: readonly string[], event: RealtimeEvent): void {
    const cibles = new Set(matricules.map((m) => m.toLowerCase()));
    for (const f of this.flux.values()) if (cibles.has(f.matricule.toLowerCase())) f.subject.next(event);
  }

  private diffuserPresence(): void {
    for (const f of this.flux.values()) f.subject.next({ kind: "presence", online: this.onlineFor(f) });
  }

  onModuleDestroy(): void {
    for (const f of this.flux.values()) f.subject.complete();
    this.flux.clear();
  }
}
