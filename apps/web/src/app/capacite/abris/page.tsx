"use client";

import { useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { type Shelter, type SupplyStatus } from "@/lib/data/modules";
import { Icon } from "@/components/ui/Icon";
import { StatTile } from "@/components/ui/StatTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented, type SegmentedOption } from "@/components/ui/Segmented";
import { NAV_ICONS, KPI_ICONS, UI_ICONS } from "@/lib/icons";
import { AddShelterModal } from "@/components/org/AddEntityModals";
import { ShelterDetailModal } from "@/components/opsnet/OpsnetDetails";
import {
  Chargement,
  Compteur,
  ETAT_TEINTE,
  GRILLE_CARTES,
  Recherche,
  ShelterCard,
  etatSaturation,
  useNombre,
} from "@/components/opsnet/OpsnetParts";
import { tpl } from "@/lib/i18n/format";

type Filtre = "all" | SupplyStatus;
/** Le critique en tête : ce qui manque se lit d'abord. */
const NIVEAUX: SupplyStatus[] = ["critical", "low", "ok"];

/**
 * Abris — les lieux d'hébergement ouverts, leur occupation et leur
 * ravitaillement. La même carte et la même fiche que dans OPSnet : un abri ne
 * se présente pas de deux façons.
 */
export default function AbrisPage() {
  const shelters = useArgos((s) => s.catalog.shelters);
  const loaded = useArgos((s) => s.domainLoaded);
  const role = useArgos((s) => s.role);
  const t = useDict();
  const m = useModules();
  const c = m.capacite;
  const n = useNombre();
  const [filtre, setFiltre] = useState<Filtre>("all");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Shelter | null>(null);
  const [ouvrir, setOuvrir] = useState(false);

  const canManage = role === "superadmin" || role === "admin";

  const capacity = shelters.reduce((s, x) => s + x.capacity, 0);
  const displaced = shelters.reduce((s, x) => s + x.occupants, 0);
  const satPct = capacity > 0 ? Math.round((100 * displaced) / capacity) : 0;
  const compte = useMemo(
    () => ({
      critical: shelters.filter((x) => x.supplies === "critical").length,
      low: shelters.filter((x) => x.supplies === "low").length,
      ok: shelters.filter((x) => x.supplies === "ok").length,
    }),
    [shelters],
  );
  const vus = useMemo(() => {
    const motif = q.trim().toLocaleLowerCase();
    return shelters.filter((x) => (filtre === "all" || x.supplies === filtre) && (!motif || `${x.nom} ${x.ville}`.toLocaleLowerCase().includes(motif)));
  }, [shelters, filtre, q]);

  const enLecture = !loaded && shelters.length === 0;
  const niveau: Record<SupplyStatus, string> = { critical: m.shelters.sup_critical, low: m.shelters.sup_low, ok: m.shelters.sup_ok };
  const options: SegmentedOption<Filtre>[] = [
    { value: "all", label: m.common.all, count: shelters.length },
    ...NIVEAUX.map((k) => ({ value: k, label: niveau[k], count: compte[k] })),
  ];

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={m.shelters.kpi_active} value={enLecture ? "—" : n(shelters.length)} icon={NAV_ICONS.shelters} tint="gray" />
        <StatTile
          label={t.ops_occupants}
          value={capacity > 0 ? n(displaced) : "—"}
          sub={capacity > 0 ? tpl(c.of_total, { t: n(capacity) }) : undefined}
          icon={KPI_ICONS.personnel}
          tint={capacity > 0 ? ETAT_TEINTE[etatSaturation(satPct)] : "gray"}
        />
        <StatTile label={c.shelters.kpi_free} value={capacity > 0 ? n(Math.max(0, capacity - displaced)) : "—"} icon={KPI_ICONS.beds} tint="gray" />
        <StatTile
          label={c.shelters.kpi_critical}
          value={enLecture ? "—" : n(compte.critical)}
          icon={UI_ICONS.alert}
          tint={compte.critical > 0 ? "danger" : "gray"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={options} value={filtre} onChange={setFiltre} label={c.shelters.filter} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full sm:ms-auto">
          <Recherche value={q} onChange={setQ} label={c.shelters.search} className="min-w-0 flex-1 sm:w-72 sm:flex-none" />
          <Compteur n={vus.length} total={shelters.length} />
          {canManage && (
            <button className="btn-primaire text-sm max-sm:w-full" onClick={() => setOuvrir(true)}>
              <Icon path={UI_ICONS.plus} size={15} />
              {t.ops_add_shelter}
            </button>
          )}
        </div>
      </div>

      {/* Titre de niveau 2, hors écran : les cartes portent des titres de niveau 3. */}
      <section aria-labelledby="liste-abris">
        <h2 id="liste-abris" className="sr-only">
          {t.nav_shelters}
        </h2>
        {enLecture ? (
          <Chargement />
        ) : vus.length === 0 ? (
          <EmptyState
            carte
            label={shelters.length === 0 ? (canManage ? tpl(c.shelters.empty_manage, { action: t.ops_add_shelter }) : c.shelters.empty) : m.common.none}
          />
        ) : (
          <ul className={GRILLE_CARTES}>
            {vus.map((s) => (
              <ShelterCard key={s.id} shelter={s} onOpen={() => setDetail(s)} />
            ))}
          </ul>
        )}
      </section>

      <ShelterDetailModal shelter={detail} onClose={() => setDetail(null)} />
      <AddShelterModal open={ouvrir} onClose={() => setOuvrir(false)} />
    </div>
  );
}
