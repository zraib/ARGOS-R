// ============================================================================
// IRIS — les canaux tels qu'on les range et les nomme à l'écran (ADR 0052)
//
// Le serveur dit quels canaux ce compte lit et à quel titre ; ce fichier les
// nomme dans la langue de l'interface, les range (une opération, un réseau, un
// canal privé, une personne) et compose le plan de transmissions d'une
// opération. Pur, pour être testé seul.
// ============================================================================

import { nomAvecGrade } from "@/lib/data/users";
import type { ModulesDict } from "@/lib/i18n/modules";
import type { Channel, ChannelKey, ChannelMember, ChannelMessage, ChannelThread } from "@/lib/types";
import type { Side } from "@/lib/sides";
import { roleGroupOf, isRole, type Role, type RoleGroupKey } from "@/lib/roles";

type Names = Pick<ModulesDict, "comms">;

/** Le nom d'un canal : celui de la personne, celui qu'on lui a donné, ou celui de sa place dans le dispositif. */
export function channelName(c: Channel, m: Names): string {
  if (c.name) return c.name;
  if (c.person) return nomAvecGrade(c.person);
  const base = c.key ? m.comms.names[c.key] : c.id;
  return c.zone ? `${base} · ${c.zone}` : base;
}

/** Ce qui situe un canal : l'opération, ou la région d'un réseau. */
export function channelPlace(c: Channel): string | undefined {
  if (c.incidentId) return c.incidentTitle ? `${c.incidentId} · ${c.incidentTitle}` : c.incidentId;
  return c.region;
}

/** Le nom qui se suffit hors de sa rubrique : alerte, appel en cours, résultat de recherche. */
export function channelFullName(c: Channel, m: Names): string {
  const place = c.incidentId ?? c.region;
  return place ? `${channelName(c, m)} · ${place}` : channelName(c, m);
}

const KEY_ORDER: readonly ChannelKey[] = [
  "command", "civil_authorities", "pco", "resp_military", "resp_civil",
  "common", "military", "far", "pct", "liaison_chefs", "liaison_operations", "liaison_logistique", "liaison_planification", "liaison_securite",
];
const rank = (c: Channel) => (c.key ? KEY_ORDER.indexOf(c.key) : KEY_ORDER.length);
const byPlace = (a: Channel, b: Channel) => rank(a) - rank(b) || (a.zone ?? "").localeCompare(b.zone ?? "", "fr") || (a.region ?? "").localeCompare(b.region ?? "", "fr");
const lastId = (c: Channel) => c.last?.id ?? 0;
const byActivity = (a: Channel, b: Channel) => lastId(b) - lastId(a);

/** Une opération et les canaux où ce compte entre. */
export interface OperationGroup {
  incidentId: string;
  title?: string;
  closed: boolean;
  channels: Channel[];
  unread: number;
}

export interface ChannelGroups {
  operations: OperationGroup[];
  networks: Channel[];
  privates: Channel[];
  directs: Channel[];
  /** Échanges des autres, lus au titre du contrôle (superadministrateur). */
  observed: Channel[];
}

/** Le canal d'une opération où l'on joint quelqu'un de ce côté : le militaire s'il est ouvert à ce compte, sinon le commun. */
export function incidentChannel(channels: readonly Channel[], incidentId: string, side: Side): Channel | undefined {
  const here = channels.filter((c) => c.incidentId === incidentId);
  const common = here.find((c) => c.key === "common");
  return side === "military" ? (here.find((c) => c.key === "military") ?? common) : common;
}

const total = (channels: readonly Channel[]) => channels.reduce((n, c) => n + c.unread, 0);

/** Range les canaux : l'opération la plus récemment active d'abord, les opérations closes à la fin. */
export function groupChannels(channels: readonly Channel[]): ChannelGroups {
  const operations = new Map<string, Channel[]>();
  const out: ChannelGroups = { operations: [], networks: [], privates: [], directs: [], observed: [] };
  for (const c of channels) {
    if (c.incidentId) operations.set(c.incidentId, [...(operations.get(c.incidentId) ?? []), c]);
    else if (c.kind === "network") out.networks.push(c);
    else if (c.basis === "observer") out.observed.push(c);
    else if (c.kind === "private") out.privates.push(c);
    else out.directs.push(c);
  }
  out.operations = [...operations].map(([incidentId, list]) => ({
    incidentId, title: list.find((c) => c.incidentTitle)?.incidentTitle, closed: list.every((c) => c.closed), channels: [...list].sort(byPlace), unread: total(list),
  }));
  const latest = (g: OperationGroup) => Math.max(...g.channels.map(lastId));
  out.operations.sort((a, b) => Number(a.closed) - Number(b.closed) || latest(b) - latest(a) || a.incidentId.localeCompare(b.incidentId));
  out.networks.sort(byPlace);
  out.privates.sort((a, b) => Number(a.closed) - Number(b.closed) || byActivity(a, b));
  out.directs.sort(byActivity);
  out.observed.sort(byActivity);
  return out;
}

export type ChannelFilter = "all" | "unread" | "operations" | "networks" | "private" | "direct";
export const CHANNEL_FILTERS: readonly ChannelFilter[] = ["all", "unread", "operations", "networks", "private", "direct"];

export function passes(c: Channel, filter: ChannelFilter): boolean {
  if (filter === "unread") return c.unread > 0;
  if (filter === "operations") return !!c.incidentId;
  if (filter === "networks") return c.kind === "network";
  if (filter === "private") return c.kind === "private";
  if (filter === "direct") return c.kind === "direct";
  return true;
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Les canaux dont le nom, la personne, l'opération ou la région répond à ce qui est tapé. */
export function matching(channels: readonly Channel[], raw: string, m: Names): Channel[] {
  const words = fold(raw).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...channels];
  return channels.filter((c) => {
    const text = fold([channelName(c, m), channelPlace(c) ?? "", c.person?.matricule ?? ""].join(" "));
    return words.every((w) => text.includes(w));
  });
}

export const totalUnread = total;

// --- le plan de transmissions d'une opération ---------------------------------------

/** Les trois PC, dans l'ordre où le plan les aligne. */
export const POSTS = ["pco", "pct", "far"] as const;
export type PostKey = (typeof POSTS)[number];

export interface LiaisonRow {
  channel: Channel;
  /** Les fonctions de chaque PC qui se retrouvent dans cette liaison. */
  cells: Record<PostKey, Role[]>;
}

export interface OperationPlan {
  common?: Channel;
  military?: Channel;
  /** Les réseaux internes de chaque PC : un PC FAR, un ou plusieurs PC tactiques. */
  far?: Channel;
  pcts: Channel[];
  liaisons: LiaisonRow[];
}

function postOf(role: string): PostKey | undefined {
  if (!isRole(role)) return undefined;
  const g: RoleGroupKey = roleGroupOf(role);
  return POSTS.find((p) => p === g);
}

export function planOf(group: Pick<OperationGroup, "channels">): OperationPlan {
  const one = (key: ChannelKey) => group.channels.find((c) => c.key === key);
  return {
    common: one("common"),
    military: one("military"),
    far: one("far"),
    pcts: group.channels.filter((c) => c.key === "pct"),
    liaisons: group.channels
      .filter((c) => c.kind === "liaison")
      .map((channel) => {
        const cells: LiaisonRow["cells"] = { pco: [], pct: [], far: [] };
        for (const r of channel.roles ?? []) {
          const p = postOf(r);
          if (p) cells[p].push(r as Role);
        }
        return { channel, cells };
      }),
  };
}

/** Les membres d'un canal rangés par poste, dans l'ordre de l'organigramme. */
export function membersByPost(members: readonly ChannelMember[], order: readonly RoleGroupKey[]): { key: RoleGroupKey | "other"; members: ChannelMember[] }[] {
  const groups = new Map<RoleGroupKey | "other", ChannelMember[]>();
  for (const p of members) {
    const key = isRole(p.role) ? roleGroupOf(p.role) : "other";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...order, "other" as const].flatMap((key) => (groups.has(key) ? [{ key, members: groups.get(key)! }] : []));
}

// --- le fil ---------------------------------------------------------------------------

/** Deux messages du même auteur à moins de cinq minutes se suivent sans répéter son nom. */
const RUN_MS = 5 * 60_000;

export interface ThreadLine {
  message: ChannelMessage;
  /** Premier message d'une journée : la date s'écrit au-dessus. */
  newDay: boolean;
  /** Premier message d'une prise de parole : l'auteur s'écrit au-dessus. */
  head: boolean;
  /** Premier message non lu à l'ouverture du canal. */
  firstUnread: boolean;
}

/** Le fil, prêt à rendre : journées, prises de parole, et où commence ce qu'on n'a pas lu. */
export function threadLines(messages: readonly ChannelMessage[], me: string | undefined, readUpTo: number): ThreadLine[] {
  const mine = (m: ChannelMessage) => !!me && m.author?.toLowerCase() === me.toLowerCase();
  let marked = false;
  return messages.map((message, i) => {
    const prev = messages[i - 1];
    const newDay = !prev || new Date(prev.at).toDateString() !== new Date(message.at).toDateString();
    const follows =
      !!prev && !newDay && !prev.event && !message.event && prev.author === message.author && prev.who === message.who &&
      new Date(message.at).getTime() - new Date(prev.at).getTime() < RUN_MS;
    const firstUnread = !marked && readUpTo > 0 && message.id > readUpTo && !mine(message);
    if (firstUnread) marked = true;
    return { message, newDay, head: !message.event && (!follows || firstUnread), firstUnread };
  });
}

/**
 * Réunit une lecture du serveur et ce qui est déjà à l'écran. La lecture fait
 * foi ; les messages plus anciens déjà chargés restent, sauf si un trou les
 * sépare d'elle (une longue coupure) : mieux vaut les recharger que sauter.
 */
export function mergeThread(prev: ChannelThread | undefined, next: ChannelThread): ChannelThread {
  if (!prev || prev.messages.length === 0 || next.messages.length === 0) return next;
  const first = next.messages[0].id;
  if (next.more && prev.messages[prev.messages.length - 1].id < first) return next;
  const older = prev.messages.filter((m) => m.id < first);
  // Arrivé par le flux pendant que la lecture revenait.
  const lastRead = next.messages[next.messages.length - 1].id;
  const newer = prev.messages.filter((m) => m.id > lastRead);
  return { ...next, messages: [...older, ...next.messages, ...newer], more: older.length > 0 ? prev.more : next.more };
}

/** Ajoute (ou remplace) un message dans un fil, à sa place. */
export function withMessage(messages: readonly ChannelMessage[], m: ChannelMessage): ChannelMessage[] {
  const others = messages.filter((x) => x.id !== m.id);
  const at = others.findIndex((x) => x.id > m.id);
  return at === -1 ? [...others, m] : [...others.slice(0, at), m, ...others.slice(at)];
}
