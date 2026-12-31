"use client";

import { useEffect, useMemo, useState } from "react";
import { SideMark } from "@/components/console";
import { Portrait } from "@/components/comms/marks";
import { useIsMe, useOnline, useRoleLabel } from "@/components/comms/useComms";
import { Icon } from "@/components/ui/Icon";
import { nomAvecGrade } from "@/lib/data/users";
import { PersonName } from "@/components/ui/PersonName";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { ChannelAudience, Contact } from "@/lib/types";

/**
 * L'annuaire où l'on choisit un correspondant ou des invités : les connectés
 * d'abord, cherchés par nom, matricule, fonction, région ou opération. Un
 * canal réservé à un côté ne propose que ceux qui peuvent y entrer.
 */
export function PeoplePicker({ label, value, onChange, multiple = false, audience = "joint", exclude = [] }: {
  label: string;
  value: readonly string[];
  onChange: (matricules: string[]) => void;
  multiple?: boolean;
  audience?: ChannelAudience;
  /** Déjà dans le canal, ou déjà invités. */
  exclude?: readonly string[];
}) {
  const m = useModules();
  const c = m.comms.create;
  const contacts = useArgos((s) => s.comContacts);
  const load = useArgos((s) => s.loadContacts);
  const online = useOnline();
  const isMe = useIsMe();
  const roleLabel = useRoleLabel();
  const [q, setQ] = useState("");
  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const words = fold(q).split(/\s+/).filter(Boolean);
    const out = new Set(exclude.map((x) => x.toLowerCase()));
    return contacts
      .filter((p) => !isMe(p.matricule) && !out.has(p.matricule.toLowerCase()) && (audience === "joint" || p.side === audience))
      .filter((p) => {
        const text = fold([nomAvecGrade(p), p.matricule, roleLabel(p.role), p.region ?? "", p.incidentId ?? ""].join(" "));
        return words.every((w) => text.includes(w));
      })
      .sort((a, b) => Number(online(b.matricule)) - Number(online(a.matricule)) || a.nom.localeCompare(b.nom, "fr"));
  }, [contacts, q, exclude, audience, isMe, online, roleLabel]);

  const pick = (p: Contact) => {
    if (!multiple) onChange([p.matricule]);
    else onChange(value.includes(p.matricule) ? value.filter((x) => x !== p.matricule) : [...value, p.matricule]);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Icon path={UI_ICONS.search} size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-fg-3" />
        <input type="search" className="input-champ cible-tactile w-full ps-8 text-base md:text-sm" placeholder={c.search_ph} aria-label={c.search_ph} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div role={multiple ? "group" : "radiogroup"} aria-label={label} className="max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-line">
        {rows.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-fg-3">{contacts.length === 0 ? c.loading : c.nobody}</p>
        ) : (
          rows.map((p) => {
            const on = value.includes(p.matricule);
            return (
              <button
                key={p.matricule}
                type="button"
                role={multiple ? "checkbox" : "radio"}
                aria-checked={on}
                onClick={() => pick(p)}
                className={`flex min-h-12 w-full items-center gap-3 border-b border-line px-3 py-2 text-start transition-colors last:border-b-0 hover:bg-surface-3 focus-visible:-outline-offset-2 ${on ? "bg-sec/[0.07]" : ""}`}
              >
                <Portrait name={p.nom} initials={p.initials} side={p.side} size={32} online={online(p.matricule)} />
                <span className="min-w-0 flex-1">
                  <PersonName nom={p.nom} grade={p.grade} className="text-[13px] font-medium text-fg" />
                  <span className="block truncate text-[11px] text-fg-3">{[roleLabel(p.role), p.incidentId ?? p.region].filter(Boolean).join(" · ")}</span>
                </span>
                <SideMark side={p.side} size="xs" className="max-sm:hidden" />
                <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center border ${multiple ? "rounded-md" : "rounded-full"} ${on ? "border-sec bg-sec text-surface" : "border-line-strong"}`}>
                  {on && <Icon path={UI_ICONS.check} size={12} strokeWidth={2.6} />}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
