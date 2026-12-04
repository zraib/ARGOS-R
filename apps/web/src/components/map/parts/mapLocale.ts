// MapLibre nomme en anglais son canevas, ses repères et ses commandes : on lui
// donne ces noms dans la langue de l'écran dès la création de la carte. Un
// seul endroit, pour la carte opérationnelle comme pour le globe d'accueil.

import type { CarteDict } from "@/lib/i18n/areas/carte.fr";

export function mapLocale(noms: CarteDict): Record<string, string> {
  return {
    "Map.Title": noms.map_canvas,
    "Marker.Title": noms.map_marker,
    "AttributionControl.ToggleAttribution": noms.map_attribution,
    "AttributionControl.MapFeedback": noms.map_feedback,
    "NavigationControl.ResetBearing": noms.compass,
    "NavigationControl.ZoomIn": noms.zoom_in,
    "NavigationControl.ZoomOut": noms.zoom_out,
    "Popup.Close": noms.popup_close,
  };
}
