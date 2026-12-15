"use client";

// La liaison vocale de l'onglet, lue par les écrans (ADR 0029).

import { useSyncExternalStore } from "react";
import { voiceCall, type CallSnapshot } from "@/lib/voice-call";

/** L'état de la liaison vocale de cet onglet ; l'écran se redessine quand il change. */
export function useVoiceCall(): CallSnapshot {
  return useSyncExternalStore(voiceCall.subscribe, voiceCall.getSnapshot, voiceCall.getSnapshot);
}
