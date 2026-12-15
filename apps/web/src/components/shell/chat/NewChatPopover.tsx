"use client";

import { useEffect, useMemo, useState } from "react";
import { tpl } from "@/lib/i18n/format";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import type { DirectoryEntry, PresenceUser } from "@/lib/types";

/** Nom lisible d'un compte d'après l'annuaire ; à défaut, son matricule. */
function nomDe(annuaire: readonly DirectoryEntry[], matricule: string): string {
  const u = annuaire.find((x) => x.matricule.toLowerCase() === matricule.toLowerCase());
  return u ? (u.grade ? `${u.grade} ${u.nom}` : u.nom) : matricule;
}

/**
 * Choisir un correspondant : ceux qui sont connectés MAINTENANT en premier —
 * une conversation à chaud se tient avec qui est là — puis l'annuaire, pour
 * laisser un mot à qui ne l'est pas.
 */
export function NewChatPopover({
  offset, bottom, mobile, limit, onClose,
}: {
  offset: number;
  bottom: number;
  mobile: boolean;
  limit: number;
  onClose: () => void;
}) {
  const t = useDict();
  const { roles } = useModules();
  const rtOnline = useArgos((s) => s.rtOnline);
  const sessionUser = useArgos((s) => s.sessionUser);
  const comDirectory = useArgos((s) => s.comDirectory);
  const loadCommsDirectory = useArgos((s) => s.loadCommsDirectory);
  const startChatWith = useArgos((s) => s.startChatWith);
  const showToast = useArgos((s) => s.showToast);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (comDirectory.length === 0) void loadCommsDirectory();
  }, [comDirectory.length, loadCommsDirectory]);

  const moi = sessionUser?.matricule.toLowerCase();
  const filtre = q.trim().toLowerCase();
  const { connectes, annuaire } = useMemo(() => {
    const correspond = (m: string) => !filtre || `${m} ${nomDe(comDirectory, m)}`.toLowerCase().includes(filtre);
    const connectes: PresenceUser[] = rtOnline.filter((u) => u.matricule.toLowerCase() !== moi && correspond(u.matricule));
    const enLigne = new Set(connectes.map((u) => u.matricule.toLowerCase()));
    const annuaire: DirectoryEntry[] = comDirectory.filter(
      (u) => u.matricule.toLowerCase() !== moi && !enLigne.has(u.matricule.toLowerCase()) && correspond(u.matricule),
    );
    return { connectes, annuaire };
  }, [rtOnline, comDirectory, moi, filtre]);

  const choisir = async (matricule: string) => {
    if (busy) return;
    setBusy(matricule);
    try {
      await startChatWith(matricule, limit);
      onClose();
    } catch (err: unknown) {
      showToast(tpl(t.toast_fail_why, { v: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(null);
    }
  };

  const ligne = (matricule: string, sousTitre: string, online: boolean) => (
    <button
      key={matricule}
      type="button"
      onClick={() => void choisir(matricule)}
      disabled={busy !== null}
      className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-start transition-colors hover:bg-surface-3 disabled:opacity-50"
    >
      <span className="relative shrink-0">
        <Avatar nom={nomDe(comDirectory, matricule)} size={30} />
        <span
          aria-hidden="true"
          className={`absolute -bottom-px -end-px h-2.5 w-2.5 rounded-full ring-2 ring-surface ${online ? "bg-emerald-500" : "border-2 border-fg-3 bg-surface"}`}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-fg">{nomDe(comDirectory, matricule)}</span>
        <span className="block truncate text-[11px] text-fg-3">{sousTitre}</span>
      </span>
    </button>
  );

  return (
    <div
      role="dialog"
      aria-label={t.ch_new}
      className={`anim-fenetre-in fixed z-40 flex max-h-[min(420px,60dvh)] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay ${
        mobile ? "inset-x-2" : "w-[300px]"
      }`}
      style={{ bottom, insetInlineEnd: mobile ? undefined : offset }}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <h2 className="surtitre min-w-0 flex-1 truncate">{t.ch_new}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.cp_close}
          className="cible-tactile -me-1.5 flex shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-surface-3 hover:text-fg lg:min-h-0 lg:min-w-0 lg:p-1.5"
        >
          <Icon path={UI_ICONS.close} size={14} strokeWidth={2.2} />
        </button>
      </div>
      <div className="shrink-0 px-3 pt-2">
        <input
          className="input-champ w-full text-base md:text-sm"
          placeholder={t.ch_search}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus={!mobile}
          aria-label={t.ch_search}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
        {connectes.length > 0 && (
          <div className="surtitre px-3 pb-0.5 pt-2 text-emerald-700 dark:text-emerald-400">{t.ch_online_now}</div>
        )}
        {connectes.map((u) => ligne(u.matricule, roles[u.role as Role] ?? u.role, true))}
        {annuaire.length > 0 && (
          <div className="surtitre px-3 pb-0.5 pt-2">{t.ch_directory}</div>
        )}
        {annuaire.map((u) => ligne(u.matricule, u.matricule, false))}
        {connectes.length === 0 && annuaire.length === 0 && (
          <p className="px-3 py-5 text-center text-xs text-fg-3">{t.ch_nobody}</p>
        )}
      </div>
    </div>
  );
}
