import type { Channel, ChannelMember, ChannelMessage, ChannelThread } from "@/lib/types";

/** Un canal comme le serveur le rend, à compléter au cas par cas. */
export const canal = (id: string, extra: Partial<Channel> = {}): Channel => ({
  id, kind: "network", audience: "military", basis: "member", canWrite: true, canShare: false, closed: false, unread: 0, readUpTo: 0, ...extra,
});

export const message = (id: number, extra: Partial<ChannelMessage> = {}): ChannelMessage => ({
  id, who: "Cdt Alami", initials: "HA", author: "h.alami", at: new Date(2026, 8, 10, 10, id).toISOString(), txt: "…", ...extra,
});

/** Le dernier message d'un canal, tel que la liste l'annonce. */
export const dernier = (id: number): NonNullable<Channel["last"]> => ({ id, who: "x", at: "2026-09-10T10:00:00Z", txt: "…", attachment: false, deleted: false });

export const membre = (matricule: string, role: string, extra: Partial<ChannelMember> = {}): ChannelMember => ({ matricule, nom: matricule, initials: "XX", side: "military", role, basis: "member", ...extra });

export const fil = (messages: ChannelMessage[], extra: Partial<ChannelThread> = {}): ChannelThread =>
  ({ channel: canal("c"), members: [], more: false, read: {}, delivered: {}, messages, ...extra });
