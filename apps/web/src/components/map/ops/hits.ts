import type { ArgosState } from "@/lib/store";
import { isActiveIncident } from "@/lib/derive";
import { provinceLL } from "@/lib/geo";
import { cityName } from "@/lib/map/cities";
import { typeLabel } from "@/lib/helpers";
import { hospKind, hospitalTypeLabel } from "@/lib/hospitals";
import { tpl } from "@/lib/i18n/format";
import { convoyPin, damagePin, fieldLL, healthPin, incidentPin, morguePin, postPin, sevDigit, shelterPin, sketchIcon, tracingIcon, trackPin, unitPin } from "@/lib/map/markers";
import type { PinSpec } from "@/lib/map/pins";
import { wordsOf } from "@/lib/damage";
import type { MapHit } from "@/lib/map/search";
import { unitsInPlace } from "@/lib/engagements";
import { POST_FILL, postCaption, postCode } from "@/lib/posts";
import { sideOfMorgue } from "@/lib/sides";
import { motionOf, onMap, trackedName } from "@/lib/tracking/tracker";
import { sketchAnchor } from "@/lib/sketches";
import { anchorOf } from "@/lib/tracings";
import { onTheRoad } from "@/lib/transport";

/** Le repère d'une commune, ou de coordonnées tapées. */
export const PLACE_PIN: PinSpec = { shape: "round", color: "#4B5563", glyph: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/>', size: 24 };

/** La clé d'un repère dans la liste : celle de son genre et de son identifiant. */
export const hitKey = (kind: string, id: string): string => `${kind}:${id}`;

/** Tout ce que ce compte peut trouver sur la carte, avec son repère. Les opérations en cours pèsent le plus. */
export function mapHits(st: ArgosState): MapHit[] {
  const { dict: t, modulesDict: m, lang } = st;
  const mk = (kind: NonNullable<MapHit["marker"]>["kind"], id: string, label: string, sub: string, ll: [number, number], pin: PinSpec, weight: number): MapHit => ({ key: hitKey(kind, id), label, sub, ll, pin, weight, marker: { kind, id } });
  const hits: MapHit[] = [];
  for (const i of st.incidents) {
    const on = isActiveIncident(i);
    hits.push(mk("inc", i.id, i.titre || i.id, [i.id, typeLabel(i.type, st.incidentTypes, lang), i.region].filter(Boolean).join(" · "), i.ll, incidentPin(i, st.incidentTypes.find((x) => x.id === i.type)?.icon), on ? 10 + sevDigit(i.sev) : 1));
  }
  for (const u of unitsInPlace(st.units, st.incidents, st.engagements)) hits.push(mk("unit", u.id, u.nom || u.id, [u.id, u.ville].filter(Boolean).join(" · "), u.ll, unitPin(u), 8));
  const ctx = { shelters: st.shelters, units: st.units, responsables: st.responsables };
  for (const p of st.posts) {
    const code = postCode(p.kind, t);
    hits.push(mk("post", p.id, [code, postCaption(p, ctx)].filter(Boolean).join(" "), p.incidentId, p.ll, postPin(code, POST_FILL[p.kind]), 7));
  }
  for (const v of onTheRoad(st.movements)) hits.push(mk("veh", v.id, v.label || v.id, [v.id, m.conduite.transport.kinds[v.kind]].join(" · "), v.position.ll, convoyPin(v), 7));
  for (const x of st.trackers) if (onMap(x)) hits.push(mk("track", x.id, trackedName(x), m.suivi.state[motionOf(x)], x.last.ll, trackPin({ label: "", civil: x.side === "civil", old: motionOf(x) === "old", headingDeg: x.last.headingDeg }), 6));
  for (const h of st.hospitals) hits.push(mk("hosp", h.id, h.nom, [hospitalTypeLabel(h, m.sante), h.ville].filter(Boolean).join(" · "), h.ll, healthPin(hospKind(h)), hospKind(h) === "mil" ? 6 : 4));
  for (const f of st.fieldHosps) hits.push(mk("field", f.nom, f.nom, t.field, fieldLL(f), healthPin(f.kind), 6));
  for (const s of st.shelters) if (s.ll) hits.push(mk("shelter", s.id, s.nom, [m.carte.around_shelter, s.ville].filter(Boolean).join(" · "), s.ll, shelterPin(s), 5));
  for (const x of st.morgues) if (x.ll && !(x.kind === "mobile" && !x.deployment)) hits.push(mk("morgue", x.id, x.nom, [t.lg_morgues, x.ville].filter(Boolean).join(" · "), x.ll, morguePin(x, sideOfMorgue(x, st.hospitals)), 3));
  for (const x of st.tracingsBoard?.tracings ?? []) if (x.state !== "lifted") hits.push(mk("trace", x.id, x.name, [m.traces.kinds[x.kind], x.incidentId].filter(Boolean).join(" · "), anchorOf(x), tracingIcon(x), 6));
  for (const x of st.sketchesBoard?.sketches ?? []) if (x.label) hits.push(mk("sketch", x.id, x.label, [m.croquis.tools[x.kind], x.incidentId ?? x.byName].join(" · "), sketchAnchor(x), sketchIcon(x), 5));
  for (const d of st.damageBoard?.assessments ?? []) if (d.ll) hits.push(mk("damage", d.id, d.building, [d.zone, m.conduite.damage.states[wordsOf(d.kind)][d.habitability], d.id].join(" · "), [d.ll[0], d.ll[1]], damagePin(d), 4));
  const towns = new Set<string>();
  for (const c of st.cities) {
    towns.add(c.v);
    hits.push({ key: `place:${c.province}:${c.v}`, label: cityName(c.v, lang), sub: tpl(m.carte.hit_commune, { province: c.province }), ll: c.ll, pin: PLACE_PIN, zoom: 12, weight: 2 });
  }
  for (const p of st.provinces) if (!towns.has(p.v)) hits.push({ key: `province:${p.v}`, label: cityName(p.v, lang), sub: p.region, ll: provinceLL(p), pin: PLACE_PIN, zoom: 9, weight: 2 });
  return hits;
}
