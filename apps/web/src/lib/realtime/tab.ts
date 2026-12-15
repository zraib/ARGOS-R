import { newSession } from "@/lib/voice";

// ============================================================================
// IRIS — identifiant de l'onglet
//
// Tiré au sort au premier usage, gardé jusqu'à la fermeture de la page. Le
// flux temps réel le donne au serveur, et l'entrée dans une salle vocale le
// rappelle : la place tient tant que CET onglet garde sa liaison. Un onglet
// fermé ou planté ne laisse ainsi pas de participant fantôme, même quand le
// même compte reste ouvert dans un autre onglet.
// ============================================================================

let tab: string | null = null;

export function tabId(): string {
  tab ??= newSession();
  return tab;
}
