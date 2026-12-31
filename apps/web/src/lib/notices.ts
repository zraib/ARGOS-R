// ============================================================================
// ARGOS — alertes adressées : ce qui reste à voir, et l'heure à afficher
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import type { MoyensDict } from "@/lib/i18n/areas/moyens.fr";
import { tpl } from "@/lib/i18n/format";
import type { Notice } from "@/lib/types";

/** Les alertes que l'opérateur n'a pas encore ouvertes. */
export function unseenNotices(notices: readonly Notice[], seen: readonly string[]): Notice[] {
  const vu = new Set(seen);
  return notices.filter((n) => !vu.has(n.id));
}

/** Fusionne une alerte reçue : en tête, sans doublon d'identifiant. */
export function mergeNotice(notices: readonly Notice[], incoming: Notice): Notice[] {
  return notices.some((n) => n.id === incoming.id) ? [...notices] : [incoming, ...notices];
}

/** « HH:MM » local d'une alerte ; l'horodatage illisible rend « — ». */
export function noticeTime(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Ce qu'une alerte dit : de quoi elle parle, ce qui s'est passé, et la précision qui l'accompagne. */
export interface NoticeText {
  title: string;
  what: string;
  detail?: string;
}

export function noticeText(n: Notice, t: Dict, m: MoyensDict["notice"]): NoticeText {
  switch (n.kind) {
    case "incident_declared":
      return { title: n.titre, what: t.notif_incident_declared, detail: n.region };
    case "password_reset_requested":
      return { title: n.nom, what: t.notif_reset_requested, detail: n.matricule };
    case "means_requested":
      return { title: n.label, what: n.from === "civil" ? m.requested_civil : m.requested_military, detail: n.byName };
    case "means_answered":
      return { title: n.label, what: tpl(n.outcome === "served" ? m.served : m.refused, { detail: n.detail }) };
  }
}
