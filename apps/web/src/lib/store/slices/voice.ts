// ============================================================================
// lib/store/slices/voice.ts — salles vocales (ADR 0029)
//
// Tranche du magasin Zustand. Le serveur tient qui est dans quelle salle ; la
// tranche en garde la dernière liste (lecture `/comms/voice`, puis événements
// `voice` du flux temps réel). La liaison de l'onglet (micro, connexions)
// vit à part, dans `lib/voice-call.ts` : rien de cela n'entre dans l'état.
// ============================================================================

import type { StateCreator } from "zustand";
import type { ArgosState } from "@/lib/store";
import { api } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { roomsFromBoard, withRoom, type VoiceParticipant, type VoiceRooms } from "@/lib/voice";
import { voiceCall } from "@/lib/voice-call";

export interface VoiceSlice {
  /** Les participants de chaque salle vocale (les salles vides n'ont pas d'entrée). */
  voiceRooms: VoiceRooms;
  /** Où en est la lecture des salles. */
  voiceStatus: "idle" | "loading" | "ready" | "denied" | "error";
  /** Participants au plus par salle, selon la station. */
  voiceMaxPerRoom: number;
  /** Relit les salles — sans requête tant que les droits sont inconnus, ni pour un rôle sans centre de communication. */
  loadVoice: () => Promise<void>;
  /** La liste d'une salle a changé (événement `voice`). */
  applyVoiceRoom: (channelId: string, participants: VoiceParticipant[]) => void;
  /** Entrer dans une salle : micro, serveur, liaisons. Rend `true` si l'on y est. */
  joinVoiceRoom: (channelId: string) => Promise<boolean>;
  /** Sortir de la salle où l'on est. */
  leaveVoiceRoom: () => Promise<void>;
}

export const createVoiceSlice: StateCreator<ArgosState, [], [], VoiceSlice> = (set, get) => ({
  voiceRooms: {},
  voiceStatus: "idle",
  voiceMaxPerRoom: 8,
  loadVoice: async () => {
    const permissions = get().permissions;
    if (permissions === null) return;
    if (!mayRead(permissions, "comms:view")) {
      set({ voiceRooms: {}, voiceStatus: "denied" });
      return;
    }
    if (get().voiceStatus === "idle") set({ voiceStatus: "loading" });
    try {
      const res = await api.getVoiceBoard();
      if (res.data) {
        const rooms = roomsFromBoard(res.data);
        set({ voiceRooms: rooms, voiceStatus: "ready", voiceMaxPerRoom: res.data.maxPerRoom });
        voiceCall.resync(rooms);
      } else if (res.response.status === 403) set({ voiceRooms: {}, voiceStatus: "denied" });
      else set((s) => ({ voiceStatus: s.voiceStatus === "ready" ? "ready" : "error" }));
    } catch {
      set((s) => ({ voiceStatus: s.voiceStatus === "ready" ? "ready" : "error" }));
    }
  },
  applyVoiceRoom: (channelId, participants) => {
    set((s) => ({ voiceRooms: withRoom(s.voiceRooms, channelId, participants) }));
    voiceCall.onRoom(channelId, participants);
  },
  joinVoiceRoom: async (channelId) => {
    const joined = await voiceCall.join(channelId);
    if (!joined) return false;
    set((s) => ({ voiceRooms: withRoom(s.voiceRooms, channelId, joined.participants), voiceMaxPerRoom: joined.maxPerRoom }));
    return true;
  },
  leaveVoiceRoom: async () => {
    const { channelId, me } = voiceCall.getSnapshot();
    await voiceCall.leave();
    // La liste revient par le flux ; d'ici là, on se retire soi-même de l'écran.
    if (channelId && me) {
      set((s) => ({
        voiceRooms: withRoom(
          s.voiceRooms,
          channelId,
          (s.voiceRooms[channelId] ?? []).filter((p) => !(p.matricule === me.matricule && p.session === me.session)),
        ),
      }));
    }
  },
});
