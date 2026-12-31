// ============================================================================
// IRIS — le message Flash côté poste (réponse 55, ADR 0053)
// ============================================================================

import type { Channel, ChannelMember, ChannelThread, FlashRecipient } from "@/lib/types";

/** Longueur admise par le serveur : un Flash se lit d'un coup d'œil. */
export const FLASH_MAX = 500;

const isAdministration = (role: string) => role === "admin" || role === "superadmin";

/** Ceux qui devront l'accuser : les autres membres du canal ; l'administration n'a pas de fonction dans l'opération. */
export function flashRecipients(c: Pick<Channel, "kind">, members: readonly ChannelMember[], me: string | undefined): ChannelMember[] {
  const byDuty = c.kind !== "private" && c.kind !== "direct";
  return members.filter((p) => p.basis === "member" && p.matricule.toLowerCase() !== me?.toLowerCase() && !(byDuty && isAdministration(p.role)));
}

/** Ceux qu'on attend encore en tête, les connectés d'abord ; puis les accusés, du plus ancien au plus récent. */
export function sortRecipients(people: readonly FlashRecipient[], online: (matricule: string) => boolean): FlashRecipient[] {
  return [...people].sort((a, b) => {
    if (!a.at !== !b.at) return a.at ? 1 : -1;
    if (a.at && b.at) return a.at.localeCompare(b.at);
    return Number(online(b.matricule)) - Number(online(a.matricule)) || a.nom.localeCompare(b.nom, "fr");
  });
}

/** Un accusé de plus sur un Flash du fil. Le compte vient du serveur : relu entre-temps, il ne recule pas. */
export function withAck(thread: ChannelThread, messageId: number, acked: number, byMe: boolean): ChannelThread {
  return {
    ...thread,
    messages: thread.messages.map((m) => {
      if (m.id !== messageId || !m.flash) return m;
      const { mine, ...count } = m.flash;
      return { ...m, flash: { ...count, acked: Math.max(count.acked, acked), ...(mine && !byMe ? { mine } : {}) } };
    }),
  };
}
