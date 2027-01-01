// ============================================================================
// IRIS — Copilot · Intention « ce qui s'annonce » : la vigilance, région par
// région (ADR 0086).
//
// Le Copilot ne prédit rien lui-même. Il lit le tableau de vigilance que montre
// la section Anticipation : une mesure (pluie, débit, rafale…) comparée à des
// seuils publiés, avec son jour, son lieu et ses manques. Une source muette est
// dite, et « pas de donnée » n'est jamais rendu comme « rien à craindre ».
// ============================================================================

import { norm, platformCities } from "../labels";
import { haversineKm } from "../reco";
import { toAiRow } from "../rows";
import { filterActiveIncidents, type WatchView } from "../sources";
import type { AiAnswer, AiContext, AiCrossBlock, AiSuggestion } from "../types";

type Region = WatchView["regions"][number];
type Hazard = Region["hazards"][number];
type HazardName = Hazard["hazard"];
type Gap = WatchView["gaps"][number];
type Level = 1 | 2 | 3 | 4;

const HAZARD_LABEL: Record<HazardName, string> = {
  quake: "séisme", flood: "crue", rain: "pluie", wind: "vent", cold: "froid et neige", heat: "chaleur", fire: "feu de forêt",
};
const LEVEL_LABEL: Record<Level, string> = { 1: "vert", 2: "jaune", 3: "orange", 4: "rouge" };
const FEED_LABEL: Record<WatchView["feeds"][number]["source"], string> = { weather: "météo", rivers: "oueds", quakes: "séismes" };
const SEVERITY: Record<Level, NonNullable<AiCrossBlock["zones"]>[number]["severity"]> = { 1: "faible", 2: "moyen", 3: "élevé", 4: "critique" };

/** Les mots d'une question qui désignent un aléa. */
const HAZARD_CUE: [HazardName, RegExp][] = [
  ["flood", /\b(crues?|inondations?|oueds?|debits?|debordements?)\b/],
  ["rain", /\b(pluies?|averses?|orages?|precipitations?)\b/],
  ["wind", /\b(vents?|rafales?|tempetes?)\b/],
  ["cold", /\b(froid|neiges?|gel|verglas)\b/],
  ["heat", /\b(chaleurs?|canicules?)\b/],
  ["fire", /\b(feux?|incendies?)\b/],
  ["quake", /\b(seismes?|sismiques?|repliques?)\b/],
];
export const hazardIn = (q: string): HazardName | null => HAZARD_CUE.find(([, re]) => re.test(norm(q)))?.[0] ?? null;

const dayText = (day: string): string =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));

/** La mesure qui fait le niveau, dans son unité. */
function measureText(p: NonNullable<Hazard["peak"]>): string {
  if (p.value === null) return "niveau donné par la source, sans chiffre";
  const v = Number(p.value.toFixed(1)).toLocaleString("fr-FR");
  switch (p.measure) {
    case "rain": return `${v} mm de pluie en 24 heures`;
    case "gust": return `rafales de ${v} km/h`;
    case "tmax": return `maximum de ${v} °C`;
    case "tmin": return `minimum de ${v} °C`;
    case "snow": return `${v} cm de neige en 24 heures`;
    case "discharge": return p.unit === "m" ? `hauteur de ${v} m` : `débit de ${v} m³/s`;
    case "intensity": return `intensité estimée ${v}`;
    case "fire": return `${v} condition(s) de feu réunie(s)`;
  }
}

function gapText(g: Gap): string {
  switch (g.kind) {
    case "no_plan": return "aucun plan en vigueur";
    case "plan_ready": return `plan « ${g.plan?.name ?? "—"} » en vigueur, pas encore déclenché`;
    case "no_ready_unit": return `aucune unité prête sur ${g.total ?? 0}`;
    case "beds_tight": return `${g.free ?? 0} lits libres sur ${g.total ?? 0}`;
    case "no_shelter": return "aucune place d'abri libre";
  }
}

/** Les aléas d'une région au-dessus du vert, du plus grave au moins grave. */
const raised = (r: Region): (Hazard & { level: Level; peak: NonNullable<Hazard["peak"]> })[] =>
  r.hazards
    .filter((h): h is Hazard & { level: Level; peak: NonNullable<Hazard["peak"]> } => h.level !== null && h.level >= 2 && h.peak !== null)
    .sort((a, b) => b.level - a.level || a.peak.from.localeCompare(b.peak.from));

const hazardLine = (h: ReturnType<typeof raised>[number]): string =>
  `${HAZARD_LABEL[h.hazard]} en **${LEVEL_LABEL[h.level]}** dès le ${dayText(h.peak.from)} : ${measureText(h.peak)}, ${h.peak.site ? `${h.peak.site} (${h.peak.province})` : h.peak.province}`;

const nearest = (w: WatchView, ll: [number, number]) =>
  w.provinces.reduce<WatchView["provinces"][number] | null>((best, p) => (!best || haversineKm(ll, p.ll) < haversineKm(ll, best.ll) ? p : best), null);

/** Le lieu dont parle la question : une région, et la province quand elle est nommée. */
export function placeIn(q: string, ctx: AiContext): { region: string; province?: string } | null {
  const w = ctx.watch;
  if (!w) return null;
  const plain = (s: string) => ` ${norm(s).replace(/[^a-z0-9]+/g, " ").trim()} `;
  const text = plain(q);
  const has = (name: string) => text.includes(plain(name));
  const region = w.regions.find((r) => has(r.region));
  if (region) return { region: region.region };
  const province = [...w.provinces].sort((a, b) => b.province.length - a.province.length).find((p) => has(p.province));
  if (province) return { region: province.region, province: province.province };
  // « dans le Souss », « à Casa » : un morceau du nom, puis une ville connue.
  const part = w.regions.find((r) => plain(r.region).trim().split(" ").some((word) => word.length >= 5 && has(word)));
  if (part) return { region: part.region };
  const city = platformCities(ctx, 400)
    .filter((c) => c.ll && c.villeNorm.length >= 4 && has(c.ville))
    .sort((a, b) => b.ville.length - a.ville.length)[0];
  const near = city?.ll && nearest(w, city.ll);
  return near ? { region: near.region, province: near.province } : null;
}

/** Les opérations en cours d'une région, d'après leur position. */
function operationsIn(region: string, ctx: AiContext): AiContext["incidents"] {
  const w = ctx.watch;
  if (!w) return [];
  return filterActiveIncidents(ctx.incidents).filter((i) => i.ll && nearest(w, i.ll)?.region === region);
}

function zoneOf(r: Region, ctx: AiContext, level: Level, province?: string): NonNullable<AiCrossBlock["zones"]>[number] {
  const ops = operationsIn(r.region, ctx);
  const at = province ?? raised(r)[0]?.peak.province;
  return { nom: r.region, count: ops.length, severity: SEVERITY[level], ids: ops.map((i) => i.id), ll: ctx.watch?.provinces.find((p) => p.province === at)?.ll };
}

/** Les sources qui ne répondent plus : ce qui en dépend n'est pas « vert ». */
function feedNote(w: WatchView): string | null {
  const down = w.feeds.filter((f) => !f.ok).map((f) => FEED_LABEL[f.source]);
  return down.length ? `⚠️ Source(s) sans réponse : ${down.join(", ")}. Ce qui en dépend date de la dernière lecture, ou reste inconnu.` : null;
}

const NEXT: AiSuggestion[] = [
  { label: "Zone la plus exposée", query: "Quelle zone présente le plus grand niveau de risque ?", priority: "primary" },
  { label: "Posture des unités", query: "Posture des unités" },
  { label: "Lits disponibles", query: "Lits disponibles" },
];

const closed = (intent: "outlook" | "outlook_region"): AiAnswer => ({
  intent,
  layer1: "vigilance : non lue",
  text: "La vigilance n'est pas lisible ici : ce compte n'y a pas accès, ou ses sources n'ont pas encore répondu. Je n'ai donc aucune prévision à rapporter.",
  suggestions: NEXT,
});

/** Ce qui s'annonce dans tout le pays, sur sept jours. */
export function outlook(q: string, ctx: AiContext): AiAnswer {
  const w = ctx.watch;
  if (!w) return closed("outlook");
  const only = hazardIn(q);
  const rows = w.regions
    .map((r) => ({ r, hazards: raised(r).filter((h) => !only || h.hazard === only) }))
    .filter((x) => x.hazards.length > 0)
    .sort((a, b) => b.hazards[0].level - a.hazards[0].level || a.hazards[0].peak.from.localeCompare(b.hazards[0].peak.from));
  const count = (l: Level) => rows.filter((x) => x.hazards[0].level === l).length;
  const unknown = w.regions.filter((r) => r.level === null).length;
  const gaps = w.gaps.filter((g) => !only || g.hazard === only);
  const title = only ? `Vigilance **${HAZARD_LABEL[only]}**` : "Ce que la vigilance annonce";
  const lines = [
    `🔭 ${title}, du ${dayText(w.days[0])} au ${dayText(w.days[w.days.length - 1])} :`,
    rows.length
      ? `• Régions en rouge : **${count(4)}** · en orange : **${count(3)}** · en jaune : **${count(2)}**`
      : unknown < w.regions.length ? "• Aucune région au-dessus du vert." : "• Aucune donnée lue : je ne peux pas dire si le pays est calme.",
    ...rows.slice(0, 5).map((x) => `  • **${x.r.region}** : ${hazardLine(x.hazards[0])}`),
    rows.length > 5 ? `  … et ${rows.length - 5} autre(s) région(s).` : null,
    gaps.length ? `À traiter (${gaps.length}) :` : null,
    ...gaps.slice(0, 4).map((g) => `  • **${g.region}**, ${HAZARD_LABEL[g.hazard]} en ${LEVEL_LABEL[g.level]} : ${gapText(g)}`),
    unknown > 0 && rows.length ? `Régions sans donnée : ${unknown}.` : null,
    feedNote(w),
  ].filter((l): l is string => l !== null);
  const zones = rows.slice(0, 5).map((x) => zoneOf(x.r, ctx, x.hazards[0].level, x.hazards[0].peak.province));
  const first = zones[0];
  return {
    intent: "outlook",
    layer1: `vigilance sur 7 jours · régions au-dessus du vert : ${rows.length} · manques : ${gaps.length}`,
    text: lines.join("\n"),
    cross: { zones, mapFocus: first?.ll ? { ll: first.ll, zoom: 8, label: first.nom } : undefined },
    suggestions: [
      ...rows.slice(0, 2).map((x): AiSuggestion => ({ label: `Vigilance ${x.r.region}`, query: `Vigilance ${x.r.region}`, priority: "primary" })),
      ...NEXT,
    ],
  };
}

/** Ce qui s'annonce dans une région, et ce qu'il y manque. */
export function outlookRegion(q: string, ctx: AiContext): AiAnswer {
  const w = ctx.watch;
  if (!w) return closed("outlook_region");
  const place = placeIn(q, ctx);
  const r = place && w.regions.find((x) => x.region === place.region);
  if (!place || !r) return outlook(q, ctx);
  const hazards = raised(r);
  const gaps = w.gaps.filter((g) => g.region === r.region);
  const ops = operationsIn(r.region, ctx);
  const province = place.province ? w.provinces.find((p) => p.province === place.province) : undefined;
  const alerts = (province?.alerts ?? []).map((a) => ({ ...a, level: Math.max(...a.days.map((d) => d ?? 1)) as Level })).sort((a, b) => b.level - a.level);
  const level = (r.level ?? 1) as Level;
  const lines = [
    r.level === null
      ? `🔭 **${r.region}** : aucune donnée lue, je ne peux pas dire si la région est calme.`
      : `🔭 **${r.region}** est en vigilance **${LEVEL_LABEL[level]}** sur sept jours.`,
    ...hazards.map((h) => `  • ${hazardLine(h)}`),
    province
      ? alerts.length
        ? `Province de **${province.province}** : ${alerts.map((a) => `${HAZARD_LABEL[a.hazard]} en ${LEVEL_LABEL[a.level]}`).join(", ")}.`
        : r.level !== null ? `Province de **${province.province}** : rien au-dessus du vert.` : null
      : null,
    gaps.length ? ["À traiter :", ...gaps.map((g) => `  • ${HAZARD_LABEL[g.hazard]} : ${gapText(g)}`)].join("\n") : hazards.some((h) => h.level >= 3) ? "Aucun manque relevé face à ces aléas." : null,
    `Opérations en cours dans la région : **${ops.length}**${ops.length ? ` (${ops.slice(0, 5).map((i) => i.id).join(", ")})` : ""}.`,
    feedNote(w),
  ].filter((l): l is string => l !== null);
  const zone = zoneOf(r, ctx, level, place.province);
  return {
    intent: "outlook_region",
    layer1: `vigilance ${r.region} · ${r.level === null ? "sans donnée" : LEVEL_LABEL[level]} · aléas : ${hazards.length}`,
    text: lines.join("\n"),
    incidents: ops.length ? ops.slice(0, 5).map(toAiRow) : undefined,
    cross: { zones: [zone], mapFocus: zone.ll ? { ll: zone.ll, zoom: 9, label: place.province ?? r.region } : undefined },
    suggestions: [{ label: "Tout le pays", query: "Ce qui s'annonce sur sept jours", priority: "primary" }, ...NEXT],
  };
}

/** Le résumé chiffré que le modèle reçoit avec chaque question ; `null` : rien à dire, et il doit le dire. */
export function outlookFacts(ctx: AiContext, detail: boolean): Record<string, unknown> | null {
  const w = ctx.watch;
  if (!w) return null;
  const at = (l: Level) => w.regions.filter((r) => r.level === l).map((r) => r.region);
  return {
    periode: `${w.days[0]} au ${w.days[w.days.length - 1]}`,
    regions_en_rouge: at(4),
    regions_en_orange: at(3),
    regions_en_jaune: at(2),
    regions_sans_donnee: w.regions.filter((r) => r.level === null).length,
    manques_a_traiter: w.gaps.length,
    sources_sans_reponse: w.feeds.filter((f) => !f.ok).map((f) => FEED_LABEL[f.source]),
    ...(detail
      ? {
          aleas: w.regions.flatMap((r) => raised(r).map((h) => ({ region: r.region, alea: HAZARD_LABEL[h.hazard], niveau: LEVEL_LABEL[h.level], des_le: dayText(h.peak.from), mesure: measureText(h.peak), lieu: h.peak.site ?? h.peak.province }))).slice(0, 10),
          manques: w.gaps.slice(0, 6).map((g) => ({ region: g.region, alea: HAZARD_LABEL[g.hazard], manque: gapText(g) })),
        }
      : {}),
  };
}

/** Une ligne pour la vue globale et la zone la plus exposée. */
export function outlookLine(ctx: AiContext, region?: string): string | null {
  const w = ctx.watch;
  if (!w) return null;
  const r = region ? w.regions.find((x) => x.region === region) : w.regions.find((x) => raised(x).length > 0);
  if (!r) return region ? null : "Vigilance : aucune région au-dessus du vert sur sept jours";
  const h = raised(r)[0];
  return h ? `${region ? "Ce qui s'y annonce" : `Vigilance la plus haute, ${r.region}`} : ${hazardLine(h)}` : null;
}

/** La région d'un point, d'après la province la plus proche. */
export const regionOf = (ll: [number, number] | undefined, ctx: AiContext): string | null => (ll && ctx.watch ? nearest(ctx.watch, ll)?.region ?? null : null);
