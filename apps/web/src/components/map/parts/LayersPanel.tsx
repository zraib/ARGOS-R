"use client";

import { useMemo } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { hospKind } from "@/lib/hospitals";
import { mayRead } from "@/lib/permissions";
import { postCaption } from "@/lib/posts";
import { onMap, trackedName } from "@/lib/tracking/tracker";
import { onTheRoad } from "@/lib/transport";
import { postKindLabel } from "@/components/map/PostToolbox";
import { TreeFamily } from "@/components/map/parts/shared";
import { FamilyNode } from "@/components/map/parts/FamilyNode";
import { PanelBody } from "@/components/map/parts/Panel";
import { SwitchRow } from "@/components/map/parts/Switch";

/**
 * Panneau « Couches » : l'arbre famille → couche (interrupteur) → éléments
 * réellement créés, puis les deux flux externes (séismes, météo) qui ne
 * passent pas par l'état des couches.
 */
export function LayersPanel() {
  const t = useDict();
  const m = useModules();
  const lang = useArgos((s) => s.lang);
  const fx = FLUX[lang];
  const units = useArgos((s) => s.units);
  const movements = useArgos((s) => s.movements);
  const onRoad = useMemo(() => onTheRoad(movements), [movements]);
  const hospitals = useArgos((s) => s.hospitals);
  const fieldHosps = useArgos((s) => s.fieldHosps);
  const morgues = useArgos((s) => s.morgues);
  const aircraft = useArgos((s) => s.aircraft);
  const incidents = useArgos((s) => s.incidents);
  const posts = useArgos((s) => s.posts);
  const shelters = useArgos((s) => s.shelters);
  const responsables = useArgos((s) => s.responsables);
  const layers = useArgos((s) => s.layers);
  const toggleLayer = useArgos((s) => s.toggleLayer);
  const selMarker = useArgos((s) => s.selMarker);
  const select = useArgos((s) => s.select);
  const quakes = useArgos((s) => s.quakes);
  const quakesOn = useArgos((s) => s.quakesOn);
  const setQuakesOn = useArgos((s) => s.setQuakesOn);
  const wxLayers = useArgos((s) => s.wxLayers);
  const toggleWxLayer = useArgos((s) => s.toggleWxLayer);
  // Une couche que le serveur ne servirait pas au rôle n'a pas d'interrupteur.
  const permissions = useArgos((s) => s.permissions);
  const voitAerien = mayRead(permissions, "aviation:view");
  const voitTraces = mayRead(permissions, "tracings:view");
  const tracings = useArgos((s) => s.tracingsBoard?.tracings);
  const voitSuivis = mayRead(permissions, "tracking:view");
  const trackers = useArgos((s) => s.trackers);
  const voitFlux = mayRead(permissions, "seismic:view");
  /** Ordres en cours tracés sur la carte (inbox + outbox, sans doublon). */
  const missionInbox = useArgos((s) => s.missionInbox);
  const missionOutbox = useArgos((s) => s.missionOutbox);
  const missionLines = useMemo(() => {
    const seen = new Set<string>();
    return [...missionInbox, ...missionOutbox].filter((x) => {
      if (seen.has(x.id) || x.payload.kind !== "order") return false;
      seen.add(x.id);
      return true;
    });
  }, [missionInbox, missionOutbox]);

  const aerien: TreeFamily = {
    label: t.fam_air,
    layers: [
      {
        key: "aircraft",
        label: t.lg_aircraft,
        leaves: aircraft.map((a) => ({
          id: a.aircraft.id,
          label: `${a.aircraft.label} · ${a.aircraft.code}`,
          kind: "acft" as const,
        })),
      },
    ],
  };

  // Arbre : famille → couche (interrupteur) → éléments réellement créés.
  const families: TreeFamily[] = [
    {
      label: t.fam_forces,
      layers: [
        { key: "units", label: t.lg_units, leaves: units.map((u) => ({ id: u.id, label: u.nom, kind: "unit" })) },
        { key: "vehicles", label: t.lg_veh, leaves: onRoad.map((v) => ({ id: v.id, label: `${v.label} · ${m.conduite.transport.kinds[v.kind]}`, kind: "veh" })) },
        // Ce qu'un traceur ou un téléphone suit au sol, là où il a été relevé (ADR 0067).
        ...(voitSuivis
          ? [{ key: "trackers" as const, label: m.suivi.layer, leaves: trackers.filter((x) => onMap(x)).map((x) => ({ id: x.id, label: x.means ? `${trackedName(x)} · ${x.target?.kind === "unit" ? x.label : x.means.holderName}` : x.label, kind: "track" as const })) }]
          : []),
        {
          // Ce qui SE JOUE, à côté de ce qui EST : les boucles engagent des
          // unités, leur place est donc dans « Forces », pas ailleurs.
          key: "missions",
          label: t.ms_layer,
          // Un ordre se lit sur l'incident où il envoie l'unité.
          leaves: missionLines.map((x) => ({ id: x.id, label: `${x.id} · ${x.label}`, kind: "inc" as const, opens: x.incidentId })),
        },
      ],
    },
    {
      label: t.fam_health,
      layers: [
        {
          key: "hospitals",
          label: t.lg_hosp_mil,
          leaves: hospitals.filter((h) => hospKind(h) === "mil").map((h) => ({ id: h.id, label: h.nom, kind: "hosp" })),
        },
        {
          key: "hospitalsCiv",
          label: t.lg_hosp_civ,
          leaves: hospitals
            .filter((h) => hospKind(h) !== "mil")
            .map((h) => ({ id: h.id, label: `${h.nom} · ${h.ville}`, kind: "hosp" })),
        },
        { key: "field", label: t.field, leaves: fieldHosps.map((f) => ({ id: f.nom, label: f.nom, kind: "field" })) },
        // Les sites mortuaires et les morgues mobiles déployées (service morgue).
        {
          key: "morgues",
          label: t.lg_morgues,
          leaves: morgues.filter((s) => !(s.kind === "mobile" && !s.deployment)).map((s) => ({ id: s.id, label: `${s.nom} · ${s.ville}`, kind: "morgue" as const })),
        },
      ],
    },
    ...(voitAerien ? [aerien] : []),
    {
      // Le registre des abris (Abris), chacun à sa position, comme les sites mortuaires.
      label: m.carte.lg_shelters,
      layers: [
        {
          key: "shelters",
          label: m.carte.lg_shelters,
          leaves: shelters.filter((s) => Array.isArray(s.ll)).map((s) => ({ id: s.id, label: `${s.nom} · ${s.ville}`, kind: "shelter" as const })),
        },
      ],
    },
    {
      label: t.nav_inc,
      layers: [
        {
          key: "incidents",
          label: t.nav_inc,
          leaves: incidents.filter((i) => !i.archived).map((i) => ({ id: i.id, label: `${i.id} · ${i.titre}`, kind: "inc" })),
        },
        {
          // Les postes posés sur la carte (lot #12) : PC, cellules, abris et
          // parcs d'une opération — un lieu chacun, la personne vient du déploiement.
          key: "posts",
          label: t.lg_posts,
          leaves: posts.map((p) => ({ id: p.id, label: `${postKindLabel(p.kind, t, m)} · ${postCaption(p, { shelters, units, responsables }) ?? p.incidentId}`, kind: "post" as const })),
        },
        // Ce que la conduite a tracé : périmètres, barrages, itinéraires (ADR 0057).
        ...(voitTraces
          ? [{ key: "tracings" as const, label: m.traces.layer, leaves: (tracings ?? []).filter((x) => x.state !== "lifted").map((x) => ({ id: x.id, label: `${x.name} · ${x.incidentId}`, kind: "trace" as const })) }]
          : []),
      ],
    },
  ];

  return (
    <PanelBody className="gap-1.5">
      {families.map((f) => (
        <FamilyNode key={f.label} family={f} layers={layers} toggleLayer={toggleLayer} selMarker={selMarker} select={select} />
      ))}

      {/* Flux externes — indépendants de l'état des couches : séismes (EMSC)
          et grille météo, dont les trois couches se superposent. */}
      {/* Le filet au-dessus est celui de la dernière famille de couches. */}
      {voitFlux && (
      <section>
        <h3 className="surtitre flex min-h-8 items-center ps-1.5">{m.carte.layers_feeds}</h3>
        <div className="flex flex-col ps-1.5 pe-1">
          <SwitchRow
            label={
              <>
                {t.nav_seismic}
                <span className="ms-1.5 text-[11.5px] tabular-nums text-fg-3">{quakes.length}</span>
              </>
            }
            on={quakesOn}
            onToggle={() => setQuakesOn(!quakesOn)}
          />
          {([["temp", fx.wx_temp], ["wind", fx.wx_wind], ["precip", fx.wx_precip]] as const).map(([k, label]) => (
            <SwitchRow key={k} label={`${t.nav_weather} · ${label}`} on={wxLayers[k]} onToggle={() => toggleWxLayer(k)} />
          ))}
        </div>
      </section>
      )}
    </PanelBody>
  );
}
