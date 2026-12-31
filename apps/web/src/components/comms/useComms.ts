"use client";

import { useCallback, useMemo } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { nomSeul } from "@/lib/data/users";
import type { Channel } from "@/lib/types";
import { isRole } from "@/lib/roles";

/** Qui est connecté, par matricule. */
export function useOnline(): (matricule: string | undefined) => boolean {
  const online = useArgos((s) => s.rtOnline);
  const set = useMemo(() => new Set(online.map((u) => u.matricule.toLowerCase())), [online]);
  return useCallback((m) => !!m && set.has(m.toLowerCase()), [set]);
}

export function useIsMe(): (matricule: string | undefined) => boolean {
  const me = useArgos((s) => s.sessionUser?.matricule.toLowerCase());
  return useCallback((m) => !!m && !!me && m.toLowerCase() === me, [me]);
}

/** La fonction d'une personne, dans la langue de l'interface. */
export function useRoleLabel(): (role: string) => string {
  const { roles } = useModules();
  return useCallback((role) => (isRole(role) ? roles[role] : role), [roles]);
}

/** « 3 messages non lus ». */
export function useUnreadLabel(): (n: number) => string {
  const l = useModules().comms.list;
  const f = useFormat();
  return useCallback((n) => (n === 1 ? l.unread_one : tpl(l.unread_many, { n: f.n(n) })), [l, f]);
}

/** Ce que la liste montre du dernier message. */
export function useLastLine(): (c: Channel) => string {
  const m = useModules().comms;
  const isMe = useIsMe();
  return useCallback(
    (c) => {
      const last = c.last;
      if (!last) return m.list.no_message;
      const who = isMe(last.author) ? m.you : nomSeul(last.who);
      if (last.event) return tpl(m.thread.events[last.event], { name: last.who, txt: last.txt });
      const said = last.deleted && !last.txt ? m.list.deleted : last.flash && !last.deleted ? `${m.flash.mark} · ${last.txt}` : last.txt || m.list.attachment;
      // Dans une conversation à deux, on sait qui parle : seul « Vous » se précise.
      return c.kind === "direct" && c.basis === "member" && !isMe(last.author) ? said : `${who}\u00a0: ${said}`;
    },
    [m, isMe],
  );
}
