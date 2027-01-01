// ============================================================================
// IRIS — Copilot · Intentions géographiques : zones touchées, concentrations.
//
// Première couche du Copilot, tenue par le serveur depuis l'ADR 0030 (elle
// tournait dans le navigateur). Entrée publique : `index.ts`.
// ============================================================================

import { norm, sevRank } from "../labels";
import { filterActiveIncidents } from "../sources";
import { toAiRow } from "../rows";
import type { AiAnswer, AiContext, AiCrossBlock } from "../types";
import { outlookLine, regionOf } from "./outlook";

// --- GÉOGRAPHIQUE (nouveaux §6.22) ------------------------------------------

export function buildZones(ctx: AiContext, rows?: AiContext["incidents"]): NonNullable<AiCrossBlock["zones"]> {
  const src = rows ?? ctx.incidents;
  const map = new Map<string, { nom: string; ids: string[]; worst: number; ll?: [number, number] }>();
  for (const i of src) {
    const key = norm(i.region ?? "Inconnue") || "inconnue";
    const ex = map.get(key);
    const label = (i.region && i.region !== "-" && i.region !== "—") ? i.region : "Zone non renseignée";
    const wr = sevRank[i.sev ?? "medium"] ?? 0;
    const coords = i.ll;
    if (!ex) map.set(key, { nom: label, ids: [i.id], worst: wr, ll: coords });
    else {
      ex.ids.push(i.id); if (wr > ex.worst) ex.worst = wr;
      if (!ex.ll && coords) ex.ll = coords;
    }
  }
  return [...map.values()]
    .sort((a, b) => b.ids.length - a.ids.length || b.worst - a.worst)
    .map((z) => ({
      nom: z.nom, count: z.ids.length,
      severity: z.worst >= 3 ? "critique" : z.worst === 2 ? "élevé" : z.worst === 1 ? "moyen" : "faible",
      ll: z.ll, ids: z.ids,
    }));
}

/** Zones les plus touchées (par nombre + pire gravité). */
export function touchedZones(_q: string, ctx: AiContext): AiAnswer {
  const zones = buildZones(ctx, filterActiveIncidents(ctx.incidents));
  const top = zones.slice(0, 5);
  const zone = top[0];
  const text =
    `🗺️ **Zones les plus touchées actuellement** (${zones.length} zones documentées) :\n` +
    (top.length ? top.map((z, i) =>
      `  ${i + 1}. **${z.nom}** — ${z.count} incident(s) · gravité max **${z.severity}**`
    ).join("\n") : "Aucune zone documentée.");
  return {
    intent: "touched_zones",
    layer1: `agrégation géographique · ${zones.length} zones · top ${top.length}`,
    text,
    cross: {
      zones: top,
      mapFocus: zone?.ll ? { ll: zone.ll, zoom: zone.count >= 5 ? 10 : 9, label: zone.nom } : undefined,
    },
    suggestions: [
      { label: "Zone la plus exposée", query: "Quelle zone présente le plus grand niveau de risque ?", priority: "primary" as const },
      { label: "Concentration critiques", query: "Où se concentrent les incidents critiques ?" },
    ],
  };
}

/** Concentration d'incidents critiques/graves. */
export function criticalConcentration(_q: string, ctx: AiContext): AiAnswer {
  const crits = filterActiveIncidents(ctx.incidents).filter((i) => (sevRank[i.sev ?? "medium"] ?? 0) >= 2);
  const zones = buildZones(ctx, crits).slice(0, 5);
  const top = zones[0];
  const text =
    `🎯 **Concentration des incidents critiques** (Élevé + Critique) :\n` +
    `• Nombre total incidents graves : **${crits.length}**\n` +
    (zones.length
      ? zones.map((z, idx) => `  ${idx + 1}. **${z.nom}** — ${z.count} incident(s) grave(s) · niveau max **${z.severity}**`).join("\n")
      : "Aucun incident grave documenté.") +
    (top ? `\n• Point chaud principal : **${top.nom}** — concentre ${top.count}/${crits.length || 1} soit ${Math.round(100 * top.count / Math.max(1, crits.length))}% des incidents graves.` : "");
  return {
    intent: "critical_concentration",
    layer1: `concentration géographique incidents graves · ${crits.length} cas · ${zones.length} foyers`,
    text,
    incidents: crits.map(toAiRow),
    cross: {
      zones,
      mapFocus: top?.ll ? { ll: top.ll, zoom: top.count >= 5 ? 10 : 9, label: top.nom } : undefined,
    },
    suggestions: [
      { label: "Intervention prioritaire", query: "Quels incidents nécessitent une intervention prioritaire ?", priority: "primary" as const },
      { label: "Zone la plus exposée", query: "Quelle zone présente le plus grand niveau de risque ?" },
    ],
  };
}

/**
 * La zone la plus exposée : celle qui a le plus d'incidents critiques en cours,
 * puis le plus d'incidents. Aucune note : les deux nombres sont donnés, avec ce
 * que la vigilance y annonce.
 */
export function riskiestZone(_q: string, ctx: AiContext): AiAnswer {
  const active = filterActiveIncidents(ctx.incidents);
  const critical = (ids: string[]) => active.filter((i) => ids.includes(i.id) && i.sev === "high").length;
  const ranked = buildZones(ctx, active)
    .map((zone) => ({ zone, critical: critical(zone.ids) }))
    .sort((a, b) => b.critical - a.critical || b.zone.count - a.zone.count);
  const top = ranked[0];
  const region = top ? regionOf(top.zone.ll, ctx) : null;
  const ahead = region ? outlookLine(ctx, region) : outlookLine(ctx);
  const lines = top
    ? [
        "⚠️ **Zone la plus exposée actuellement** :",
        `• **${top.zone.nom}** : ${top.zone.count} incident(s) en cours, dont ${top.critical} critique(s).`,
        ahead ? `• ${ahead}.` : null,
        ranked.length > 1 ? `Ensuite : ${ranked.slice(1, 4).map((r) => `${r.zone.nom} (${r.zone.count}, dont ${r.critical} critique(s))`).join(", ")}.` : null,
      ]
    : ["Aucun incident en cours : aucune zone n'est exposée à ce titre.", ahead ? `• ${ahead}.` : null];
  return {
    intent: "riskiest_zone",
    layer1: top ? `zone la plus exposée : ${top.zone.nom} · ${top.critical} critique(s) sur ${top.zone.count}` : "zone la plus exposée : aucun incident en cours",
    text: lines.filter((l): l is string => l !== null).join("\n"),
    incidents: top ? active.filter((i) => top.zone.ids.includes(i.id)).map(toAiRow).slice(0, 5) : undefined,
    cross: {
      zones: ranked.slice(0, 5).map((r) => r.zone),
      mapFocus: top?.zone.ll ? { ll: top.zone.ll, zoom: 10, label: top.zone.nom } : undefined,
    },
    suggestions: [
      { label: "Ce qui s'annonce", query: "Ce qui s'annonce sur sept jours", priority: "primary" as const },
      { label: "Zones les plus touchées", query: "Zones les plus touchées ?" },
      { label: "Intervention prioritaire", query: "Quels incidents nécessitent une intervention prioritaire ?", priority: "primary" as const },
    ],
  };
}
