"use client";

import { useRouter } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import { formatIncidentTime, isActiveIncident } from "@/lib/derive";
import { onSiteOf, unitsNamedOn } from "@/lib/engagements";
import { dispoBadge, sevBadge, stBadge, typeLabel } from "@/lib/helpers";
import { freeBeds, freeIcuBeds, hospitalTypeLabel } from "@/lib/hospitals";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UNIT_PARAM, occupancyLevel } from "@/lib/entites";
import { HREF, damageHref, incidentHref, morgueHref, movementHref, trackerHref } from "@/lib/nav";
import { hasPermission } from "@/lib/permissions";
import { motionOf, trackedName } from "@/lib/tracking/tracker";
import { postCaption } from "@/lib/posts";
import { canEditMap } from "@/lib/roles";
import { postKindLabel } from "@/components/map/PostToolbox";
import type { SelInfo } from "@/components/map/parts/shared";
import { shelterOperation, shelterOperationText } from "@/lib/shelter-incident";
import { useDamageWords } from "@/components/damage/words";
import { useSketchWords } from "@/components/sketches/useSketchWords";
import { sketchMeasure } from "@/lib/sketches";
import { useTracingWords, STATE_BADGE } from "@/components/tracings/useTracingWords";
import { heldByUnit } from "@/lib/tracings";
import { roadTrouble } from "@/lib/transport";
import { sideOfHospital, sideOfMorgue, sideOfShelter, sideOfUnit } from "@/lib/sides";
import { useOpens } from "@/lib/useNavContext";
import { responsibleOf } from "@/lib/responsibles";

/**
 * La fiche de l'élément sélectionné sur la carte — unité, hôpital, site
 * mortuaire, incident, poste, convoi, hôpital de campagne : son titre, son
 * état, ses lignes, son titulaire et ses actions. `null` sans sélection.
 */
export function useSelection(): SelInfo | null {
  const t = useDict();
  const m = useModules();
  const c = m.carte;
  const f = useFormat();
  const router = useRouter();
  const opens = useOpens();
  const lang = useArgos((s) => s.lang);
  const role = useArgos((s) => s.role);
  const selMarker = useArgos((s) => s.selMarker);
  const permissions = useArgos((s) => s.permissions);
  const clearSelection = useArgos((s) => s.clearSelection);
  const units = useArgos((s) => s.units);
  const engagements = useArgos((s) => s.engagements);
  const hospitals = useArgos((s) => s.hospitals);
  const morgues = useArgos((s) => s.morgues);
  const incidents = useArgos((s) => s.incidents);
  const incidentTypes = useArgos((s) => s.incidentTypes);
  const posts = useArgos((s) => s.posts);
  const shelters = useArgos((s) => s.shelters);
  const responsables = useArgos((s) => s.responsables);
  const movements = useArgos((s) => s.movements);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const mapEdit = useArgos((s) => s.mapEdit);
  const deletePost = useArgos((s) => s.deletePost);
  const showToast = useArgos((s) => s.showToast);
  const setSelHosp = useArgos((s) => s.setSelHosp);
  const tracings = useArgos((s) => s.tracingsBoard?.tracings);
  const trackers = useArgos((s) => s.trackers);
  const sketches = useArgos((s) => s.sketchesBoard?.sketches);
  const words = useTracingWords();
  const said = useSketchWords();
  const damages = useArgos((s) => s.damageBoard?.assessments);
  const dw = useDamageWords();

  if (!selMarker) return null;
  const { kind, id } = selMarker;
  /** Le bouton « Détails » : il mène à l'écran de l'élément, s'il s'ouvre à ce compte. */
  const to = (href: string, first?: () => void) => (opens(href) ? () => { first?.(); clearSelection(); router.push(href); } : undefined);
  /** « 12 sur 40 » — une part et son total, dans la langue de l'écran. */
  const sur = (n: number, total: number) => tpl(c.impacts_count, { n: f.n(n), total: f.n(total) });

  if (kind === "unit") {
    const u = units.find((x) => x.id === id);
    if (!u) return null;
    const etat = dispoBadge(u.dispo, t);
    const zone = onSiteOf(u.id, engagements);
    return {
      titre: u.nom, sub: u.ville, side: sideOfUnit(u), badgeType: etat.type, badgeLabel: etat.label,
      // Tenue par un compte, son commandant est la carte qui suit : il ne s'écrit pas deux fois.
      lines: [...(responsibleOf(responsables, "unit", u.id) ? [] : [{ k: t.commander, v: u.cmdt }]), { k: t.effectif, v: f.n(u.eff) }, { k: t.readiness, v: f.pct(u.readiness) }, ...(zone ? [{ k: t.ms_on_site, v: zone }] : [])],
      responsible: { kind: "unit", entityId: u.id, incidentId: incidents.find((i) => isActiveIncident(i) && unitsNamedOn(i).includes(u.id))?.id },
      // La fiche d'une unité vit dans OPSnet, ouverte par son adresse (ADR 0032).
      action: to(`${HREF.opsnet}?unite=${encodeURIComponent(u.id)}`),
    };
  }

  if (kind === "morgue") {
    const site = morgues.find((x) => x.id === id);
    if (!site) return null;
    return {
      titre: site.nom, sub: site.ville, side: sideOfMorgue(site, hospitals), badgeType: site.statut === "op" ? "active" : site.statut === "partial" ? "on_hold" : site.statut === "full" ? "high" : "completed", badgeLabel: m.resp.morgue_statut[site.statut],
      lines: [
        { k: m.morgue.f_type, v: site.type ? m.morgue.types[site.type] : site.kind === "mobile" ? m.morgue.site_mobile : m.morgue.site_fixed },
        { k: m.morgue.col_status, v: m.resp.morgue_statut[site.statut] },
        { k: m.morgue.d_capacity, v: f.n(site.capacity) },
        { k: m.resp.g_staff, v: f.n(site.staff) },
        ...(site.deployment?.incidentId ? [{ k: m.morgue.d_incident, v: site.deployment.incidentId }] : []),
      ],
      responsible: { kind: "morgue", entityId: site.id },
      // La fiche complète — type, statut, capacité, corps — s'ouvre dans le service.
      action: to(morgueHref(site.id)),
    };
  }

  if (kind === "shelter") {
    const a = shelters.find((x) => x.id === id);
    if (!a) return null;
    const pct = a.capacity > 0 ? (100 * Math.max(0, a.occupants)) / a.capacity : a.occupants > 0 ? 100 : 0;
    const niveau = occupancyLevel(pct);
    return {
      titre: a.nom,
      side: sideOfShelter(a),
      sub: a.province ? `${a.ville} · ${a.province}` : a.ville,
      badgeType: niveau === "critique" ? "high" : niveau === "tendu" ? "on_hold" : "active",
      badgeLabel: m.entites.ab.saturation[niveau],
      lines: [
        { k: c.sel_shelter_kind, v: a.kind === "tentes" ? m.shelters.kind_tent : a.kind === "dur" ? m.shelters.kind_hard : a.kind === "hybride" ? m.shelters.kind_hybrid : "—" },
        { k: c.sel_shelter_occupants, v: sur(Math.max(0, a.occupants), a.capacity) },
        { k: c.sel_shelter_free, v: f.n(Math.max(0, a.capacity - a.occupants)) },
        { k: c.sel_shelter_supplies, v: m.shelters[`sup_${a.supplies}` as const] },
        // L'opération servie (ADR 0036), seulement quand il y en a une.
        ...(a.incidentId || a.incidentElsewhere ? [{ k: m.console.shelter_op.label, v: shelterOperationText(shelterOperation(a, incidents), m.console.shelter_op) }] : []),
      ],
      responsible: { kind: "shelter", entityId: a.id },
      // La fiche complète — situation, personnel, véhicules, engagements — s'ouvre dans Abris.
      action: to(`${HREF.shelters}?abri=${encodeURIComponent(a.id)}`),
    };
  }

  if (kind === "hosp") {
    const h = hospitals.find((x) => x.id === id);
    if (!h) return null;
    const lits = freeBeds(h);
    const rea = freeIcuBeds(h);
    return {
      titre: h.nom, side: sideOfHospital(h), sub: h.region ? `${h.ville} · ${h.region}` : h.ville, badgeType: "active", badgeLabel: t.op_ok,
      lines: [
        { k: t.lg_health_kind, v: hospitalTypeLabel(h, m.sante) },
        // Sans déclaration de l'établissement : « non renseigné », pas ses lits armés comme libres.
        { k: t.beds_free, v: lits === null ? t.hosp_not_reported : sur(lits, h.lits) },
        { k: t.icu, v: rea === null ? t.hosp_not_reported : sur(rea, h.rea) },
        { k: t.med_staff, v: h.reportedAt ? f.n(h.staff) : t.hosp_not_reported },
      ],
      responsible: { kind: "hospital", entityId: h.id },
      action: to(HREF.hospitals, () => setSelHosp(h.id)),
    };
  }

  if (kind === "inc") {
    const i = incidents.find((x) => x.id === id);
    if (!i) return null;
    const sb = sevBadge(i.sev, t);
    const engaged = unitsNamedOn(i).length;
    return {
      titre: i.titre, sub: i.region, badgeType: sb.type, badgeLabel: sb.label,
      lines: [{ k: t.col_id, v: i.id }, { k: t.h_typev, v: typeLabel(i.type, incidentTypes, lang) }, { k: t.col_status, v: stBadge(i.st, t).label }, { k: t.col_time, v: formatIncidentTime(i) }, ...(engaged > 0 ? [{ k: t.det_responders, v: f.n(engaged) }] : [])],
      action: to(incidentHref(i.id)),
    };
  }

  if (kind === "track") {
    const x = trackers.find((y) => y.id === id);
    if (!x?.last) return null;
    const card = m.suivi.card;
    const motion = motionOf({ ...x, last: x.last });
    const inc = incidents.find((i) => i.id === x.incidentId);
    // La fiche de l'unité s'ouvre dans OPSnet ; le reste se règle au registre des traceurs.
    const toUnit = x.means?.holderKind === "unit" && hasPermission(permissions, "units:view");
    return {
      titre: trackedName(x), sub: x.target?.kind === "unit" ? t.trk_kind_unit : (x.means?.holderName ?? x.label), side: x.side,
      badgeType: motion === "old" ? "on_hold" : "active", badgeLabel: m.suivi.state[motion],
      lines: [
        ...(x.target && x.target.kind !== "unit" ? [{ k: card.kind, v: [t[`trk_kind_${x.target.kind}` as const], x.means?.detail].filter(Boolean).join(" · ") }] : []),
        ...(inc ? [{ k: card.operation, v: `${inc.id} · ${inc.titre}`, href: incidentHref(inc.id) }] : x.incidentId || x.incidentElsewhere ? [{ k: card.operation, v: x.incidentId ?? card.elsewhere }] : []),
        { k: card.position, v: f.dayTime(new Date(x.last.at).toISOString()) },
        ...(motion === "moving" ? [{ k: card.speed, v: tpl(m.capacite.trackers.speed, { v: f.n(Math.round(x.last.speedKmh)) }) }] : []),
        { k: card.tracker, v: x.source === "app" ? tpl(card.phone, { compte: x.account ?? "" }) : x.label },
      ],
      action: to(toUnit ? `${HREF.opsnet}?${UNIT_PARAM}=${encodeURIComponent(x.means!.holderId)}` : trackerHref(x.id)),
    };
  }

  if (kind === "trace") {
    const tr = tracings?.find((x) => x.id === id);
    if (!tr) return null;
    const card = m.traces.card;
    const measure = words.measure(tr);
    const inc = incidents.find((i) => i.id === tr.incidentId);
    return {
      titre: tr.name, sub: words.rule(tr.kind, tr.rule), badgeType: STATE_BADGE[tr.state], badgeLabel: m.traces.states[tr.state],
      lines: [
        { k: card.operation, v: inc ? `${inc.id} · ${inc.titre}` : tr.incidentId, ...(inc ? { href: incidentHref(inc.id) } : {}) },
        { k: card.desk, v: m.traces.desks[tr.desk] },
        ...(heldByUnit(tr.kind) ? [{ k: card.holder, v: tr.unit ? (tr.unit.name ?? card.holder_hidden) : card.holder_none }] : []),
        ...(measure ? [{ k: tr.kind === "route" ? m.traces.draw.length : m.traces.draw.surface, v: measure }] : []),
      ],
      trace: tr.id,
    };
  }

  if (kind === "sketch") {
    const s = sketches?.find((x) => x.id === id);
    if (!s) return null;
    const card = m.croquis.card;
    const inc = incidents.find((i) => i.id === s.incidentId);
    const measure = words.measure(sketchMeasure(s));
    const at = (who: { byName: string; at: string }) => `${who.byName} · ${f.when(who.at)}`;
    return {
      titre: said.name(s), sub: s.note ?? "", badgeType: "low", badgeLabel: m.croquis.sketch,
      lines: [
        ...(s.incidentId ? [{ k: card.operation, v: inc ? `${inc.id} · ${inc.titre}` : s.incidentId, ...(inc ? { href: incidentHref(inc.id) } : {}) }] : []),
        ...(measure ? [{ k: s.kind === "zone" || s.kind === "circle" ? m.traces.draw.surface : m.traces.draw.length, v: measure }] : []),
        { k: card.readers, v: said.audience(s.audience, s.side) },
        { k: card.author, v: at(s) },
        ...(s.edited ? [{ k: card.edited, v: at(s.edited) }] : []),
      ],
      sketch: s.id,
    };
  }

  if (kind === "damage") {
    const d = damages?.find((x) => x.id === id);
    if (!d) return null;
    const inc = incidents.find((i) => i.id === d.incidentId);
    return {
      titre: d.building, sub: d.zone, badgeType: d.habitability === "no" ? "high" : d.habitability === "restricted" ? "on_hold" : "active", badgeLabel: dw.state(d.kind, d.habitability),
      lines: [
        ...(d.incidentId ? [{ k: dw.c.operation, v: inc ? `${inc.id} · ${inc.titre}` : d.incidentId, ...(inc ? { href: incidentHref(inc.id) } : {}) }] : []),
        { k: dw.c.kind_label, v: dw.c.kinds[d.kind] },
        { k: dw.c.grade_label, v: dw.grade(d.grade) },
        ...(d.displaced > 0 ? [{ k: dw.c.people_found, v: f.n(d.displaced) }] : []),
        { k: dw.c.col_when, v: `${d.assessorName || d.assessor} · ${f.when(d.at)}` },
      ],
      action: to(damageHref(d.id)),
    };
  }

  if (kind === "post") {
    const p = posts.find((x) => x.id === id);
    if (!p) return null;
    const inc = incidents.find((i) => i.id === p.incidentId);
    const caption = postCaption(p, { shelters, units, responsables });
    // Qui tient le poste : le déploiement pour un PC ou une cellule
    // (incident + rôle + compte), l'affectation pour un abri ou un parc.
    const responsible =
      p.kind === "shelter" || p.kind === "equipment"
        ? { kind: p.kind, entityId: p.entityId ?? "", incidentId: p.incidentId }
        : { kind: "incident" as const, entityId: p.incidentId, role: p.kind, matricule: p.matricule };
    return {
      titre: caption ? `${postKindLabel(p.kind, t, m)} · ${caption}` : postKindLabel(p.kind, t, m),
      sub: inc ? `${inc.id} · ${inc.titre}` : p.incidentId,
      badgeType: "active",
      badgeLabel: postKindLabel(p.kind, t, m),
      lines: [
        { k: t.post_incident, v: p.incidentId },
        { k: t.post_coords, v: `${p.ll[1].toFixed(4)}, ${p.ll[0].toFixed(4)}` },
      ],
      responsible,
      remove:
        mapEdit && canEditMap(role)
          ? () => {
              void deletePost(p.id)
                .then(() => {
                  clearSelection();
                  showToast(t.post_removed);
                })
                .catch((err: unknown) => showToast(tpl(t.toast_fail_why, { v: err instanceof Error ? err.message : String(err) })));
            }
          : undefined,
    };
  }

  if (kind === "veh") {
    // Un convoi en route (ADR 0028) : où il en est, quand il arrive, d'où vient sa position.
    const v = movements.find((x) => x.id === id);
    if (!v) return null;
    const tr = m.conduite.transport;
    const enRetard = v.overdue || v.delayMin > 0;
    const road = roadTrouble(v);
    const coupee = road.lifted || road.now.length > 0;
    const lines = [
      { k: tr.f_origin, v: v.origin.label },
      { k: tr.f_destination, v: v.destination.label },
      ...(v.route ? [{ k: tr.f_route, v: v.route.name }] : []),
      ...(road.now.length > 0 ? [{ k: tr.barred, v: road.now.join(", ") }] : []),
      { k: tr.col_progress, v: f.pct(v.progress) },
      ...(v.etaAt ? [{ k: tr.col_arrival, v: tpl(tr.expected, { time: f.dayTime(v.etaAt) }) }] : []),
      ...(v.position ? [{ k: tr.position, v: tpl(tr.position_at, { source: tr.sources[v.position.source], time: f.dayTime(v.position.at) }) }] : []),
    ];
    return {
      titre: v.label,
      sub: `${v.id} · ${tr.kinds[v.kind]}`,
      badgeType: coupee || enRetard ? "on_hold" : "active",
      badgeLabel: coupee ? tr.barred : v.overdue ? tr.overdue : enRetard ? tpl(tr.late, { n: f.n(v.delayMin) }) : tr.statuses.en_route,
      lines,
      action: to(movementHref(v.id)),
    };
  }

  if (kind === "field") {
    const fh = fieldHosps.find((x) => x.nom === id);
    if (!fh) return null;
    return {
      titre: fh.nom, side: sideOfHospital(fh), sub: t.field, badgeType: fh.statut === "op" ? "active" : "on_hold", badgeLabel: fh.statut === "op" ? t.op_ok : t.op_partial,
      lines: [
        { k: t.capacity, v: tpl(c.sel_beds, { n: f.n(fh.cap) }) },
        // Sans capacité déclarée, le taux n'a pas de sens : un tiret, pas « NaN ».
        { k: t.occupancy, v: fh.cap > 0 ? f.pct(Math.round((fh.occ / fh.cap) * 100)) : "—" },
        { k: t.since, v: f.date(fh.deployedAt) },
      ],
    };
  }

  return null;
}
