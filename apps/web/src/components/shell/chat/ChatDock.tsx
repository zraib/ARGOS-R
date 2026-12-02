"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useArgos, useDict } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import {
  CHAT_MARGIN_SM,
  CHAT_MARGIN_XS,
  CHAT_MOBILE_MAX,
  CHAT_WINDOWS_END_SM,
  CHAT_WINDOWS_END_XS,
  correspondentOf,
  directChannels,
  isOnline,
  maxOpenWindows,
  orderConversations,
  unreadDirect,
  windowOffset,
} from "@/lib/chat";
import { ChatHead } from "@/components/shell/chat/ChatHead";
import { ChatWindow } from "@/components/shell/chat/ChatWindow";
import { NewChatPopover } from "@/components/shell/chat/NewChatPopover";
import { useExitList } from "@/components/shell/chat/useExitList";
import { useViewportWidth } from "@/components/shell/chat/useViewportWidth";
import { HREF } from "@/lib/nav";
import { FAB_BADGE, FAB_DISC, FAB_SIZE, FAB_TIP } from "@/components/shell/copilot/floating";

// ============================================================================
// ARGOS — conversations à chaud : le dock flottant, façon messagerie instantanée
//
// Un bouton à côté du Copilot. Au clic, les têtes des conversations directes
// se déroulent à l'horizontale, vers le bord de départ ; une tête ouvre sa
// fenêtre au-dessus de la rangée ; un clic hors du dock, ou Échap, replie tout
// — chaque mouvement animé, et coupé si l'opérateur réduit les animations.
//
// RIEN NE SE RECOUVRE. La rangée occupe la hauteur du bouton flottant, sous
// les commandes natives de la carte (remontées de 88 px au bureau) ; les
// fenêtres montent depuis la rangée, à partir de la colonne des boutons, et
// jamais plus que ce que la largeur permet sans atteindre la réserve du bord
// de départ (mesure, coordonnées). Sur téléphone : une fenêtre, pleine largeur,
// et les têtes défilent. Le centre de communication n'affiche pas le dock : il
// montre déjà tout.
// ============================================================================

/** Durée de l'animation de sortie (voir globals.css) — le temps de garder l'élément rendu. */
const EXIT_MS = 200;
/** Échelonnement des têtes depuis le bouton. */
const STAGGER_MS = 35;
/**
 * Les réserves de `lib/chat` (bord de fin et bas des fenêtres) sont comptées
 * pour un bouton de 56 px : avec le disque partagé, plus petit, tout ce qui
 * s'aligne sur lui se rapproche du coin d'autant.
 */
const RETRAIT = 56 - FAB_SIZE;

export function ChatDock({ besideCopilot }: { besideCopilot: boolean }) {
  const t = useDict();
  const pathname = usePathname();
  const comCats = useArgos((s) => s.comCats);
  const comMsgs = useArgos((s) => s.comMsgs);
  const rtUnread = useArgos((s) => s.rtUnread);
  const rtOnline = useArgos((s) => s.rtOnline);
  const sessionUser = useArgos((s) => s.sessionUser);
  const dockOpen = useArgos((s) => s.chatDockOpen);
  const open = useArgos((s) => s.chatOpen);
  const toggleDock = useArgos((s) => s.toggleChatDock);
  const openChat = useArgos((s) => s.openChat);
  const closeAll = useArgos((s) => s.closeAllChats);
  const width = useViewportWidth();
  const [nouveau, setNouveau] = useState(false);
  const zone = useRef<HTMLDivElement>(null);

  const chans = useMemo(() => directChannels(comCats), [comCats]);
  const ordonnees = useMemo(() => orderConversations(chans, comMsgs, open), [chans, comMsgs, open]);
  const nonLus = unreadDirect(chans, rtUnread);
  const mobile = width < CHAT_MOBILE_MAX;
  const limite = maxOpenWindows(width, besideCopilot);
  // Une fenêtre ouverte sur un canal qui a disparu (canal supprimé) ne se rend pas.
  const fenetres = useMemo(() => open.filter((id) => chans.some((c) => c.id === id)).slice(0, limite), [open, chans, limite]);

  // Clic hors du dock, ou Échap : tout se replie — têtes, fenêtres, sélecteur.
  const actif = dockOpen || open.length > 0 || nouveau;
  useEffect(() => {
    if (!actif) return;
    const dehors = (e: PointerEvent) => {
      if (!zone.current?.contains(e.target as Node)) {
        closeAll();
        setNouveau(false);
      }
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeAll();
        setNouveau(false);
      }
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [actif, closeAll]);

  const tetes = useExitList(dockOpen ? ordonnees.map((c) => c.id) : [], EXIT_MS);
  // Sur téléphone, le sélecteur prend la place de la fenêtre : un seul panneau à la fois.
  const rendues = useExitList(mobile && nouveau ? [] : fenetres, EXIT_MS);

  // Le centre de communication montre déjà tout : pas de dock par-dessus.
  if (pathname === HREF.comms) return null;

  const bas = (mobile ? CHAT_WINDOWS_END_XS : CHAT_WINDOWS_END_SM) - RETRAIT;
  // À côté du Copilot : marge + disque + 12 px de respiration.
  const boutonEnd = besideCopilot ? "end-[4.75rem] sm:end-[5.25rem]" : "end-4 sm:end-6";
  const decalage = (rang: number) => windowOffset(rang, width, besideCopilot) - (besideCopilot ? RETRAIT : 0);
  const marge = mobile ? CHAT_MARGIN_XS : CHAT_MARGIN_SM;
  const canal = (id: string) => chans.find((c) => c.id === id);
  const libelle = nonLus > 0 ? `${t.ch_open} — ${nonLus} ${nonLus > 1 ? t.notif_unread_many : t.notif_unread_one}` : t.ch_open;
  // Les têtes s'alignent depuis le bouton : la plus récente (rang 0) est la
  // plus proche de lui, donc la DERNIÈRE de la rangée ; l'échelonnement part
  // d'elle. En RTL la rangée se renverse d'elle-même.
  const teteRendues = [...tetes].reverse();
  const caches = Math.max(0, ordonnees.length - tetes.filter((h) => !h.leaving).length);

  return (
    <div ref={zone} data-chat-dock>
      <div
        className={`fixed bottom-4 z-40 flex items-center gap-2 sm:bottom-6 ${boutonEnd}`}
        style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {/* Rangée des têtes : défilable quand elles ne tiennent pas (téléphone).
            Sa marge intérieure laisse voir anneaux et compteurs que le
            défilement rognerait ; la marge négative la ramène à la hauteur du
            bouton, qui reste ainsi aligné sur celui du Copilot. */}
        {(tetes.length > 0 || dockOpen) && (
          <div
            className="-my-1.5 flex max-w-[calc(100vw-9.5rem)] items-center gap-2 overflow-x-auto px-1.5 py-2 sm:max-w-[min(60vw,640px)]"
            style={{ scrollbarWidth: "none" }}
          >
            {dockOpen && (
              <button
                type="button"
                onClick={() => setNouveau((v) => !v)}
                title={t.ch_new}
                aria-label={t.ch_new}
                aria-expanded={nouveau}
                className={`anim-tete-in flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-dashed transition-colors ${
                  nouveau
                    ? "border-accent bg-surface-3 text-accent"
                    : "border-line-strong bg-surface text-fg-2 hover:border-accent hover:text-fg"
                }`}
                style={{ animationDelay: `${tetes.length * STAGGER_MS}ms` }}
              >
                <Icon path={UI_ICONS.plus} size={18} strokeWidth={2.2} />
              </button>
            )}
            {caches > 0 && dockOpen && <span className="sr-only">{tpl(t.ch_more, { n: caches })}</span>}
            {teteRendues.map((h, i) => {
              const ch = canal(h.id);
              if (!ch) return null;
              // Rang depuis le bouton : la dernière de la rangée est la plus proche.
              const rang = teteRendues.length - 1 - i;
              return (
                <ChatHead
                  key={h.id}
                  name={ch.name}
                  online={isOnline(correspondentOf(ch, sessionUser?.matricule), rtOnline)}
                  unread={rtUnread[h.id] ?? 0}
                  active={open.includes(h.id)}
                  leaving={h.leaving}
                  delayMs={h.leaving ? 0 : rang * STAGGER_MS}
                  onClick={() => {
                    setNouveau(false);
                    openChat(h.id, limite);
                  }}
                />
              );
            })}
            {dockOpen && ordonnees.length === 0 && (
              // Deux lignes au plus : plus haute que la rangée, la bulle passerait
              // sous la fenêtre qui s'ouvre au-dessus d'elle.
              <span
                title={t.ch_none}
                className="anim-tete-in line-clamp-2 max-w-[260px] rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium leading-snug text-fg-2 shadow-raised"
              >
                {t.ch_none}
              </span>
            )}
          </div>
        )}

        {/* Le bouton : le disque du Copilot, pictogramme neutre — l'or reste à
            l'assistant, les deux ne se confondent pas. */}
        <button
          type="button"
          onClick={() => {
            setNouveau(false);
            toggleDock();
          }}
          aria-label={libelle}
          title={libelle}
          aria-expanded={dockOpen}
          className="group relative shrink-0 rounded-full"
        >
          <span className={`${FAB_DISC} group-hover:border-fg-3 ${dockOpen ? "text-fg" : "text-fg-2 group-hover:text-fg"}`}>
            <Icon path={dockOpen ? UI_ICONS.close : NAV_ICONS.comms} size={dockOpen ? 20 : 22} strokeWidth={dockOpen ? 2 : 1.8} />
            {/* Des messages non lus attendent une réponse : le seul compteur
                flottant qui porte une couleur d'alerte. */}
            {nonLus > 0 && !dockOpen && (
              <span className={`${FAB_BADGE} bg-danger-600 text-white`}>{nonLus > 99 ? "99+" : nonLus}</span>
            )}
          </span>
          {/* Bulle d'aide au-dessus du bouton (pas à côté : le Copilot y est). */}
          <span className={FAB_TIP}>{t.ch_title}</span>
        </button>
      </div>

      {rendues.map((w, i) => {
        const ch = canal(w.id);
        return ch ? (
          <ChatWindow
            key={w.id}
            channel={ch}
            leaving={w.leaving}
            offset={decalage(i)}
            bottom={bas}
            mobile={mobile}
          />
        ) : null;
      })}

      {nouveau && (
        <NewChatPopover
          offset={mobile ? marge : decalage(fenetres.length)}
          bottom={bas}
          mobile={mobile}
          limit={limite}
          onClose={() => setNouveau(false)}
        />
      )}
    </div>
  );
}
