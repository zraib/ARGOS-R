// ============================================================================
// lib/store/slices/chat.ts — conversations flottantes (têtes et fenêtres)
//
// Tranche du magasin Zustand. `set`/`get` portent sur l'état COMPLET
// (ArgosState) : une tranche peut lire les autres, jamais les importer.
//
// Ce qui vit ici est l'état d'AFFICHAGE des conversations « à chaud » : le dock
// est-il déroulé, quelles fenêtres sont ouvertes. Les conversations elles-mêmes
// (directes et privées, messages, non-lus) sont dans la tranche `comms` : une
// fenêtre n'est qu'une autre vue d'un canal.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { maxOpenWindows, withOpened } from "@/lib/chat";

export interface ChatSlice {
  /** Le dock est déroulé : les têtes des conversations directes sont visibles. */
  chatDockOpen: boolean;
  /** Fenêtres ouvertes (identifiants de conversations directes ou privées), la plus récente en tête. */
  chatOpen: string[];
  toggleChatDock: () => void;
  /**
   * Ouvre la fenêtre d'une conversation, en tête, et ne garde que `limit`
   * fenêtres : ce que la largeur de l'écran permet sans rien recouvrir. Ses
   * non-lus sont soldés — on l'a sous les yeux.
   */
  openChat: (id: string, limit?: number) => void;
  closeChat: (id: string) => void;
  /** Clic à l'extérieur, Échap : tout se replie, têtes et fenêtres. */
  closeAllChats: () => void;
  /** Ouvre (ou retrouve) la conversation directe avec un compte, puis sa fenêtre. */
  startChatWith: (matricule: string, limit?: number) => Promise<void>;
}

export const createChatSlice: StateCreator<ArgosState, [], [], ChatSlice> = (set, get) => ({
  chatDockOpen: false,
  chatOpen: [],
  toggleChatDock: () => set((s) => (s.chatDockOpen ? { chatDockOpen: false, chatOpen: [] } : { chatDockOpen: true })),
  openChat: (id, limit) => {
    // Sans limite fournie (fiche d'unité, panneau de la carte), elle se lit
    // sur la largeur du moment, comme le dock le fait pour lui-même.
    const largeur = typeof window === "undefined" ? 1280 : window.innerWidth;
    const bornee = limit ?? maxOpenWindows(largeur, get().flags["assistant"] !== false);
    set((s) => ({ chatDockOpen: true, chatOpen: withOpened(s.chatOpen, id, bornee) }));
    // Ouverte, la conversation est sous les yeux : le correspondant voit « lu ».
    get().markRead(id);
    if (!get().comThreads[id]) void get().openThread(id);
  },
  closeChat: (id) => set((s) => ({ chatOpen: s.chatOpen.filter((x) => x !== id) })),
  closeAllChats: () => set({ chatDockOpen: false, chatOpen: [] }),
  startChatWith: async (matricule, limit) => {
    const opened = await get().openDirect(matricule);
    if (!opened.ok) throw new Error(opened.message);
    get().openChat(opened.data, limit);
  },
});
