"use client";

// ============================================================================
// IRIS — modifier un abri depuis sa fiche
//
// La fenêtre commune (`ComposerModal`) : le type et les places, les personnes
// hébergées, l'encadrement et le ravitaillement, l'opération servie. Le type
// change ici : une école qui reçoit des tentes devient hybride et garde ses
// places (ADR 0054). Quand un plan est composé, c'est lui qui donne le type et
// les places : la fenêtre les montre et renvoie au plan.
//
// La route est cantonnée : un Responsable Abri ne modifie que le sien. Rien
// n'est envoyé qui n'ait changé, et deux incohérences sont arrêtées avant
// l'envoi : plus d'hébergés que de places, un recensement plus grand que les
// hébergés.
// ============================================================================

import { useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import type { UpdateShelterBody } from "@/lib/api-client";
import type { Shelter } from "@/lib/data/modules";
import { shelterFormProblem } from "@/lib/entites";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import { ChipPicker, ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary, SidePicker, Stepper } from "@/components/console";
import { BuildingTiles, ComposedPlan, KindTiles, TypologyNumbers, useKindName } from "@/components/abris/TypologyFields";
import { SUPPLY_SIGNAL } from "@/components/abris/signals";
import { SHELTER_NEEDS, needsRemark, orderedNeeds, type ShelterNeed } from "@/lib/shelter-needs";
import { incidentChoices, incidentPatch } from "@/lib/shelter-incident";
import { NEW_TYPOLOGY, placesOf, typologyChange, type Typology } from "@/lib/shelter-typology";
import { distKmExact } from "@/lib/geo";
import { sideOfShelter, type Side } from "@/lib/sides";

const COUNTS = ["occupants", "staff", "adults", "children", "elderly"] as const;
type Form = Typology & Record<(typeof COUNTS)[number], number> & { supplies: Shelter["supplies"]; needs: string; needItems: ShelterNeed[]; incidentId: string; side: Side };

const typologyOf = (s: Shelter): Typology => ({
  kind: s.kind ?? null,
  building: s.building ?? "autre",
  tents: s.tents ?? NEW_TYPOLOGY.tents,
  perTent: s.perTent ?? NEW_TYPOLOGY.perTent,
  hardCapacity: s.hardCapacity ?? Math.max(1, s.capacity),
  capacity: s.capacity,
});
/** La fiche, telle que la fenêtre la propose à la modification. */
export const shelterForm = (s: Shelter): Form => ({
  ...typologyOf(s),
  occupants: s.occupants,
  staff: s.staff,
  adults: s.adults,
  children: s.children,
  elderly: s.elderly,
  supplies: s.supplies,
  needs: needsRemark(s.needs),
  needItems: orderedNeeds(s.needItems),
  incidentId: s.incidentId ?? "",
  side: sideOfShelter(s),
});

/** Les seuls champs changés. Un camp envoie ses tentes, jamais sa capacité ; un plan composé tient les deux. */
export function shelterChange(s: Shelter, f: Form): UpdateShelterBody | null {
  const before = shelterForm(s);
  const body: UpdateShelterBody = s.layout ? (f.building !== before.building ? { building: f.building } : {}) : typologyChange(before, f);
  for (const k of COUNTS) if (f[k] !== before[k]) body[k] = f[k];
  if (f.supplies !== s.supplies) body.supplies = f.supplies;
  if (f.side !== before.side) body.side = f.side;
  if (f.needs.trim() !== before.needs) body.needs = f.needs.trim();
  const items = orderedNeeds(f.needItems);
  if (items.join() !== before.needItems.join()) body.needItems = items;
  // Un incident tu (`incidentElsewhere`) ne se lit pas, donc ne se change pas d'ici.
  const op = s.incidentElsewhere ? undefined : incidentPatch(s.incidentId, f.incidentId);
  if (op !== undefined) body.incidentId = op;
  return Object.keys(body).length > 0 ? body : null;
}

export function EditShelterModal({ shelter, onClose }: { shelter: Shelter; onClose: () => void }) {
  const m = useModules();
  const e = m.entites;
  const k = m.console.compose;
  const kindName = useKindName();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const loadRoster = useArgos((s) => s.loadRoster);
  const incidents = useArgos((s) => s.incidents);
  const { n } = useFormat();
  const [form, setForm] = useState<Form>(() => shelterForm(shelter));
  const op = m.console.shelter_op;
  // Les opérations en cours, plus celle de l'abri même archivée ou hors de la liste du poste.
  const choix = incidentChoices(incidents, shelter.incidentId);
  const inconnu = shelter.incidentId && !choix.some((i) => i.id === shelter.incidentId) ? shelter.incidentId : null;
  const choisi = choix.find((i) => i.id === form.incidentId);
  const distance = choisi?.ll && shelter.ll ? Math.round(distKmExact(choisi.ll as [number, number], shelter.ll as [number, number]) * 10) / 10 : null;
  const serves = choix.length > 0 || !!inconnu || !!shelter.incidentElsewhere;
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  // La capacité suit les tentes ou le plan : la contrôler sur ce que le serveur calculera.
  const plan = shelter.layout ?? null;
  const places = plan ? shelter.capacity : placesOf(form);
  const problem = shelterFormProblem({ ...form, capacity: places });
  const change = shelterChange(shelter, form);
  const counted = form.adults + form.children + form.elderly;

  const edit = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErreur(null);
  };
  const enregistrer = async () => {
    if (problem || !change || busy) return;
    setBusy(true);
    setErreur(null);
    try {
      const res = await api.updateShelter(shelter.id, change);
      if (res.error || !res.response.ok) {
        setErreur(registresFailure(failureOf(res.response.status), m.registres, messageOf(res.error)));
        return;
      }
    } catch {
      setErreur(m.registres.err_network);
      return;
    } finally {
      setBusy(false);
    }
    showToast(tpl(e.saved_shelter, { nom: shelter.nom }));
    void loadDomain();
    // La liste nominative rappelle l'effectif déclaré : on la relit aussi.
    void loadRoster();
    onClose();
  };

  const count = (key: (typeof COUNTS)[number], label: string, step = 1) => <Stepper label={label} value={form[key]} onChange={(v) => edit({ [key]: v } as Partial<Form>)} step={step} />;
  const faulty = "text-xs font-medium text-red-700 dark:text-danger-400";

  return (
    <ComposerModal
      title={`${e.edit_shelter} : ${shelter.nom}`}
      eyebrow={k.eyebrow_shelter_edit}
      size="2xl"
      onClose={onClose}
      onSubmit={() => void enregistrer()}
      submitLabel={m.resp.save}
      busy={busy}
      error={erreur}
      checks={[
        { key: "capacity", label: k.check_capacity, ok: places > 0 },
        { key: "occupants", label: k.check_sheltered, ok: problem !== "occupants" },
        { key: "census", label: k.check_census, ok: problem !== "census" },
        { key: "change", label: k.check_change, ok: change !== null },
      ]}
      previewHint={e.edit_shelter_hint}
      preview={
        <ComposerSummary
          code={shelter.id}
          title={shelter.nom}
          facts={[
            { label: m.shelters.kind, value: form.kind ? kindName(form.kind) : e.ab.family.unknown.long },
            { label: m.resp.s_capacity, value: places === shelter.capacity ? n(places) : <span dir="ltr">{`${n(shelter.capacity)} → ${n(places)}`}</span> },
            { label: m.resp.s_occupants, value: n(form.occupants), signal: problem === "occupants" ? "crit" : undefined },
            { label: e.ab.stat_free, value: n(Math.max(0, places - form.occupants)) },
            { label: m.resp.s_staff, value: n(form.staff) },
            { label: m.resp.s_supplies, value: m.resp.supply[form.supplies], signal: SUPPLY_SIGNAL[form.supplies] },
          ]}
        />
      }
    >
      <ComposerStep index={1} title={k.s_type_places} hint={plan ? m.composeur.capacity_from_plan : { tentes: k.s_capacity_tents_hint, dur: k.s_capacity_hard_hint, hybride: k.s_capacity_hybrid_hint }[form.kind ?? "dur"]} done={places > 0}>
        {plan ? (
          <>
            <ComposedPlan layout={plan} />
            {form.kind !== "tentes" && <BuildingTiles value={form.building} onChange={(building) => edit({ building })} />}
          </>
        ) : (
          <>
            <KindTiles value={form} onChange={edit} />
            <TypologyNumbers value={form} onChange={edit} />
          </>
        )}
        <SidePicker value={form.side} onChange={(side) => edit({ side })} />
      </ComposerStep>
      <ComposerStep index={2} title={m.resp.s_occupants} hint={k.s_sheltered_hint} done={problem === null}>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{count("occupants", m.resp.s_occupants, 10)}</div>
        {problem === "occupants" && <p className={faulty}>{e.err_occupants}</p>}
        <div className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-3">
          {count("adults", m.resp.s_adults)}
          {count("children", m.resp.s_children)}
          {count("elderly", m.resp.s_elderly)}
        </div>
        {problem === "census" ? <p className={faulty}>{e.err_census}</p> : <p className="text-xs text-fg-3">{tpl(k.counted, { n: n(counted), total: n(form.occupants) })}</p>}
      </ComposerStep>
      <ComposerStep index={3} last={!serves} title={k.s_supply} hint={k.s_supply_hint} done={form.staff > 0}>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">{count("staff", m.resp.s_staff)}</div>
        <ChoiceTiles
          label={m.resp.s_supplies}
          compact
          columns="grid-cols-1 sm:grid-cols-3"
          tiles={(["ok", "low", "critical"] as const).map((v) => ({ value: v, title: m.resp.supply[v], signal: SUPPLY_SIGNAL[v] }))}
          value={form.supplies}
          onChange={(supplies) => edit({ supplies })}
        />
        <ChipPicker
          legend={m.console.needs.legend}
          options={SHELTER_NEEDS.map((v) => ({ value: v, label: m.console.needs.items[v] }))}
          value={form.needItems}
          onChange={(needItems) => edit({ needItems })}
        />
        <label className="block">
          <span className={COMPOSE_LABEL}>{m.console.needs.remark}</span>
          <input dir="auto" className={COMPOSE_INPUT} placeholder={m.console.needs.remark_ph} value={form.needs} maxLength={200} onChange={(ev) => edit({ needs: ev.target.value })} />
        </label>
      </ComposerStep>
      {serves && (
        <ComposerStep index={4} last title={op.label} hint={shelter.incidentElsewhere ? undefined : op.edit_hint} optional={k.optional} done={!!form.incidentId}>
          {shelter.incidentElsewhere ? (
            <p className="text-sm text-fg-2">{op.elsewhere}</p>
          ) : (
            <div>
              <select aria-label={op.label} className={COMPOSE_INPUT} value={form.incidentId} onChange={(ev) => edit({ incidentId: ev.target.value })}>
                <option value="">{op.none_option}</option>
                {inconnu && <option value={inconnu}>{inconnu}</option>}
                {choix.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.id} — {i.titre}
                  </option>
                ))}
              </select>
              {distance !== null && <p className="mt-1 text-xs font-medium text-fg-2">{tpl(op.distance, { km: n(distance) })}</p>}
            </div>
          )}
        </ComposerStep>
      )}
    </ComposerModal>
  );
}
