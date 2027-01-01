// ============================================================================
// ARGOS — alertes adressées : ce qui reste à voir, et l'heure à afficher
// ============================================================================

import type { Dict } from "@/lib/i18n/translations";
import type { ModulesDict } from "@/lib/i18n/modules";
import { formatWeekday, localeOf, tpl } from "@/lib/i18n/format";
import { nrbcFamilyLabel } from "@/lib/helpers";
import { dayDate, type HazardKind, type Level } from "@/lib/anticipation/vigilance";
import type { NeedLevel } from "@/lib/data/dispatch";
import type { Role } from "@/lib/roles";
import type { Lang, MyEntity, Notice } from "@/lib/types";

/** Les alertes que l'opérateur n'a pas encore ouvertes. */
export function unseenNotices(notices: readonly Notice[], seen: readonly string[]): Notice[] {
  const vu = new Set(seen);
  return notices.filter((n) => !vu.has(n.id));
}

/**
 * L'entité à ouvrir pour lire une alerte, quand ce n'est pas celle que le
 * compte tient en ce moment (ADR 0058) ; `null` quand il est déjà au bon
 * endroit, ou que l'alerte ne regarde aucune de ses entités.
 */
export function noticeEntity(n: Notice, held: readonly MyEntity[], active: MyEntity | null): MyEntity | null {
  if (!active || !n.about) return null;
  // Un parc d'équipement porte l'identifiant de son unité : un ordre va à l'unité.
  const mine = held.filter((h) => n.about!.includes(h.id) && (n.kind !== "order" || h.kind === "unit") && (n.kind !== "sitrep_due" || h.kind !== "equipment"));
  if (mine.includes(active)) return null;
  return mine.sort((a, b) => n.about!.indexOf(a.id) - n.about!.indexOf(b.id))[0] ?? null;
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

export function noticeText(n: Notice, t: Dict, lang: Lang, m: Pick<ModulesDict, "moyens" | "operations" | "dispositif" | "demandes" | "ordres" | "points" | "communiques" | "evacuation" | "conduite" | "familles" | "comms" | "traces" | "veille" | "anticipation" | "bons" | "exercice" | "deces" | "roles" | "briefing" | "fiches" | "ics">): NoticeText {
  switch (n.kind) {
    case "incident_declared":
      return { title: n.titre, what: t.notif_incident_declared, detail: n.region };
    case "password_reset_requested":
      return { title: n.nom, what: t.notif_reset_requested, detail: n.matricule };
    case "means_requested":
      return { title: n.label, what: n.from === "civil" ? m.moyens.notice.requested_civil : m.moyens.notice.requested_military, detail: n.byName };
    case "order": {
      const o = m.ordres.notice;
      const said = n.step === "taken" ? [tpl(o.taken_by, { name: n.byName, incident: n.note ?? "" })] : [n.byName, n.note];
      return { title: n.unit, what: [o[n.step], ...said].filter(Boolean).join(" · "), detail: n.incidentId };
    }
    case "work_order":
      return { title: n.subject, what: [m.bons.notice[n.step], n.unit, n.byName, n.note].filter(Boolean).join(" · "), detail: n.orderId };
    case "means_answered": {
      const { served, refused } = m.moyens.notice;
      const { settled, forwarded, convoy, arrived, reopened } = m.demandes.notice;
      if (n.outcome === "forwarded") return { title: n.label, what: tpl(forwarded, { at: m.demandes.at[n.detail as NeedLevel] ?? "" }) };
      return { title: n.label, what: tpl({ served, refused, settled, convoy, arrived, reopened }[n.outcome], { detail: n.detail }) };
    }
    case "means_overdue":
      return { title: n.label, what: tpl(m.demandes.notice.overdue, { at: m.demandes.at[n.level as NeedLevel] ?? "", min: n.minutes }) };
    case "command":
      if (n.step === "designated" && !n.seat) return { title: n.titre, what: tpl(m.dispositif.notice.engaged, { name: n.byName }) };
      return {
        title: n.titre,
        what: tpl(m.dispositif.notice.command[n.step], { name: n.byName, who: n.seat?.name ?? "", role: n.seat ? (m.roles[n.seat.role as Role] ?? "") : "" }),
        detail: n.note,
      };
    case "signal":
      return { title: n.titre, what: tpl(m.dispositif.notice.signal[n.step], { name: n.byName }), detail: n.step === "received" ? n.region : n.note };
    case "bed": {
      const b = m.evacuation.notice;
      const said = tpl(b[n.step], { site: n.site, name: n.byName, reason: n.note ?? "" });
      return { title: `${n.tag} · ${m.conduite.triage.names[n.color]}`, what: n.next ? `${said} · ${tpl(b.next, { site: n.next })}` : said };
    }
    case "body":
      return { title: n.reference, what: tpl(m.deces.notice[n.step], { morgue: n.morgue, from: n.from, name: n.byName }), detail: n.incidentId };
    case "sitrep":
      return { title: n.nom, what: [m.points.notice.sitrep[n.state], n.byName, n.note].filter(Boolean).join(" · "), detail: n.incidentId };
    case "sitrep_due":
      return { title: n.nom, what: tpl(m.points.notice.due, { name: n.byName }) };
    case "point":
      return { title: n.titre, what: [(n.desk === "pco" ? m.points.notice.point_pco : m.points.notice.point)[n.audience], m.points.state[n.state], n.byName].join(" · "), detail: n.incidentId };
    case "briefing": {
      const b = m.briefing.notice;
      return { title: n.titre, what: tpl(b.by, { title: n.given ? b.given : tpl(b.fixed, { n: n.n }), name: n.byName }), detail: n.incidentId };
    }
    case "ics":
      return { title: n.titre, what: [tpl(m.fiches.notice[n.step], { form: `ICS ${n.form} ${m.ics[`f${n.form}` as "f201"]}`, name: n.byName }), n.note].filter(Boolean).join(" · "), detail: n.incidentId };
    case "arrival":
      return { title: n.shelter, what: tpl(m.familles.notice.arrival, { n: n.people, from: n.from, name: n.byName }), detail: n.incidentId };
    case "relative":
      return { title: n.sought, what: tpl(m.familles.notice[n.step], { state: m.familles.trace.state[n.state], place: n.place }), detail: n.incidentId };
    case "release":
      return { title: n.titre, what: [tpl(m.communiques.notice[n.step], { name: n.byName }), n.note].filter(Boolean).join(" · "), detail: n.incidentId };
    case "tracing": {
      const c = m.traces;
      const rule = (c.rules[n.shape] as Record<string, string>)[n.rule];
      return { title: n.name, what: [tpl(c.notice[n.step], { kind: c.kinds[n.shape], name: n.byName }), rule, n.note].filter(Boolean).join(" · "), detail: n.incidentId };
    }
    case "convoy": {
      const c = m.conduite.transport.notice;
      const cut = n.step === "barred" ? tpl(c.barred, { bar: n.bar ?? "" }) : c.road_closed;
      return { title: n.label, what: [cut, tpl(c.on, { road: n.road }), n.byName].join(" · "), detail: n.incidentId };
    }
    case "hazard": {
      const h = m.operations.hazard.notice;
      const what = tpl(h.what, { name: n.substance?.[lang] ?? nrbcFamilyLabel(n.family, t) });
      return { title: n.titre, what: [what, n.isolationM ? tpl(h.isolation, { n: n.isolationM }) : "", n.byName].filter(Boolean).join(" · "), detail: n.incidentId };
    }
    case "watch": {
      const v = m.veille;
      const said = (h: (typeof n.hazards)[number]) => tpl(v.notice.hazard, { hazard: v.hazard[h.hazard as HazardKind], day: formatWeekday(dayDate(h.date), lang), province: h.province });
      return { title: n.region, what: [tpl(v.notice.what, { level: v.level[n.level as Level].toLocaleLowerCase(localeOf(lang)) }), ...n.hazards.map(said)].join(" · ") };
    }
    case "plan":
      return { title: n.name, what: tpl(m.anticipation.plans.notice[n.step], { name: n.byName, n: n.tasks }), detail: n.incidentId };
    case "means":
      return { title: n.name, what: [m.moyens.notice.kinds[n.means], tpl(m.moyens.notice[n.step], { name: n.byName })].join(" · "), detail: n.incidentId };
    case "exercise":
      return { title: n.name, what: tpl(m.exercice.notice[n.step], { name: n.byName }), detail: n.note };
    case "channel_invite":
      return { title: n.name, what: tpl(m.comms.invitation.notice, { name: n.byName }) };
    case "alert_level":
      return { title: tpl(m.dispositif.notice.alert_level, { level: m.dispositif.alert.levels[n.level as 1 | 2 | 3 | 4], name: n.byName }), what: n.note ?? "" };
  }
}
