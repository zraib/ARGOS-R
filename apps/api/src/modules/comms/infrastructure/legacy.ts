// ============================================================================
// IRIS — reprise des échanges enregistrés avant l'ADR 0052
//
// Les conversations directes sont gardées telles quelles. Le canal d'un incident
// réunissait tout le monde : ses messages passent au canal MILITAIRE de
// l'incident, parce qu'ils peuvent nommer des moyens que les civils ne voient
// pas. Un canal thématique où quelqu'un a écrit devient un canal privé fermé :
// ceux qui y étaient le relisent, personne n'y écrit plus. Les salles vocales
// n'ont rien à reprendre.
// ============================================================================

import { emptyCommsState, type CommsState, type Message } from "@/modules/comms/domain/conversations";

interface OldMessage { id: number; who: string; initials: string; at?: string; txt: string; author?: string; attachment?: Message["attachment"]; deliveredBy?: string[]; readBy?: string[] }
interface OldChannel { id: string; name?: string; incidentId?: string; direct?: boolean; members?: string[] }
interface OldSnapshot { categories?: { chans: OldChannel[] }[]; messages?: Record<string, OldMessage[]> }

export function isLegacy(raw: unknown): raw is OldSnapshot {
  return !!raw && typeof raw === "object" && "categories" in raw;
}

export function fromLegacy(old: OldSnapshot): CommsState {
  const state = emptyCommsState();
  const kept = (list: OldMessage[]): Message[] =>
    list.map(({ id, who, initials, at, txt, author, attachment }) => ({ id, who, initials, txt, at: at ?? new Date(0).toISOString(), ...(author ? { author } : {}), ...(attachment ? { attachment } : {}) }));
  for (const ch of (old.categories ?? []).flatMap((c) => c.chans)) {
    const list = old.messages?.[ch.id] ?? [];
    if (ch.direct && ch.members?.length === 2) {
      const [a, b] = ch.members;
      state.directs.push({ id: ch.id, pair: [a, b], at: kept(list)[0]?.at ?? new Date(0).toISOString() });
      if (list.length > 0) state.messages[ch.id] = kept(list);
      for (const m of list) {
        for (const [who, marks] of [...(m.deliveredBy ?? []).map((w) => [w, state.delivered] as const), ...(m.readBy ?? []).map((w) => [w, state.read] as const)]) {
          marks[who.toLowerCase()] = { ...marks[who.toLowerCase()], [ch.id]: m.id };
        }
      }
    } else if (ch.incidentId && list.length > 0) {
      state.messages[`i-${ch.incidentId.toLowerCase()}-militaire`] = kept(list);
    } else {
      const members = [...new Set([...list.flatMap((m) => m.author ?? []), ...(ch.members ?? [])].map((m) => m.toLowerCase()))];
      // Sans auteur connu, il n'y a là que des messages d'exemple.
      if (!list.some((m) => m.author)) continue;
      const messages = kept(list);
      const id = `p-${ch.id}`;
      state.privates.push({ id, name: ch.name ?? ch.id, owner: members[0], audience: "joint", members, invited: [], at: messages[0].at, closedAt: messages[messages.length - 1].at });
      state.messages[id] = messages;
    }
  }
  state.lastId = Object.values(state.messages).flat().reduce((n, m) => Math.max(n, m.id), 0);
  return state;
}
