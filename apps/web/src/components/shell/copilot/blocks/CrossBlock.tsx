"use client";

import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { type AiMessage, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import {
  BlockTable,
  BT_BOX,
  BT_CAPTION,
  BT_HEAD,
  BT_NUM,
  BT_NUM_BARE,
  BT_TD,
  BT_TD_MUTED,
  BT_TH,
  BT_TH_NUM,
  BT_TR,
  TONE_BAD,
  TONE_OK,
  TONE_WARN,
} from "./BlockTable";
import { rowFreeBeds, rowFreeIcu } from "@/lib/ai/assistant/rows";

/**
 * Analyse croisée : incident cible, unités recommandées (scores décomposés),
 * hôpitaux, inventaire, séismes proches.
 *
 * Seuls le score de délai et l'occupation portent une couleur : ce sont les
 * deux chiffres qui ont un seuil. Les autres composantes du score restent
 * neutres — les colorer faisait lire une alerte là où il n'y en a pas.
 */
export function CrossBlock({ cross }: { cross: NonNullable<AiMessage["cross"]> }) {
  const m = useModules();
  const a = m.admin;
  return (
    <div className="mt-3 space-y-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
        <Icon path={UI_ICONS.branch} size={12} /> {m.copilot.cross_title}
      </div>
      {cross.incident && (
        <div className={BT_BOX}>
          <div className={`mb-1 ${BT_CAPTION}`}>{m.copilot.cross_target}</div>
          <div className="text-sm font-semibold text-fg">
            <span className="font-mono">{cross.incident.id}</span> — {cross.incident.titre}
          </div>
          <div className="mt-0.5 text-[11px] text-fg-2">
            {cross.incident.region}
            {cross.incident.lieu ? ` · ${cross.incident.lieu}` : ""}
            {cross.incident.coords ? ` · (${cross.incident.coords[0].toFixed(2)}, ${cross.incident.coords[1].toFixed(2)})` : ""}
            {cross.incident.sev ? ` · ${cross.incident.sev}` : ""}
          </div>
        </div>
      )}
      {cross.recommendedUnits && cross.recommendedUnits.length > 0 && (
        <BlockTable title={m.copilot.cross_units} icon={NAV_ICONS.units}>
          <thead>
            <tr className={BT_HEAD}>
              <th className={BT_TH}>{m.copilot.col_unit}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_score}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_time}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_cap}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_region}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_avail}</th>
            </tr>
          </thead>
          <tbody>
            {cross.recommendedUnits.map((u, idx) => (
              <tr key={`cr-${idx}-${u.unit.id}`} className={BT_TR}>
                <td className="px-2.5 py-1.5">
                  <div className="font-medium text-fg">{u.unit.nom}</div>
                  <div className="text-[11px] text-fg-3">
                    {u.unit.ville}
                    {u.unit.type ? ` · ${u.unit.type}` : ""}
                  </div>
                </td>
                <td className={`${BT_NUM_BARE} font-bold text-fg`}>{u.score.toFixed(1)}</td>
                <td className={`${BT_NUM_BARE} ${u.timeScore >= 0.7 ? TONE_OK : u.timeScore >= 0.4 ? TONE_WARN : TONE_BAD}`}>{u.timeScore.toFixed(2)}</td>
                <td className={BT_NUM}>{u.capScore.toFixed(2)}</td>
                <td className={BT_NUM}>{u.regionScore.toFixed(2)}</td>
                <td className={BT_NUM}>{u.dispoScore.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </BlockTable>
      )}
      {cross.hospitals && cross.hospitals.length > 0 && (
        <BlockTable title={m.copilot.cross_hospitals} icon={NAV_ICONS.hospitals}>
          <thead>
            <tr className={BT_HEAD}>
              <th className={BT_TH}>{m.copilot.col_hospital}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_dist}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_occ}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_beds_free}</th>
              <th className={BT_TH_NUM}>{m.copilot.col_icu_free}</th>
            </tr>
          </thead>
          <tbody>
            {cross.hospitals.map((h) => {
              // Sans déclaration (`occPct` nul) : « — », jamais 0 % ni des lits libres supposés.
              const litsLibres = rowFreeBeds(h);
              const reaLibre = rowFreeIcu(h);
              const occ = h.occPct;
              return (
                <tr key={`ch-${h.id}`} className={BT_TR}>
                  <td className={BT_TD}>{h.nom}</td>
                  <td className={BT_NUM}>{h.distanceKm != null ? tpl(a.cp_km, { n: h.distanceKm.toFixed(1) }) : "—"}</td>
                  <td className={occ === null ? BT_NUM : `${BT_NUM_BARE} ${occ >= 90 ? TONE_BAD : TONE_OK}`}>{occ === null ? "—" : `${occ}%`}</td>
                  <td className={BT_NUM}>{litsLibres ?? "—"}</td>
                  <td className={BT_NUM}>{reaLibre ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </BlockTable>
      )}
      {cross.unitEquipment && cross.unitEquipment.length > 0 && (
        <BlockTable title={m.copilot.cross_inventory} icon={UI_ICONS.archive}>
          <tbody>
            {cross.unitEquipment.map((x, idx) => (
              <tr key={`cue-${idx}`} className={BT_TR}>
                <th scope="row" className={`w-32 text-start align-top ${BT_TD}`}>
                  {x.unitName}
                </th>
                <td className={BT_TD_MUTED}>
                  {x.equipment.length ? (
                    x.equipment.map((e) => `${e.stock}× ${e.desig}${e.cond !== "OK" ? ` (${e.cond})` : ""}`).join(" · ")
                  ) : (
                    <span className="italic text-fg-3">{m.copilot.no_equipment}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </BlockTable>
      )}
      {cross.quakes && cross.quakes.length > 0 && (
        <div className={BT_BOX}>
          <div className={`mb-1 ${BT_CAPTION}`}>{m.copilot.cross_quakes}</div>
          <ul className="space-y-0.5">
            {cross.quakes.map((q) => {
              const mag = (q as unknown as { mag?: number }).mag;
              return (
                <li key={q.id} className="flex justify-between gap-2">
                  <span className="shrink-0 font-mono text-[11px] text-fg-3">
                    {new Date(q.time).toLocaleString("fr-FR", { hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-fg-2">{q.region}</span>
                  <span className={`shrink-0 font-mono font-semibold tabular-nums ${mag != null && mag >= 5 ? TONE_BAD : "text-fg"}`}>
                    M{mag?.toFixed(1) ?? "?"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
