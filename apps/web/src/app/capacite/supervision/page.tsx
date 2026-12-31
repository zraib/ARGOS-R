"use client";

// ============================================================================
// Supervision des responsabilités — vue du Super Administrateur
//
// Le superadmin n'a AUCUNE entité affectée : il n'a donc pas de « Ma
// responsabilité », mais doit pouvoir consulter le tableau de bord de chaque
// responsable. Cet écran liste les entités par nature et ouvre EXACTEMENT le
// même tableau de bord que celui du responsable concerné — aucune vue
// parallèle à maintenir.
//
// L'accès reste gouverné par l'API : le superadmin détient toutes les
// permissions, et le ScopeGuard ne cantonne que les rôles rattachés.
// ============================================================================

import { useCallback, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { freeBeds } from "@/lib/hospitals";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { Segmented } from "@/components/ui/Segmented";
import { UI_ICONS, NAV_ICONS } from "@/lib/icons";
import { isSuperAdmin } from "@/lib/roles";
import type { ResponsibilityKind } from "@/lib/roles";
import { isOnlineAs, responsibleOf } from "@/lib/responsibles";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { SupervisionProvider } from "@/components/responsibility/Shared";
import { HospitalDashboard } from "@/components/responsibility/HospitalViews";
import { FieldHospitalDashboard } from "@/components/responsibility/FieldHospitalViews";
import { UnitDashboard } from "@/components/responsibility/UnitViews";
import { ShelterDashboard, type Shelter } from "@/components/responsibility/ShelterViews";
import { MorgueDashboard, type MorgueSite } from "@/components/responsibility/MorgueViews";
import { EquipmentPark } from "@/components/responsibility/EquipmentViews";
import { StatTile } from "@/components/ui/StatTile";
import { nomAvecGrade } from "@/lib/data/users";

/** Entité supervisable, réduite à ce qu'il faut pour la lister. */
interface Entity {
  id: string;
  nom: string;
  sub: string;
}

const KIND_ICONS: Record<ResponsibilityKind, string> = {
  hospital: NAV_ICONS.hospitals,
  field_hospital: NAV_ICONS.triage,
  unit: NAV_ICONS.units,
  shelter: NAV_ICONS.shelters,
  morgue: NAV_ICONS.morgue,
  equipment: NAV_ICONS.res,
};

const KINDS: ResponsibilityKind[] = ["hospital", "field_hospital", "unit", "shelter", "morgue", "equipment"];

/** Entités muettes montrées d'emblée ; le reste se déplie à la demande. */
const LATE_SHOWN = 5;

export default function SupervisionPage() {
  const m = useModules();
  const t = useDict();
  const s = m.sante;
  const { n, pct } = useFormat();
  const role = useArgos((st) => st.role);
  const hospitals = useArgos((st) => st.hospitals);
  const fieldHosps = useArgos((st) => st.fieldHosps);
  const units = useArgos((st) => st.units);
  // Ce qui manque à l'état-major : les entités muettes, et qui les tient.
  const missing = useArgos((st) => st.sitrepMissing);
  const responsables = useArgos((st) => st.responsables);
  const online = useArgos((st) => st.rtOnline);

  const [kind, setKind] = useState<ResponsibilityKind>("hospital");
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [allLate, setAllLate] = useState(false);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [morgues, setMorgues] = useState<MorgueSite[]>([]);

  // Abris et sites mortuaires ne sont pas dans le store : chargés à la demande.
  const loadExtra = useCallback(async () => {
    const [sh, mo] = await Promise.all([api.getShelters(), api.getMorgues()]);
    setShelters((sh.data ?? []) as unknown as Shelter[]);
    setMorgues((mo.data ?? []) as unknown as MorgueSite[]);
  }, []);

  useEffect(() => {
    void loadExtra();
  }, [loadExtra]);

  const byKind = useMemo<Record<ResponsibilityKind, Entity[]>>(
    () => ({
      // Seuls les établissements militaires ont un responsable désigné.
      hospital: hospitals
        .filter((h) => (h.kind ?? "mil") === "mil")
        .map((h) => {
          const libres = freeBeds(h);
          return {
            id: h.id,
            nom: h.nom,
            sub: `${h.ville} · ${libres === null ? tpl(s.sv_beds_unreported, { t: n(h.lits) }) : tpl(s.sv_beds_free, { f: n(libres), t: n(h.lits) })}`,
          };
        }),
      // Ouverts seulement : un hôpital replié n'a plus de responsable en poste.
      field_hospital: fieldHosps.map((x) => ({
        id: x.id,
        nom: x.nom,
        sub: `${m.capacite.fieldHosp.kind[x.kind]} · ${tpl(s.sv_beds_free, { f: n(Math.max(0, x.cap - x.occ)), t: n(x.cap) })}`,
      })),
      unit: units.map((u) => ({ id: u.id, nom: u.nom, sub: `${u.ville} · ${tpl(s.sv_unit_line, { e: n(u.eff), r: pct(u.readiness) })}` })),
      shelter: shelters.map((x) => ({ id: x.id, nom: x.nom, sub: `${x.ville} · ${tpl(s.sv_shelter_line, { o: n(x.occupants), c: n(x.capacity) })}` })),
      morgue: morgues.map((x) => ({ id: x.id, nom: x.nom, sub: `${x.ville} · ${tpl(s.sv_morgue_line, { c: n(x.capacity) })}` })),
      // Un parc par unité détentrice.
      equipment: units.map((u) => ({ id: u.id, nom: `${m.resp.e_park} — ${u.nom}`, sub: u.ville })),
    }),
    [hospitals, fieldHosps, units, shelters, morgues, m, s, n, pct],
  );

  // Le serveur signale toute entité muette, y compris celles qui n'ont pas de
  // responsable désigné (hôpitaux civils) : on ne retient que celles suivies
  // ici, sinon le compte des retards dépasse celui des entités.
  const late = useMemo(
    () => missing.filter((x) => byKind[x.entityKind].some((e) => e.id === x.entityId)),
    [missing, byKind],
  );
  const lateOf = (k: ResponsibilityKind, id: string) => late.find((x) => x.entityKind === k && x.entityId === id);

  // Les entités muettes d'abord : c'est elles que le superviseur vient chercher.
  const entities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = byKind[kind].filter((e) => !q || e.nom.toLowerCase().includes(q) || e.sub.toLowerCase().includes(q));
    const rank = (e: Entity) => (late.some((x) => x.entityKind === kind && x.entityId === e.id) ? 0 : 1);
    return [...list].sort((a, b) => rank(a) - rank(b));
  }, [byKind, kind, query, late]);

  // Défense en profondeur : l'API refuse déjà ce que ce rôle ne peut pas lire.
  if (!isSuperAdmin(role)) {
    return (
      // `dvh` et carte fluide : à 375 px, une largeur figée déborderait.
      <section className="flex min-h-[60dvh] items-center justify-center">
        <div className="carte flex w-full max-w-[420px] flex-col items-center gap-3 p-6 text-center sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-3 text-fg-2">
            <Icon path={UI_ICONS.shield} size={22} />
          </span>
          <h2 className="text-base font-semibold text-fg">{m.sup.title}</h2>
          <p className="text-sm leading-relaxed text-fg-2">{m.settings.reserved}</p>
        </div>
      </section>
    );
  }

  // --- entité ouverte : on rend le tableau de bord DU responsable ----------
  if (selected) {
    return (
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setSelected(null)} className="btn-discret cible-tactile -ms-2 text-[13px]">
            {/* La flèche de retour suit le sens de lecture (RTL en arabe). */}
            <Icon path={UI_ICONS.arrowLeft} size={15} strokeWidth={2} className="rtl:rotate-180" />
            {m.sup.back}
          </button>
          <span className="ms-auto">
            <Pill tone="gray" label={m.users.responsibility[kind]} />
          </span>
        </div>
        <SupervisionProvider value={true}>
          <Selected kind={kind} id={selected} />
        </SupervisionProvider>
      </section>
    );
  }

  // --- liste des entités par nature ---------------------------------------
  const holders = responsables.filter((r) => r.kind !== "incident");
  const holdersOnline = holders.filter((r) => isOnlineAs(online, r.matricule, r.role)).length;
  // Le parc n'est pas une entité de plus : c'est celui d'une unité déjà comptée.
  const total = byKind.hospital.length + byKind.field_hospital.length + byKind.unit.length + byKind.shelter.length + byKind.morgue.length;
  const lateness = (overdueMin: number, never: boolean) => (never ? t.sit_never : tpl(s.sv_late_by, { h: Math.max(1, Math.round(overdueMin / 60)) }));

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={s.sv_entities} value={n(total)} icon={UI_ICONS.shield} tint="gray" />
        <StatTile label={s.sv_late} value={n(late.length)} sub={tpl(s.rs_of_total, { t: n(total) })} icon={UI_ICONS.alert} tint={late.length > 0 ? "danger" : "green"} />
        <StatTile label={s.sv_holders} value={n(holders.length)} icon={UI_ICONS.users} tint="gray" />
        <StatTile label={s.sv_online} value={n(holdersOnline)} sub={tpl(s.rs_of_total, { t: n(holders.length) })} icon={UI_ICONS.activity} tint={holdersOnline > 0 ? "green" : "gray"} />
      </div>

      {/* Les entités muettes, toutes natures confondues : un silence est un
          signal, et il se traite avant de parcourir les listes. La liste prend
          sa hauteur dans la page — les premières d'emblée, le reste à la
          demande — plutôt que de défiler dans un cadre qui défile déjà. */}
      {late.length > 0 && (
        <Panel title={t.sit_missing_title} actions={<Pill tone="red" label={n(late.length)} />} flush>
          {/* Le bas du panneau est arrondi : le survol d'une ligne n'en déborde pas. */}
          <div className="overflow-hidden rounded-b-card">
            <ul id="supervision-retards" className="divide-y divide-line">
              {(allLate ? late : late.slice(0, LATE_SHOWN)).map((x) => {
                const never = x.lastAt === null || x.overdueMin < 0;
                return (
                  <li key={`${x.entityKind}-${x.entityId}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setKind(x.entityKind);
                        setSelected(x.entityId);
                      }}
                      // Contour de focus vers l'intérieur : le panneau rogne ce qui dépasse.
                      className="cible-tactile flex w-full items-center gap-3 px-4 py-2.5 text-start transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2"
                    >
                      <Icon path={KIND_ICONS[x.entityKind]} size={16} className="shrink-0 text-fg-3" />
                      <span className="min-w-0 flex-1">
                        <span dir="auto" className="block truncate text-[13px] font-medium text-fg [text-align:match-parent]">{x.nom}</span>
                        <span className="block truncate text-xs text-fg-3">
                          {m.users.responsibility[x.entityKind]}
                          {/* Au téléphone, le retard passe sous le nom : à droite, il le tronquait. */}
                          <span className="font-semibold text-red-700 dark:text-danger-400 sm:hidden"> · {lateness(x.overdueMin, never)}</span>
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-red-700 dark:text-danger-400 max-sm:hidden">{lateness(x.overdueMin, never)}</span>
                      <Icon path={UI_ICONS.chevronRight} size={14} className="shrink-0 text-fg-3 rtl:rotate-180" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {late.length > LATE_SHOWN && (
              <button
                type="button"
                aria-expanded={allLate}
                aria-controls="supervision-retards"
                onClick={() => setAllLate((v) => !v)}
                className="cible-tactile flex w-full items-center justify-center gap-1.5 border-t border-line px-4 py-2.5 text-[13px] font-medium text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg focus-visible:-outline-offset-2"
              >
                {allLate ? s.sv_show_less : tpl(s.sv_show_all, { n: n(late.length) })}
                <Icon path={UI_ICONS.chevronDown} size={14} className={allLate ? "rotate-180" : ""} />
              </button>
            )}
          </div>
        </Panel>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented<ResponsibilityKind>
          label={s.sv_kind_label}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setSelected(null);
          }}
          options={KINDS.map((k) => ({ value: k, label: m.users.responsibility[k], count: byKind[k].length }))}
        />
        <div className="relative ms-auto max-sm:w-full sm:w-[280px]">
          <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input
            type="search"
            className="input-champ ps-9 text-base md:text-sm"
            placeholder={s.sv_search}
            aria-label={s.sv_search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {entities.length === 0 ? (
        <EmptyState carte label={query.trim() ? s.sv_none_match : m.sup.empty} />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {entities.map((e) => {
            const late = lateOf(kind, e.id);
            const holder = responsibleOf(responsables, kind, e.id);
            const en = !!holder && isOnlineAs(online, holder.matricule, holder.role);
            return (
              <li key={e.id} className="carte relative flex items-start gap-3 p-4 transition-[border-color,box-shadow] duration-150 focus-within:border-sec/50 hover:border-sec/50 hover:shadow-raised">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sec/10 text-sec">
                  <Icon path={KIND_ICONS[kind]} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-sm font-semibold leading-snug text-fg">
                    {/* Le titre porte l'action et couvre la carte : une seule cible. */}
                    <button
                      type="button"
                      onClick={() => setSelected(e.id)}
                      className="text-start outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]"
                    >
                      <span dir="auto">{e.nom}</span>
                    </button>
                  </h2>
                  <p className="mt-0.5 truncate text-xs text-fg-2">{e.sub}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    {holder ? (
                      // L'état se lit au point ET au mot : jamais à la couleur seule.
                      <span className="flex min-w-0 items-center gap-1.5 text-fg-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${en ? "bg-emerald-500" : "bg-fg-3"}`} aria-hidden="true" />
                        <span dir="auto" className="truncate">{nomAvecGrade(holder)}</span>
                        <span className={`shrink-0 ${en ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-fg-3"}`}>· {en ? t.cm_online : t.cm_offline}</span>
                      </span>
                    ) : (
                      <span className="text-fg-3">{s.sv_no_holder}</span>
                    )}
                    {late && <Pill tone="red" label={s.sv_late_pill} />}
                  </p>
                </div>
                {/* Le chevron d'ouverture suit le sens de lecture (RTL en arabe). */}
                <Icon path={UI_ICONS.chevronRight} size={15} className="mt-1 shrink-0 text-fg-3 rtl:rotate-180" />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Rend le tableau de bord de la nature choisie — le MÊME que le responsable. */
function Selected({ kind, id }: { kind: ResponsibilityKind; id: string }) {
  switch (kind) {
    case "hospital": return <HospitalDashboard hid={id} />;
    case "field_hospital": return <FieldHospitalDashboard fid={id} />;
    case "unit": return <UnitDashboard uid={id} />;
    case "shelter": return <ShelterDashboard sid={id} />;
    case "morgue": return <MorgueDashboard mid={id} />;
    case "equipment": return <EquipmentPark unitId={id} />;
  }
}
