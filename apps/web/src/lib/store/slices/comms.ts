// ============================================================================
// lib/store/slices/comms.ts — le centre de communication (ADR 0052)
//
// Tranche du magasin Zustand. Le serveur tient tout : les canaux où ce compte
// entre, les messages, les non-lus. La tranche garde la liste des canaux, les
// fils ouverts sur ce poste, et les tient à jour avec ce que le flux temps
// réel pousse (`onMessage`, `onErased`, `onReceipt`, `onChannelChanged`).
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import type { CreatePrivateChannelBody } from "@/lib/api-client";
import { mergeThread, withMessage } from "@/lib/comms/channels";
import { withAck } from "@/lib/comms/flash";
import { applyReceipt } from "@/lib/comms/receipts";
import type { Channel, ChannelInvitation, ChannelMessage, ChannelThread, CommsView, Contact, FlashAlert, MessageHit } from "@/lib/types";
import { messageOf } from "@/lib/store/slices/roster";

/** Un geste abouti, ou ce que le serveur a répondu. */
export type CommsOutcome<T = undefined> = { ok: true; data: T } | { ok: false; message?: string };

export interface CommsSlice {
  comStatus: "idle" | "ready" | "denied";
  comChannels: Channel[];
  comInvitations: ChannelInvitation[];
  /** Les messages Flash à accuser. */
  comFlashes: FlashAlert[];
  /** Ceux dont l'accusé n'est pas parti (liaison coupée) : ils reviennent avec elle. */
  comFlashHeld: number[];
  /** Les fils ouverts sur ce poste, par canal. */
  comThreads: Record<string, ChannelThread>;
  /** Les comptes que l'on peut joindre, chargés à la demande. */
  comContacts: Contact[];
  /** Pose la liste servie par `GET /comms`. */
  putComms: (view: CommsView) => void;
  resetComms: () => void;
  loadComms: () => Promise<void>;
  loadContacts: () => Promise<void>;
  /** Lit (ou relit) un fil. `missing` : ce canal n'existe pas pour ce compte. */
  openThread: (id: string) => Promise<"ready" | "missing" | "error">;
  loadOlder: (id: string) => Promise<boolean>;
  sendMessage: (id: string, txt: string, attachmentId?: string) => Promise<CommsOutcome>;
  eraseMessage: (id: string, messageId: number) => Promise<CommsOutcome>;
  sendFlash: (id: string, txt: string) => Promise<CommsOutcome>;
  ackFlash: (id: string, messageId: number) => Promise<CommsOutcome>;
  holdFlash: (messageId: number) => void;
  /** Porte un message d'un canal militaire dans le canal commun de l'opération. */
  shareMessage: (id: string, messageId: number) => Promise<CommsOutcome>;
  searchMessages: (q: string) => Promise<MessageHit[] | null>;
  /** Ouvre (ou retrouve) la conversation directe avec un compte ; rend son identifiant. */
  openDirect: (matricule: string) => Promise<CommsOutcome<string>>;
  createPrivate: (body: CreatePrivateChannelBody) => Promise<CommsOutcome<string>>;
  inviteTo: (id: string, matricules: string[]) => Promise<CommsOutcome>;
  answerInvitation: (id: string, accept: boolean) => Promise<CommsOutcome>;
  leaveChannel: (id: string) => Promise<CommsOutcome>;
  removeFromChannel: (id: string, matricule: string) => Promise<CommsOutcome>;
  renameChannel: (id: string, name: string) => Promise<CommsOutcome>;
  closeChannel: (id: string) => Promise<CommsOutcome>;
  /** Le canal est sous les yeux : tout ce qui y est arrivé est lu. */
  markRead: (id: string) => void;
  // --- ce que le flux pousse ---
  onMessage: (channelId: string, message: ChannelMessage) => void;
  onErased: (channelId: string, messageId: number, at: string) => void;
  onReceipt: (channelId: string, by: string, state: "delivered" | "read", upToId: number) => void;
  /** Un Flash attend ce compte, ou ne l'attend plus. Rend `true` s'il en est arrivé un. */
  onFlash: () => Promise<boolean>;
  onFlashAck: (channelId: string, messageId: number, by: string, acked: number) => void;
  /** La liste a changé (invitation, arrivée, départ, nom, fermeture) : on la relit. */
  onChannelChanged: (channelId: string) => Promise<void>;
  /** La liaison est revenue : ce qui est arrivé pendant la coupure se relit. */
  resyncComms: () => Promise<void>;
}

const EMPTY = { comChannels: [], comInvitations: [], comFlashes: [], comFlashHeld: [], comThreads: {}, comContacts: [] };

/** Le dernier message, tel que la liste le montre. */
function lastOf(m: ChannelMessage): NonNullable<Channel["last"]> {
  return {
    id: m.id, at: m.at, who: m.who, txt: m.txt.slice(0, 140), attachment: !!m.attachment, deleted: !!m.deletedAt,
    ...(m.author ? { author: m.author } : {}), ...(m.event ? { event: m.event } : {}), ...(m.flash ? { flash: true as const } : {}),
  };
}

export const createCommsSlice: StateCreator<ArgosState, [], [], CommsSlice> = (set, get) => {
  const isMe = (matricule: string | undefined) => !!matricule && matricule.toLowerCase() === get().sessionUser?.matricule.toLowerCase();
  /** Un canal se lit à deux endroits : le centre de communication, et une fenêtre flottante. */
  const underEyes = (id: string) => id === get().rtActiveChannel || get().chatOpen.includes(id);
  const patch = (id: string, change: (c: Channel) => Channel) => set((s) => ({ comChannels: s.comChannels.map((c) => (c.id === id ? change(c) : c)) }));
  const upsert = (view: Channel) =>
    set((s) => ({ comChannels: s.comChannels.some((c) => c.id === view.id) ? s.comChannels.map((c) => (c.id === view.id ? view : c)) : [...s.comChannels, view] }));
  const putMessage = (id: string, m: ChannelMessage) =>
    set((s) => {
      const thread = s.comThreads[id];
      return {
        comChannels: s.comChannels.map((c) => (c.id === id && (c.last?.id ?? 0) <= m.id ? { ...c, last: lastOf(m) } : c)),
        ...(thread ? { comThreads: { ...s.comThreads, [id]: { ...thread, messages: withMessage(thread.messages, m) } } } : {}),
      };
    });
  const drop = (id: string) => {
    set((s) => {
      const { [id]: _gone, ...rest } = s.comThreads;
      return { comThreads: rest, comChannels: s.comChannels.filter((c) => c.id !== id), chatOpen: s.chatOpen.filter((x) => x !== id) };
    });
  };
  const failed = (error: unknown): { ok: false; message?: string } => ({ ok: false, message: messageOf(error) });
  const done: CommsOutcome = { ok: true, data: undefined };
  /** Un geste sur un canal privé rend le canal : la liste et le fil ouvert suivent. */
  const applied = (res: { data?: Channel; error?: unknown } | null): CommsOutcome => {
    if (!res?.data) return failed(res?.error);
    upsert(res.data);
    if (get().comThreads[res.data.id]) void get().openThread(res.data.id);
    return done;
  };

  /** Mon message est parti : le flux peut l'avoir apporté avant la réponse, `withMessage` ne le double pas. */
  const sent = (id: string, res: { data?: ChannelMessage; error?: unknown } | null): CommsOutcome => {
    if (!res?.data) return failed(res?.error);
    const message = res.data;
    putMessage(id, message);
    patch(id, (c) => ({ ...c, unread: 0, readUpTo: Math.max(c.readUpTo, message.id) }));
    return done;
  };

  return {
    comStatus: "idle",
    ...EMPTY,
    putComms: (view) =>
      set({
        comStatus: "ready",
        comInvitations: view.invitations,
        comFlashes: view.flashes,
        // Ce qu'on a sous les yeux n'est jamais « non lu », même si la lecture est partie avant l'accusé.
        comChannels: view.channels.map((c) => (c.unread > 0 && underEyes(c.id) ? { ...c, unread: 0 } : c)),
      }),
    resetComms: () => set({ comStatus: "idle", ...EMPTY }),
    loadComms: async () => {
      const res = await api.getComms().catch(() => null);
      if (res?.data) get().putComms(res.data);
      else if (res?.response.status === 403) set({ comStatus: "denied", ...EMPTY });
    },
    loadContacts: async () => {
      const res = await api.getCommsDirectory().catch(() => null);
      if (res?.data) set({ comContacts: res.data });
    },
    openThread: async (id) => {
      const res = await api.getChannel(id).catch(() => null);
      if (res?.data) {
        const next = res.data;
        set((s) => ({ comThreads: { ...s.comThreads, [id]: mergeThread(s.comThreads[id], next) } }));
        upsert(next.channel);
        if (underEyes(id)) get().markRead(id);
        return "ready";
      }
      if (res?.response.status === 404) {
        drop(id);
        return "missing";
      }
      return "error";
    },
    loadOlder: async (id) => {
      const thread = get().comThreads[id];
      if (!thread?.more || thread.messages.length === 0) return false;
      const res = await api.getChannel(id, thread.messages[0].id).catch(() => null);
      const page = res?.data;
      if (!page) return false;
      set((s) => {
        const now = s.comThreads[id];
        if (!now) return {};
        const known = new Set(now.messages.map((m) => m.id));
        return { comThreads: { ...s.comThreads, [id]: { ...now, more: page.more, messages: [...page.messages.filter((m) => !known.has(m.id)), ...now.messages] } } };
      });
      return true;
    },
    sendMessage: async (id, txt, attachmentId) => sent(id, await api.sendMessage(id, txt, attachmentId).catch(() => null)),
    sendFlash: async (id, txt) => sent(id, await api.sendFlash(id, txt).catch(() => null)),
    ackFlash: async (id, messageId) => {
      const res = await api.ackFlash(id, messageId).catch(() => null);
      if (!res?.data) {
        // Supprimé, ou canal fermé entre-temps : la liste relue ne le porte plus.
        if (res) void get().loadComms();
        return failed(res?.error);
      }
      const before = get().comChannels.find((c) => c.id === id);
      get().putComms(res.data);
      const thread = get().comThreads[id];
      if (thread) set((s) => ({ comThreads: { ...s.comThreads, [id]: withAck(thread, messageId, 0, true) } }));
      // Le Flash était le seul message à lire du canal : l'accuser, c'est l'avoir lu.
      if (before?.unread === 1 && before.last?.id === messageId) get().markRead(id);
      return done;
    },
    holdFlash: (messageId) => set((s) => ({ comFlashHeld: [...s.comFlashHeld, messageId] })),
    eraseMessage: async (id, messageId) => {
      const res = await api.eraseMessage(id, messageId).catch(() => null);
      if (!res?.data) return failed(res?.error);
      get().onErased(id, messageId, res.data.deletedAt ?? new Date().toISOString());
      return done;
    },
    shareMessage: async (id, messageId) => {
      const res = await api.shareMessage(id, messageId).catch(() => null);
      return res?.data ? done : failed(res?.error);
    },
    searchMessages: async (q) => (await api.searchMessages(q).catch(() => null))?.data ?? null,
    openDirect: async (matricule) => {
      const res = await api.openDirectChannel(matricule).catch(() => null);
      if (!res?.data) return failed(res?.error);
      upsert(res.data);
      return { ok: true, data: res.data.id };
    },
    createPrivate: async (body) => {
      const res = await api.createPrivateChannel(body).catch(() => null);
      if (!res?.data) return failed(res?.error);
      upsert(res.data);
      return { ok: true, data: res.data.id };
    },
    inviteTo: async (id, matricules) => applied(await api.inviteToChannel(id, matricules).catch(() => null)),
    removeFromChannel: async (id, matricule) => applied(await api.removeFromChannel(id, matricule).catch(() => null)),
    renameChannel: async (id, name) => applied(await api.renameChannel(id, name).catch(() => null)),
    closeChannel: async (id) => applied(await api.closeChannel(id).catch(() => null)),
    answerInvitation: async (id, accept) => {
      const res = await api.answerInvitation(id, accept).catch(() => null);
      if (!res?.data) {
        // L'invitation a pu être retirée entre-temps : la liste le dira.
        void get().loadComms();
        return failed(res?.error);
      }
      get().putComms(res.data);
      return done;
    },
    leaveChannel: async (id) => {
      const res = await api.leaveChannel(id).catch(() => null);
      if (!res?.data) return failed(res?.error);
      drop(id);
      get().putComms(res.data);
      return done;
    },
    markRead: (id) => {
      const s = get();
      const channel = s.comChannels.find((c) => c.id === id);
      if (!channel || channel.basis === "observer") return;
      const upTo = Math.max(channel.last?.id ?? 0, s.comThreads[id]?.messages.at(-1)?.id ?? 0);
      if (channel.unread > 0) patch(id, (c) => ({ ...c, unread: 0 }));
      if (upTo === 0 || channel.readUpTo >= upTo) return;
      patch(id, (c) => ({ ...c, readUpTo: upTo }));
      void api.sendReceipt(id, "read", upTo).catch(() => null);
    },
    onMessage: (id, message) => {
      const channel = get().comChannels.find((c) => c.id === id);
      // Un canal vide jusque-là n'était pas dans la liste de ce compte (un chef lit les réseaux de ses cellules).
      if (!channel) {
        void get().loadComms();
        return;
      }
      const known = message.id <= (channel.last?.id ?? 0);
      putMessage(id, message);
      if (known || message.event || isMe(message.author) || channel.basis === "observer") return;
      if (underEyes(id)) {
        get().markRead(id);
        return;
      }
      patch(id, (c) => ({ ...c, unread: c.unread + 1 }));
      if (channel.kind === "direct") void api.sendReceipt(id, "delivered", message.id).catch(() => null);
    },
    onErased: (id, messageId, at) =>
      set((s) => {
        // Le superadministrateur garde le texte sous les yeux ; les autres n'en gardent que la trace.
        const blank = (m: ChannelMessage): ChannelMessage => {
          if (s.role === "superadmin") return { ...m, deletedAt: at };
          const { attachment: _file, sharedFrom: _from, ...rest } = m;
          return { ...rest, txt: "", deletedAt: at };
        };
        const thread = s.comThreads[id];
        const last = (c: Channel): Channel["last"] =>
          c.last?.id === messageId ? { ...c.last, deleted: true, attachment: false, txt: s.role === "superadmin" ? c.last.txt : "" } : c.last;
        return {
          comChannels: s.comChannels.map((c) =>
            // Supprimé avant d'être lu : il ne reste rien à lire.
            c.id === id ? { ...c, last: last(c), unread: messageId > c.readUpTo ? Math.max(0, c.unread - 1) : c.unread } : c,
          ),
          ...(thread ? { comThreads: { ...s.comThreads, [id]: { ...thread, messages: thread.messages.map((m) => (m.id === messageId ? blank(m) : m)) } } } : {}),
        };
      }),
    onReceipt: (id, by, state, upToId) => {
      const thread = get().comThreads[id];
      if (!thread) return;
      const next = applyReceipt(thread, by, state, upToId);
      if (next !== thread) set((s) => ({ comThreads: { ...s.comThreads, [id]: next } }));
    },
    onFlash: async () => {
      const known = new Set(get().comFlashes.map((f) => f.message.id));
      await get().loadComms();
      return get().comFlashes.some((f) => !known.has(f.message.id));
    },
    onFlashAck: (id, messageId, by, acked) => {
      const thread = get().comThreads[id];
      if (thread) set((s) => ({ comThreads: { ...s.comThreads, [id]: withAck(thread, messageId, acked, isMe(by)) } }));
    },
    onChannelChanged: async (id) => {
      await get().loadComms();
      if (get().comThreads[id]) await get().openThread(id);
    },
    resyncComms: async () => {
      set({ comFlashHeld: [] });
      await get().loadComms();
      const shown = Object.keys(get().comThreads);
      const open = shown.filter(underEyes);
      // Un fil gardé en mémoire mais que personne ne regarde se relira à sa prochaine ouverture.
      set((s) => ({ comThreads: Object.fromEntries(Object.entries(s.comThreads).filter(([id]) => open.includes(id))) }));
      await Promise.all(open.map((id) => get().openThread(id)));
    },
  };
};
