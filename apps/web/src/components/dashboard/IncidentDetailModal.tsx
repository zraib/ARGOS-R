// ============================================================================
// Fiche d'un incident, ouverte depuis la situation nationale (une ligne de la
// liste, un des bilans les plus lourds). Elle montre :
//   · l'en-tête : type, gravité, statut, région, heure
//   · le bilan humain, lu selon la nature de l'incident
//   · la localisation et les intervenants rattachés
//   · les sous-incidents (aléas secondaires)
// et mène à la carte (centrée sur l'incident) ou au tableau de bord de
// l'opération.
// ============================================================================

"use client";

import { useMemo } from "react";
import Link from "next/link";
import { hospId } from "@/lib/hospitals";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Icon as IcoUI } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useDict, useModules } from "@/lib/store";
import { sevBadge, stBadge, subTypeLabel, typeIcon, typeLabel } from "@/lib/helpers";
import { casualtyKind, formatIncidentTime } from "@/lib/derive";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { Incident, Lang, SubIncident } from "@/lib/types";
import { HREF, incidentHref } from "@/lib/nav";

function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const SUBHEAD = "text-[11px] font-semibold uppercase tracking-wider text-fg-3";
const CHIP = "rounded-md bg-surface-3 px-2 py-0.5 text-xs font-medium text-fg";

interface Props {
  open: boolean;
  incident: Incident | null;
  onClose: () => void;
}

export function IncidentDetailModal({ open, incident, onClose }: Props) {
  const router = useRouter();
  const t = useDict();
  const m = useModules();
  const bl = m.operations.blocks;
  const { n } = useFormat();
  const lang = useArgos((s) => s.lang);
  const incidentTypes = useArgos((s) => s.incidentTypes) ?? [];
  const subCatalog = useArgos((s) => s.subCatalog);
  const units = useArgos((s) => s.units) ?? [];
  const hospitals = useArgos((s) => s.hospitals) ?? [];
  const fieldHosps = useArgos((s) => s.fieldHosps) ?? [];
  const setIncidentFocus = useArgos((s) => s.focusIncident);

  const typeName = useMemo(
    () => (incident ? typeLabel(incident.type, incidentTypes, lang as Lang) : ""),
    [incident, incidentTypes, lang],
  );
  const typeIconPath = useMemo(
    () => (incident ? typeIcon(incident.type, incidentTypes) : UI_ICONS.alert),
    [incident, incidentTypes],
  );

  if (!incident) return null;

  const dead = incident.casualties?.dead ?? 0;
  const missing = incident.casualties?.missing ?? 0;
  const injuredRaw = incident.casualties?.injured ?? 0;
  const kind = casualtyKind(incident.type); // trauma | epidemic | hazmat

  // — Alias sémantiques (même logique que aggregateCasualties)
  // Règle : un nombre saisi "injured" sur un formulaire CBRN/NRBC/ÉPIDÉMIE
  // correspond sémantiquement pas à des "blessés" mais contaminés/infectés.
  // → S'il y a un champ explicite, on le prend. Sinon alias injured→sémantique
  const infectedExplicit = incident.casualties?.infected ?? 0;
  const contaminatedExplicit = incident.casualties?.contaminated ?? 0;

  let infected = infectedExplicit;
  let contaminated = contaminatedExplicit;
  // Les « exposés » ne sont pas saisis : ils se lisent depuis les blessés d'un incident NRBC.
  let exposed = 0;

  if (kind === "epidemic" && infected === 0 && injuredRaw > 0) {
    infected = injuredRaw;
  }
  if (kind === "hazmat") {
    if (contaminated === 0 && injuredRaw > 0) contaminated = injuredRaw;
    if (exposed === 0 && contaminated === 0 && injuredRaw > 0) exposed = injuredRaw;
  }

  // Victime sémantiquement "primaire" pour Total affiché & affichage KPI #2
  const semanticVictim =
    kind === "epidemic"
      ? infected
      : kind === "hazmat"
        ? contaminated > 0
          ? contaminated
          : exposed
        : injuredRaw;

  // — Liste des chiffres du bilan (ordre Décès → primaire → autres > 0 puis Disparus)
  type KpiLine = { label: string; value: number; dead?: boolean };
  const kpis: KpiLine[] = [];
  const pushKpi = (label: string, value: number, dead = false) => kpis.push({ label, value, dead });
  pushKpi(m.wizard.dead, dead, true);

  if (kind === "epidemic") {
    if (infected > 0) pushKpi(m.wizard.infected, infected);
    if (injuredRaw > 0 && injuredRaw !== infected) pushKpi(m.wizard.injured, injuredRaw);
  } else if (kind === "hazmat") {
    if (contaminated > 0) pushKpi(m.wizard.contaminated, contaminated);
    if (exposed > 0 && exposed !== contaminated) pushKpi(m.operations.toll.exposed, exposed);
    if (injuredRaw > 0 && injuredRaw !== contaminated && injuredRaw !== exposed) pushKpi(m.wizard.injured, injuredRaw);
  } else {
    if (injuredRaw > 0) pushKpi(m.wizard.injured, injuredRaw);
  }

  if (missing > 0) pushKpi(m.wizard.missing, missing);
  if (kpis.length < 4) pushKpi(m.operations.toll.total, dead + semanticVictim + missing);
  // Quatre chiffres au plus dans la grille ; au-delà, le total et le reste
  // passent sur une ligne de complément.
  const finalKpis = kpis.slice(0, 4);
  const totalValue = dead + semanticVictim + missing;
  const sev = sevBadge(incident.sev, t);
  const st = stBadge(incident.st, t);

  const subs = incident.subIncidents ?? [];
  const attachedUnits = (incident.responders?.units ?? [])
    .map((id) => (units ?? []).find((u) => u.id === id))
    .filter(Boolean) as NonNullable<(typeof units)[number]>[];
  const attachedHosps = (incident.responders?.hospitals ?? [])
    .map(
      (id) =>
        (hospitals ?? []).find((h) => h.id === id) ??
        (fieldHosps ?? []).find((h) => h.hid === id),
    )
    .filter(Boolean) as Array<NonNullable<(typeof hospitals)[number]> | NonNullable<(typeof fieldHosps)[number]>>;

  return (
    <Modal open={open} onClose={onClose} size="xl" title={`${incident.id} — ${incident.titre}`}>
      <div className="flex flex-col gap-4 text-sm text-fg">
        {/* ==== En-tête : nature, gravité, statut, lieu — et où aller ensuite ==== */}
        <div className="flex flex-wrap items-start gap-3 border-b border-line pb-4">
          <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", incident.sev === "high" ? "bg-danger-500/15 text-red-700 dark:text-danger-400" : "bg-surface-3 text-fg-2")}>
            <IcoUI path={typeIconPath} size={20} />
          </span>
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-fg-2">{typeName}</span>
              <Badge type={sev.type} label={sev.label} />
              <Badge type={st.type} label={st.label} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-2">
              <span className="inline-flex items-center gap-1">
                <IcoUI path={UI_ICONS.map} size={12} className="text-fg-3" />
                <bdi>{incident.region}</bdi>
              </span>
              <span className="inline-flex items-center gap-1">
                <IcoUI path={UI_ICONS.clock} size={12} className="text-fg-3" />
                {formatIncidentTime(incident)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIncidentFocus({ ...incident });
                onClose();
                router.push(HREF.map);
              }}
              className="btn-secondaire cible-tactile text-xs"
            >
              <IcoUI path={UI_ICONS.map} size={14} />
              {m.operations.incident.open_map}
            </button>
            <Link href={incidentHref(incident.id)} className="btn-primaire cible-tactile text-xs">
              <IcoUI path={NAV_ICONS.dashboard} size={14} />
              {t.idash_open}
            </Link>
          </div>
        </div>

        {/* ==== Bilan humain : quatre chiffres au plus ==== */}
        <section>
          <h3 className={cn(SUBHEAD, "mb-1.5")}>{t.wz_casualties}</h3>
          <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {finalKpis.map((k, idx) => (
              <Kpi key={`${k.label}-${idx}`} label={k.label} value={n(k.value)} strong={k.dead && k.value > 0} />
            ))}
          </dl>
          {/* Complément si plus de quatre dimensions : le total, puis le reste. */}
          {kpis.length > 4 && (
            <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-surface-2 px-3 py-2 text-xs">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-fg-2">{bl.toll_total}</dt>
                <dd className="text-sm font-semibold tabular-nums text-fg">{n(totalValue)}</dd>
              </div>
              {kpis.slice(4).map((k, idx) => (
                <div key={`${k.label}-extra-${idx}`} className="flex items-baseline gap-1.5">
                  <dt className="text-fg-2">{k.label}</dt>
                  <dd className="font-semibold tabular-nums text-fg">{n(k.value)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {/* ==== Deux colonnes : localisation | intervenants ==== */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Bloc title={t.wz2}>
            <dl>
              <Row label={t.col_region} value={incident.region} />
              <Row label={bl.address} value={incident.adresse || bl.address_none} />
              {/* Coordonnées : des chiffres tabulaires, sans chasse fixe — leurs libellés s'écrivent en lettres arabes dans cette langue. */}
              <Row label={t.f_coords} value={tpl(bl.lnglat, { lng: incident.ll[0].toFixed(4), lat: incident.ll[1].toFixed(4) })} />
              <Row label={bl.schema_pos} value={tpl(bl.xy, { x: incident.x.toFixed(1), y: incident.y.toFixed(1) })} />
            </dl>
          </Bloc>
          <Bloc title={bl.responders}>
            <dl>
              <Row label={t.idash_units} value={n(attachedUnits.length)} mono />
            </dl>
            {attachedUnits.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {attachedUnits.map((u) => (
                  <li key={u.id} dir="auto" className={CHIP}>
                    {u.nom} <span className="text-fg-2">· {u.ville}</span>
                  </li>
                ))}
              </ul>
            )}
            <dl>
              <Row label={t.idash_hospitals} value={n(attachedHosps.length)} mono />
            </dl>
            {attachedHosps.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {attachedHosps.map((h) => (
                  <li key={hospId(h)} dir="auto" className={CHIP}>
                    {h.nom}
                    {"ville" in h && h.ville ? <span className="text-fg-2"> · {h.ville}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </Bloc>
        </div>

        {/* ==== Sous-incidents ==== */}
        <Bloc title={subs.length > 0 ? tpl(m.operations.mosaic.subs, { n: subs.length }) : t.si_title} subtitle={bl.sub_hint}>
          {subs.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {subs.map((s) => (
                <SubIncidentRow key={s.id} sub={s} name={subTypeLabel(s.type, subCatalog.types, lang as Lang)} />
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fg-3">{t.si_none}</p>
          )}
        </Bloc>
      </div>
    </Modal>
  );
}

function Bloc({
  title, subtitle, children,
}: {
  title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className={SUBHEAD}>{title}</h3>
        {subtitle && <span className="text-xs text-fg-3">{subtitle}</span>}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function Row({
  label, value, mono,
}: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 last:border-b-0">
      <dt className="shrink-0 text-xs text-fg-2">{label}</dt>
      {/* Une valeur saisie (région, adresse) se pose dans son propre sens d'écriture, calée du côté de fin de ligne. */}
      <dd dir="auto" className={cn("min-w-0 break-words text-[13px] font-medium tabular-nums text-fg text-right rtl:text-left", mono && "font-mono")}>{value}</dd>
    </div>
  );
}

/** Un chiffre du bilan. Seuls les décès portent le rouge : c'est le seul état de la rangée. */
function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse rounded-lg bg-surface-2 px-3 py-2">
      <dt className="truncate text-xs text-fg-2">{label}</dt>
      <dd className={cn("text-xl font-semibold leading-tight tabular-nums", strong ? "text-red-700 dark:text-danger-400" : "text-fg")}>{value}</dd>
    </div>
  );
}

function SubIncidentRow({ sub, name }: { sub: SubIncident; name: string }) {
  const t = useDict();
  const bl = useModules().operations.blocks;
  const sev = sevBadge(sub.sev, t);
  return (
    <li className="flex items-start gap-2.5 rounded-lg bg-surface-2 px-2.5 py-2">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-fg-2">
        <IcoUI path={UI_ICONS.branch} size={12} strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-medium text-fg">{name}</span>
          <Badge type={sev.type} label={sev.label} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-2">
          <span className="inline-flex items-center gap-1">
            <IcoUI path={UI_ICONS.clock} size={11} className="text-fg-3" />
            {formatIncidentTime(sub)}
          </span>
          {sub.note && <span dir="auto" className="min-w-0 break-words">{sub.note}</span>}
          {sub.ll && <span className="tabular-nums text-fg-3">{tpl(bl.lnglat, { lng: sub.ll[0].toFixed(3), lat: sub.ll[1].toFixed(3) })}</span>}
          {sub.casualties && (
            <span className="tabular-nums">
              {tpl(bl.sub_toll, { dead: sub.casualties.dead, injured: sub.casualties.injured, missing: sub.casualties.missing })}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}
