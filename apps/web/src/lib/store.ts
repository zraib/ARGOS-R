"use client";

import { create } from "zustand";
import { createSessionSlice, type SessionSlice } from "@/lib/store/slices/session";
import { createUiSlice, type UiSlice } from "@/lib/store/slices/ui";
import { createDomainSlice, type DomainSlice } from "@/lib/store/slices/domain";
import { createSeismicSlice, type SeismicSlice } from "@/lib/store/slices/seismic";
import { createMapSlice, type MapSlice } from "@/lib/store/slices/map";
import { createMissionsSlice, type MissionsSlice } from "@/lib/store/slices/missions";
import { createNrbcSlice, type NrbcSlice } from "@/lib/store/slices/nrbc";
import { createRealtimeSlice, type RealtimeSlice } from "@/lib/store/slices/realtime";
import { createAiSlice, type AiSlice } from "@/lib/store/slices/ai";
import { createAviationSlice, type AviationSlice } from "@/lib/store/slices/aviation";
import { createChatSlice, type ChatSlice } from "@/lib/store/slices/chat";
import { createCommsSlice, type CommsSlice } from "@/lib/store/slices/comms";
import { createAnticipationSlice, type AnticipationSlice } from "@/lib/store/slices/anticipation";
import { createFloodSlice, type FloodSlice } from "@/lib/store/slices/flood";
import { createFireSlice, type FireSlice } from "@/lib/store/slices/fire";
import { createWardsSlice, type WardsSlice } from "@/lib/store/slices/wards";
import { createOrsecSlice, type OrsecSlice } from "@/lib/store/slices/orsec";
import { createPointsSlice, type PointsSlice } from "@/lib/store/slices/points";
import { createReleasesSlice, type ReleasesSlice } from "@/lib/store/slices/releases";
import { createOperationsSlice, type OperationsSlice } from "@/lib/store/slices/operations";
import { createBriefingSlice, type BriefingSlice } from "@/lib/store/slices/briefing";
import { createLogbookSlice, type LogbookSlice } from "@/lib/store/slices/logbook";
import { createSketchesSlice, type SketchesSlice } from "@/lib/store/slices/sketches";
import { createTracingsSlice, type TracingsSlice } from "@/lib/store/slices/tracings";
import { createTrackingSlice, type TrackingSlice } from "@/lib/store/slices/tracking";
import { createExercisesSlice, type ExercisesSlice } from "@/lib/store/slices/exercises";
import { createCommandSlice, type CommandSlice } from "@/lib/store/slices/command";
import { createDamageSlice, type DamageSlice } from "@/lib/store/slices/damage";
import { createPlansSlice, type PlansSlice } from "@/lib/store/slices/plans";
import { createScenariosSlice, type ScenariosSlice } from "@/lib/store/slices/scenarios";
import { createTsunamiSlice, type TsunamiSlice } from "@/lib/store/slices/tsunami";
import { createShakeSlice, type ShakeSlice } from "@/lib/store/slices/shake";
import { createLeakSlice, type LeakSlice } from "@/lib/store/slices/leak";
import { createTriageSlice, type TriageSlice } from "@/lib/store/slices/triage";
import { createIcsSlice, type IcsSlice } from "@/lib/store/slices/ics";
import { createDispatchSlice, type DispatchSlice } from "@/lib/store/slices/dispatch";
import { createInventorySlice, type InventorySlice } from "@/lib/store/slices/inventory";
import { createRosterSlice, type RosterSlice } from "@/lib/store/slices/roster";
import { createRegistresSlice, type RegistresSlice } from "@/lib/store/slices/registres";
import { createFieldHospitalsSlice, type FieldHospitalsSlice } from "@/lib/store/slices/field-hospitals";
import { createTransportSlice, type TransportSlice } from "@/lib/store/slices/transport";
import { createVoiceSlice, type VoiceSlice } from "@/lib/store/slices/voice";
import type { Dict } from "@/lib/i18n/translations";
import type { ModulesDict } from "@/lib/i18n/modules";
import { setFormatLang } from "@/lib/i18n/format";

// Les types publics du magasin vivent dans lib/store/shared.ts ; ré-exportés ici
// pour les importateurs existants.
export type { SessionUser, SessionInit, LayerState, Engagement, AiMessage } from "@/lib/store/shared";
export type { Role } from "@/lib/store/shared";

/**
 * L'état complet : la réunion des tranches. Chaque tranche est un fichier de
 * lib/store/slices/ ; aucune n'importe une autre — elles ne partagent que ce
 * type et lib/store/shared.ts.
 */
export interface ArgosState extends SessionSlice, UiSlice, DomainSlice, SeismicSlice, MapSlice, MissionsSlice, NrbcSlice, RealtimeSlice, AiSlice, AviationSlice, ChatSlice, CommsSlice, AnticipationSlice, FloodSlice, FireSlice, TsunamiSlice, ShakeSlice, LeakSlice, WardsSlice, OrsecSlice, CommandSlice, PointsSlice, ReleasesSlice, TracingsSlice, SketchesSlice, LogbookSlice, BriefingSlice, OperationsSlice, TrackingSlice, ExercisesSlice, DamageSlice, PlansSlice, ScenariosSlice, TriageSlice, IcsSlice, DispatchSlice, InventorySlice, RosterSlice, RegistresSlice, FieldHospitalsSlice, TransportSlice, VoiceSlice {}

export const useArgos = create<ArgosState>()((...a) => ({
  ...createSessionSlice(...a),
  ...createUiSlice(...a),
  ...createDomainSlice(...a),
  ...createSeismicSlice(...a),
  ...createMapSlice(...a),
  ...createMissionsSlice(...a),
  ...createNrbcSlice(...a),
  ...createRealtimeSlice(...a),
  ...createAiSlice(...a),
  ...createAviationSlice(...a),
  ...createChatSlice(...a),
  ...createCommsSlice(...a),
  ...createAnticipationSlice(...a),
  ...createFloodSlice(...a),
  ...createFireSlice(...a),
  ...createTsunamiSlice(...a),
  ...createShakeSlice(...a),
  ...createLeakSlice(...a),
  ...createWardsSlice(...a),
  ...createOrsecSlice(...a),
  ...createCommandSlice(...a),
  ...createPointsSlice(...a),
  ...createReleasesSlice(...a),
  ...createTracingsSlice(...a),
  ...createSketchesSlice(...a),
  ...createLogbookSlice(...a),
  ...createBriefingSlice(...a),
  ...createOperationsSlice(...a),
  ...createTrackingSlice(...a),
  ...createExercisesSlice(...a),
  ...createDamageSlice(...a),
  ...createPlansSlice(...a),
  ...createScenariosSlice(...a),
  ...createTriageSlice(...a),
  ...createIcsSlice(...a),
  ...createDispatchSlice(...a),
  ...createInventorySlice(...a),
  ...createRosterSlice(...a),
  ...createRegistresSlice(...a),
  ...createFieldHospitalsSlice(...a),
  ...createTransportSlice(...a),
  ...createVoiceSlice(...a),
}));

// Les formateurs de nombres et de dates suivent la langue de l'interface, y
// compris dans le code hors React (lib/i18n/format.ts).
setFormatLang(useArgos.getState().lang);
useArgos.subscribe((s) => setFormatLang(s.lang));

/** Hook pratique : dictionnaire courant pour la langue active. */
export function useDict(): Dict {
  return useArgos((s) => s.dict);
}

/** Chaînes des modules pour la langue active (modules opérationnels). */
export function useModules(): ModulesDict {
  return useArgos((s) => s.modulesDict);
}

// Accès console en développement UNIQUEMENT (tests manuels : simuler une
// alerte sismique, inspecter l'état). Jamais exposé en production.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as unknown as { __argos?: typeof useArgos }).__argos = useArgos;
}
