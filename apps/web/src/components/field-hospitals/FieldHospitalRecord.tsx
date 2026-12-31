"use client";

// ============================================================================
// IRIS — la fiche d'un hôpital de campagne, en pleine page (ADR 0043)
//
// La même forme que la fiche d'un établissement : à gauche qui il est et où il
// en est, à droite ses volets. Ce qui lui est propre : l'occupation, déclarée
// d'un geste et datée même inchangée ; ce qu'on y soigne, qui dit au PC quels
// blessés lui adresser ; son état, de la montée en puissance au repli.
// ============================================================================

import { useEffect, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { hospitalHref } from "@/lib/hospitals";
import { sideOfHospital } from "@/lib/sides";
import { POSTE_TABS, arrivalTodos, bodyTodos, entryTodos, fieldTodos } from "@/lib/poste";
import { stockTodos } from "@/lib/stock";
import { boardOf } from "@/lib/triage";
import { useCan } from "@/lib/usePermissions";
import { loadOfOccupancy } from "@/lib/soins";
import { fieldFree, fieldOccupancy } from "@/lib/field-hospitals";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/EmptyState";
import { ArcGauge, ChipList, coordsLabel, Dossier, DossierIdentity, FactList, Insignia, ServedOperation, Stepper } from "@/components/console";
import { ResponsibleCard } from "@/components/responsibility/ResponsibleCard";
import { MembersPanel, VehiclesPanel } from "@/components/roster/RosterPanels";
import { EngagementsPanel, useHolderEngagements } from "@/components/entites/EngagementsPanel";
import { HolderRosterScope } from "@/components/soins/HolderRosterScope";
import { StaffingSummary } from "@/components/soins/StaffingSummary";
import { FleetSummary } from "@/components/soins/FleetSummary";
import { useCanReadRoster } from "@/components/soins/rights";
import { HOSPITAL_KIND_ICONS, LOAD_SIGNAL } from "@/components/soins/hospinetConsole";
import { RecordTabs } from "@/components/poste/RecordTabs";
import { Arrivals, pendingArrivals, useArrivals } from "@/components/triage/Arrivals";
import { TriageDesk } from "@/components/triage/TriageDesk";
import { FieldHistory } from "@/components/field-hospitals/FieldParts";
import { EditFieldModal, FIELD_SIGNAL, RemoveFieldModal } from "@/components/field-hospitals/EditFieldModal";
import { StockPanel } from "@/components/field-hospitals/StockPanel";
import { useFieldStock } from "@/components/field-hospitals/useFieldStock";
import { useFieldGesture, useFieldRecord, type FieldRecordView } from "@/components/field-hospitals/useFieldRecord";
import { PlaceBodies, usePlaceDeaths } from "@/components/morgue/PlaceBodies";
import { ScreenLink } from "@/components/ui/ScreenLink";

export function FieldHospitalRecord({ id, onBack }: { id: string; onBack?: () => void }) {
  const p = useModules().poste;
  const { record, absent, reload } = useFieldRecord(id);
  if (absent) return <EmptyState carte label={p.fh.missing} />;
  if (!record) return <div className="carte h-64 animate-pulse" aria-hidden />;
  return <Loaded record={record} reload={reload} onBack={onBack} />;
}

function Loaded({ record, reload, onBack }: { record: FieldRecordView; reload: () => Promise<void>; onBack?: () => void }) {
  const t = useDict();
  const m = useModules();
  const f = m.capacite.fieldHosp;
  const net = m.soins.net;
  const p = m.poste.fh;
  const { n, pct, dayTime } = useFormat();
  const h = record.field;
  const cat = net.kinds[h.kind];
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const members = useArgos((s) => s.holderMembers);
  const morgues = useArgos((s) => s.morgues);
  const vehicles = useArgos((s) => s.holderVehicles);
  const reads = useCanReadRoster("field_hospital", h.id);
  const engagements = useHolderEngagements("field_hospital", h.id);
  const mine = (v: { holderKind: string; holderId: string } | null) => !!v && v.holderKind === "field_hospital" && v.holderId === h.id;

  // Les blessés : ceux qu'on lui envoie, ceux qu'il trie à son entrée (ADR 0048).
  const canReadTriage = useCan("triage:view");
  const loadTriage = useArgos((s) => s.loadTriage);
  const board = useArgos((s) => s.triageBoard);
  const arrivals = useArrivals("field_hospital", h.id);
  useEffect(() => {
    if (canReadTriage) void loadTriage();
  }, [h.id, canReadTriage, loadTriage]);
  const place = { kind: "field_hospital", id: h.id } as const;
  const entry = board ? boardOf(board, place) : null;
  const waiting = entry?.victims.filter((v) => v.stage === "site" && v.color !== "black").length ?? 0;

  // Ses morts : ceux qui attendent une morgue, ceux qui sont partis (ADR 0070).
  const deaths = usePlaceDeaths(place);
  const corps = deaths.waiting.length + deaths.leaving.length;

  // Ce qu'il a, ce qui lui manque, ce qu'il a demandé (ADR 0056).
  const st = m.stock;
  const desk = useFieldStock(h.id);
  const requests = useArgos((s) => s.myRequests)?.requests ?? [];

  const ouvert = h.statut !== "closed";
  const taux = fieldOccupancy(h);
  const signal = ouvert ? LOAD_SIGNAL[loadOfOccupancy(taux)] : "idle";
  const free = fieldFree(h);

  return (
    <>
      <Dossier
        back={onBack && { label: tpl(m.console.back_to, { name: t.nav_hosp }), onClick: onBack }}
        trail={<bdi dir="ltr">{cat.code} · {h.id}</bdi>}
        actions={
          record.canEdit || record.canRemove ? (
            <>
              {record.canEdit && (
                <button type="button" className="btn-secondaire text-sm max-lg:min-h-[44px]" onClick={() => setOpen("edit")}>
                  <Icon path={UI_ICONS.edit} size={14} />
                  {p.edit}
                </button>
              )}
              {onBack && record.canRemove && (
                <button type="button" className="btn-discret text-sm text-red-700 dark:text-danger-400 max-lg:min-h-[44px]" onClick={() => setOpen("remove")}>
                  <Icon path={UI_ICONS.trash} size={14} />
                  {f.remove}
                </button>
              )}
            </>
          ) : undefined
        }
        identity={
          <DossierIdentity
            insignia={<Insignia size="lg" code={cat.code} icon={HOSPITAL_KIND_ICONS[h.kind]} title={cat.name} />}
            code={h.id}
            title={h.nom}
            place={h.hid ? <bdi>{tpl(f.attached_to, { nom: record.hospitalName || h.hid })}</bdi> : f.standalone}
            side={sideOfHospital(h)}
            status={{ label: f.status[h.statut], signal: FIELD_SIGNAL[h.statut] }}
            gauge={
              <ArcGauge
                value={ouvert && h.cap > 0 ? taux : null}
                signal={signal}
                label={net.gauge}
                display={ouvert && h.cap > 0 ? pct(taux) : undefined}
                sub={tpl(net.gauge_sub, { occ: n(h.occ), beds: n(h.cap) })}
              />
            }
          >
            <FactList
              facts={[
                { label: net.f_beds, value: n(h.cap) },
                { label: net.f_free, value: ouvert ? n(free) : "—", signal: ouvert && free === 0 ? "crit" : undefined },
                ...(h.reserved > 0 ? [{ label: net.f_reserved, value: n(h.reserved), signal: "info" as const }] : []),
                ...(ouvert && desk.stock && desk.stock.items.length > 0 ? [{ label: st.fact, value: h.short > 0 ? tpl(st.fact_short, { n: n(h.short) }) : st.fact_ok, signal: h.short > 0 ? ("warn" as const) : undefined }] : []),
                {
                  label: p.parent,
                  value: h.hid ? (
                    <ScreenLink text="block truncate" href={hospitalHref(h.hid)} className="block truncate text-sec underline-offset-2 hover:underline">
                      <bdi>{record.hospitalName || h.hid}</bdi>
                    </ScreenLink>
                  ) : (
                    f.standalone
                  ),
                },
                { label: m.console.shelter_op.label, value: <ServedOperation of={h} />, signal: h.incidentId || h.incidentElsewhere ? undefined : "idle" },
                { label: p.since, value: dayTime(h.deployedAt) },
                ...(h.closedAt ? [{ label: f.status.closed, value: dayTime(h.closedAt) }] : []),
                { label: m.console.morgues.fact_position, value: <span dir="ltr">{coordsLabel(h.ll)}</span> },
              ]}
            />
            <ResponsibleCard kind="field_hospital" entityId={h.id} entityName={h.nom} mayDesignate={record.canEdit} />
          </DossierIdentity>
        }
      >
        <RecordTabs
          name={h.nom}
          label={m.entites.record_tabs}
          first="sit"
          onEdit={() => setOpen("edit")}
          served={h.incidentId ? [h.incidentId] : []}
          todos={[...arrivalTodos(arrivals), ...entryTodos(entry?.victims ?? []), ...bodyTodos(deaths), ...fieldTodos(h, Date.now()), ...stockTodos(desk.stock, requests)]}
          tabs={[
            {
              value: "sit",
              label: p.tab_situation,
              content: () => (
                <>
                  <div className="grid items-start gap-4 xl:grid-cols-2">
                    {ouvert && <Occupancy record={record} reload={reload} />}
                    <Care record={record} />
                  </div>
                  <section className="carte p-4" aria-label={p.history}>
                    <h3 className="mb-3 text-[13px] font-semibold text-fg">{p.history}</h3>
                    <FieldHistory card={h} />
                  </section>
                </>
              ),
            },
            {
              value: POSTE_TABS.arrivals,
              label: m.evacuation.tab_arrivals,
              count: pendingArrivals(arrivals),
              show: canReadTriage && ouvert,
              content: () => <Arrivals kind="field_hospital" id={h.id} free={free} reserved={h.reserved} />,
            },
            {
              value: POSTE_TABS.entry,
              label: m.evacuation.tab_entry,
              count: waiting || undefined,
              show: canReadTriage && ouvert,
              content: () => (board ? <TriageDesk board={board} place={place} /> : <EmptyState carte label={m.conduite.triage.loading} />),
            },
            {
              value: POSTE_TABS.stock,
              label: st.tab,
              count: h.short || undefined,
              show: ouvert || (desk.stock?.items.length ?? 0) > 0,
              content: () => <StockPanel desk={desk} name={h.nom} parent={record.hospitalName} served={h.incidentId ? [h.incidentId] : []} />,
            },
            {
              value: "morgue",
              label: m.deces.tab,
              count: corps || undefined,
              show: morgues.length > 0 && (ouvert || corps > 0),
              content: () => (
                <PlaceBodies place={{ ...place, nom: h.nom }} deaths={deaths} canDeclare={h.canKeep && ouvert} ll={h.ll} hospitalId={h.hid || undefined} incidentId={h.incidentId} onChanged={() => void reload()} />
              ),
            },
            {
              value: "pers",
              label: m.soins.tab_staff,
              count: mine(members) ? members!.members.length : undefined,
              show: reads,
              content: () => (
                <>
                  <div className="carte p-4">
                    <StaffingSummary kind="field_hospital" />
                  </div>
                  <MembersPanel />
                </>
              ),
            },
            {
              value: "veh",
              label: m.soins.tab_vehicles,
              count: mine(vehicles) ? vehicles!.vehicles.length : undefined,
              show: reads,
              content: () => (
                <>
                  <div className="carte p-4">
                    <FleetSummary />
                  </div>
                  <VehiclesPanel />
                </>
              ),
            },
            {
              value: "eng",
              label: m.soins.tab_engagements,
              count: engagements.loading ? undefined : engagements.rows.length,
              show: reads,
              content: () => <EngagementsPanel kind="field_hospital" id={h.id} />,
            },
          ]}
        />
      </Dossier>
      {reads && <HolderRosterScope kind="field_hospital" id={h.id} />}
      {open === "edit" && <EditFieldModal record={record} onClose={() => setOpen(null)} onSaved={reload} />}
      {open === "remove" && onBack && <RemoveFieldModal record={record} onClose={() => setOpen(null)} onRemoved={onBack} />}
    </>
  );
}

/** Compter, corriger, déclarer. Une occupation inchangée se redéclare : c'est sa date qui compte. */
function Occupancy({ record, reload }: { record: FieldRecordView; reload: () => Promise<void> }) {
  const m = useModules();
  const f = m.capacite.fieldHosp;
  const p = m.poste.fh;
  const { n, dayTime } = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const { busy, error, setError, save } = useFieldGesture(record, reload);
  const h = record.field;
  const [occ, setOcc] = useState(h.occ);
  // Une déclaration arrivée d'un autre poste remplace la saisie.
  useEffect(() => setOcc(h.occ), [h.occ, h.reportedAt]);
  const free = Math.max(0, h.cap - occ - h.reserved);

  return (
    <section className="carte flex flex-col gap-4 p-4" aria-labelledby="hc-occupation">
      <div>
        <h3 id="hc-occupation" className="text-[13px] font-semibold text-fg">{p.occ_title}</h3>
        <p dir="auto" className="mt-0.5 text-xs text-fg-3 [text-align:match-parent]">{tpl(f.reported, { name: h.reportedByName || "—", when: dayTime(h.reportedAt) })}</p>
      </div>
      {h.canKeep ? (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ occ }).then((ok) => ok && showToast(tpl(f.reported_toast, { nom: h.nom, n: n(occ) })));
          }}
        >
          <Stepper label={f.f_occ} value={occ} max={h.cap} onChange={(v) => { setOcc(v); setError(null); }} />
          <p className="flex items-baseline justify-between text-[13px] text-fg-2">
            {p.occ_free}
            <span className={`text-lg font-semibold tabular-nums ${free === 0 ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{n(free)}</span>
          </p>
          {error && <p role="alert" className="text-xs font-medium text-red-700 dark:text-danger-400">{error}</p>}
          <button type="submit" className="btn-primaire cible-tactile w-full justify-center text-sm" disabled={busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {p.occ_save}
          </button>
          <p className="text-xs text-fg-3">{occ === h.occ ? p.occ_same : p.occ_hint}</p>
        </form>
      ) : (
        <>
          <p className="text-[13px] text-fg-2">{tpl(f.patients, { occ: n(h.occ), cap: n(h.cap) })}</p>
          {record.canEdit && <p className="text-xs leading-snug text-fg-3">{m.evacuation.field_kept}</p>}
        </>
      )}
    </section>
  );
}

function Care({ record }: { record: FieldRecordView }) {
  const m = useModules();
  const care = m.console.care;
  const h = record.field;
  return (
    <section className="carte flex flex-col gap-3 p-4" aria-labelledby="hc-soins">
      <h3 id="hc-soins" className="text-[13px] font-semibold text-fg">{m.poste.fh.care_title}</h3>
      <ChipList items={h.specialties.map((x) => care.items[x])} empty={care.none} />
      {h.note && (
        <div>
          <p className="surtitre">{m.poste.fh.note}</p>
          <p dir="auto" className="mt-1 text-[13px] leading-relaxed text-fg-2 [text-align:match-parent]">{h.note}</p>
        </div>
      )}
    </section>
  );
}
