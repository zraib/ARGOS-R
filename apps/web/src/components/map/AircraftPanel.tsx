"use client";

import { useEffect, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import type { AircraftRole, TrackingStatus } from "@/lib/types";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { MAP_FIELD, MAP_WELL } from "@/lib/map/overlay";
import { PanelBody, PanelSection } from "@/components/map/parts/Panel";
import { Encart } from "@/components/map/parts/simui";

// ============================================================================
// ARGOS — panneau de suivi aérien (feux de forêt)
//
// L'opérateur saisit le code d'un aéronef ; seuls les appareils ainsi inscrits
// sont interrogés et affichés. On ne déverse jamais le trafic aérien général
// sur la carte de commandement.
// ============================================================================

const ROLES: readonly AircraftRole[] = ["waterbomber", "helicopter", "observation", "transport", "medevac"];

/** Au-delà, le contact est trop ancien : l'âge passe en ambre. */
const STALE_S = 45;

/** Secondes écoulées depuis le dernier contact réel (pas la position estimée). */
function ageOf(pos: { lastContact: string } | null): number {
  if (!pos) return 0;
  const at = Date.parse(pos.lastContact);
  return Number.isFinite(at) ? Math.max(0, Math.round((Date.now() - at) / 1000)) : 0;
}

/** Pastille d'état, aux couleurs d'état du design system ; le libellé la double. */
const STATUS_DOT: Record<TrackingStatus, string> = {
  airborne: "bg-emerald-500",
  ground: "bg-amber-500",
  no_signal: "border border-fg-3 bg-transparent",
};

export function AircraftPanel() {
  const t = useDict();
  const c = useModules().carte;
  const f = useFormat();
  const aircraft = useArgos((s) => s.aircraft);
  const feed = useArgos((s) => s.aircraftFeed);
  const busy = useArgos((s) => s.aircraftBusy);
  const error = useArgos((s) => s.aircraftError);
  const addAircraft = useArgos((s) => s.addAircraft);
  const removeAircraft = useArgos((s) => s.removeAircraft);
  const select = useArgos((s) => s.select);

  // Fait vieillir l'âge affiché entre deux chargements : sans ce battement, un
  // « 3 s » resterait figé et laisserait croire à un contact perpétuellement frais.
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [role, setRole] = useState<AircraftRole>("waterbomber");
  /** Libellé de l'appareil dont le retrait n'a pas abouti, le temps de le dire. */
  const [retraitRate, setRetraitRate] = useState<string | null>(null);

  const submit = async () => {
    if (!code.trim() || busy) return;
    setRetraitRate(null);
    // À défaut de libellé, on affiche le code : un marqueur sans nom serait
    // inexploitable sur la carte.
    const ok = await addAircraft({ code, label: label.trim() || code.trim().toUpperCase(), role });
    if (ok) {
      setCode("");
      setLabel("");
    }
  };

  /** Retire un appareil du suivi. La liste est relue après l'écriture : s'il y figure encore, le retrait n'a pas abouti. */
  const retirer = async (id: string, nom: string) => {
    setRetraitRate(null);
    try {
      await removeAircraft(id);
    } catch {
      // Une liaison coupée se lit comme un refus : la liste, relue ou non, tranche ci-dessous.
    }
    if (useArgos.getState().aircraft.some((a) => a.aircraft.id === id)) setRetraitRate(nom);
  };

  const statusLabel: Record<TrackingStatus, string> = { airborne: c.acft_airborne, ground: c.acft_ground, no_signal: t.acft_no_signal };

  return (
    <PanelBody>
      {/* Saisie : un seul champ obligatoire — le code. */}
      <PanelSection title={c.acft_add}>
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t.acft_code_ph} aria-label={t.acft_code} className={MAP_FIELD} />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t.acft_label_ph} aria-label={t.acft_label} className={MAP_FIELD} />
          <div className="flex gap-2">
            <select value={role} onChange={(e) => setRole(e.target.value as AircraftRole)} aria-label={t.acft_role} className={`${MAP_FIELD} min-w-0 flex-1`}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t[`acft_role_${r}` as keyof typeof t] as string}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy || !code.trim()} className="btn-primaire h-11 shrink-0 px-3.5 py-0 text-[13px] lg:h-9">
              <Icon path={UI_ICONS.plusSmall} size={14} strokeWidth={2.2} />
              {t.acft_track}
            </button>
          </div>
          {error && (
            <Encart tone="danger" role="alert">
              {error}
            </Encart>
          )}
        </form>
      </PanelSection>

      {/* Liste des inscrits. Un appareil sans écho reste listé : son silence est
          lui-même une information. */}
      <PanelSection
        title={t.lg_aircraft}
        action={aircraft.length > 0 ? <span className="rounded-full bg-surface-3 px-1.5 text-[11px] font-medium tabular-nums text-fg-2">{f.n(aircraft.length)}</span> : undefined}
      >
        {aircraft.length === 0 ? (
          <EmptyState label={t.acft_empty} />
        ) : (
          <ul className={`flex flex-col divide-y divide-line ${MAP_WELL}`}>
            {aircraft.map((a) => {
              const perime = ageOf(a.position) > STALE_S;
              const visible = a.position && a.status !== "no_signal";
              return (
                <li key={a.aircraft.id} className="flex items-center gap-1 ps-2.5 pe-1">
                  <button
                    type="button"
                    onClick={() => a.position && select("acft", a.aircraft.id)}
                    disabled={!a.position}
                    title={`${a.aircraft.label} · ${a.aircraft.code}`}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-1.5 text-start transition-colors enabled:hover:text-accent disabled:cursor-default"
                  >
                    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-fg">
                        <bdi>{a.aircraft.label}</bdi>
                        <bdi className="ms-1.5 font-mono text-[11.5px] font-normal text-fg-3">{a.aircraft.code}</bdi>
                      </span>
                      <span className="flex items-center gap-1.5 text-[11.5px] text-fg-3">
                        <span>{statusLabel[a.status]}</span>
                        {visible && a.position && (
                          <span className={`tabular-nums ${perime ? "font-semibold text-amber-800 dark:text-amber-400" : ""}`} title={t.acft_last_contact}>
                            · {tpl(c.acft_contact, { alt: f.n(Math.round(a.position.altitude ?? 0)), age: f.n(ageOf(a.position)) })}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void retirer(a.aircraft.id, a.aircraft.label)}
                    disabled={busy}
                    aria-label={tpl(c.acft_untrack_named, { nom: a.aircraft.label })}
                    title={t.acft_untrack}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 disabled:opacity-40 dark:hover:text-danger-400 lg:h-8 lg:w-8"
                  >
                    <Icon path={UI_ICONS.close} size={14} strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {retraitRate !== null && (
          <Encart tone="danger" role="alert">
            {tpl(c.acft_untrack_failed, { nom: retraitRate })}
          </Encart>
        )}
      </PanelSection>

      {/* Provenance de la donnée : un opérateur doit savoir s'il regarde un flux
          réel ou un exercice avant d'engager une décision. */}
      {feed && (
        <p className="text-[11.5px] text-fg-3">{tpl(c.acft_feed_line, { v: feed })}</p>
      )}
    </PanelBody>
  );
}
