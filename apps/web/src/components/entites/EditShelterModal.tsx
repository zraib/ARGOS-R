"use client";

// ============================================================================
// IRIS — modifier un abri depuis sa fiche
//
// Les chiffres du moment (`PATCH /shelters/:id`) : capacité — ou, pour un
// camp de tentes, le nombre de tentes et leur gabarit, dont le serveur déduit
// la capacité —, hébergés, encadrement déclaré, ravitaillement, besoins,
// recensement par âge, opération servie (ADR 0036). La route est cantonnée : un Responsable Abri ne
// modifie que le sien. Rien n'est envoyé qui n'ait changé, et deux
// incohérences sont arrêtées avant l'envoi : plus d'hébergés que de places,
// un recensement plus grand que les hébergés.
// ============================================================================

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { useArgos, useDict, useModules } from "@/lib/store";
import { labelValue, tpl } from "@/lib/i18n/format";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { FIELD, FieldError, HINT, LABEL } from "@/app/administration/_parts/AdminUI";
import type { UpdateShelterBody } from "@/lib/api-client";
import type { Shelter } from "@/lib/data/modules";
import { shelterFormProblem } from "@/lib/entites";
import { failureOf, messageOf } from "@/lib/store/slices/roster";
import { registresFailure } from "@/components/registres/RegistresParts";
import { ChipPicker, SidePicker } from "@/components/console";
import { SHELTER_NEEDS, needsRemark, orderedNeeds, type ShelterNeed } from "@/lib/shelter-needs";
import { incidentChoices, incidentPatch } from "@/lib/shelter-incident";
import { distKmExact } from "@/lib/geo";
import { useFormat } from "@/lib/i18n/useFormat";
import { sideOfShelter, type Side } from "@/lib/sides";

const NUMBERS = ["capacity", "occupants", "staff", "adults", "children", "elderly", "tents", "perTent"] as const;
type Num = (typeof NUMBERS)[number];
type Form = Record<Num, number> & { supplies: Shelter["supplies"]; needs: string; needItems: ShelterNeed[]; incidentId: string; side: Side };

const formOf = (s: Shelter): Form => ({
  capacity: s.capacity,
  occupants: s.occupants,
  staff: s.staff,
  adults: s.adults,
  children: s.children,
  elderly: s.elderly,
  tents: s.tents ?? 1,
  perTent: s.perTent ?? 5,
  supplies: s.supplies,
  needs: needsRemark(s.needs),
  needItems: orderedNeeds(s.needItems),
  incidentId: s.incidentId ?? "",
  side: sideOfShelter(s),
});

/** Les seuls champs changés ; un camp de tentes envoie ses tentes, jamais sa capacité. */
export function shelterChange(s: Shelter, f: Form): UpdateShelterBody | null {
  const tentes = s.kind === "tentes";
  const before = formOf(s);
  const body: UpdateShelterBody = {};
  for (const k of NUMBERS) {
    if (tentes ? k === "capacity" : k === "tents" || k === "perTent") continue;
    if (f[k] !== before[k]) body[k] = f[k];
  }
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
  const t = useDict();
  const m = useModules();
  const e = m.entites;
  const uid = useId();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const loadRoster = useArgos((s) => s.loadRoster);
  const incidents = useArgos((s) => s.incidents);
  const { n } = useFormat();
  const [form, setForm] = useState<Form>(() => formOf(shelter));
  const op = m.console.shelter_op;
  // Les opérations en cours, plus celle de l'abri même archivée ou hors de la liste du poste.
  const choix = incidentChoices(incidents, shelter.incidentId);
  const inconnu = shelter.incidentId && !choix.some((i) => i.id === shelter.incidentId) ? shelter.incidentId : null;
  const choisi = choix.find((i) => i.id === form.incidentId);
  const distance = choisi?.ll && shelter.ll ? Math.round(distKmExact(choisi.ll as [number, number], shelter.ll as [number, number]) * 10) / 10 : null;
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const tentes = shelter.kind === "tentes";
  // La capacité d'un camp suit ses tentes : la contrôler sur ce que le serveur calculera.
  const capacite = tentes ? form.tents * form.perTent : form.capacity;
  const problem = shelterFormProblem({ ...form, capacity: capacite });
  const change = shelterChange(shelter, form);
  const pret = problem === null && change !== null;

  const edit = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErreur(null);
  };
  const fermer = () => {
    if (!busy) onClose();
  };
  const enregistrer = async (ev: { preventDefault: () => void }) => {
    ev.preventDefault();
    if (!pret || !change || busy) return;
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

  const nombre = (k: Num, label: string, min = 0) => (
    <div key={k} className="min-w-0">
      <label htmlFor={`${uid}-${k}`} className={`${LABEL} truncate`} title={label}>{label}</label>
      <input
        id={`${uid}-${k}`}
        dir="ltr"
        className={`${FIELD} tabular-nums`}
        type="number"
        min={min}
        inputMode="numeric"
        value={form[k]}
        aria-invalid={(k === "occupants" && problem === "occupants") || (["adults", "children", "elderly"].includes(k) && problem === "census")}
        onChange={(ev) => edit({ [k]: Math.max(min, parseInt(ev.target.value, 10) || 0) } as Partial<Form>)}
      />
    </div>
  );

  const indice = problem === "occupants" ? e.err_occupants : problem === "census" ? e.err_census : change === null ? e.unchanged : null;

  return (
    <Modal open title={`${e.edit_shelter} — ${shelter.nom}`} onClose={fermer} size="lg">
      <form className="flex flex-col gap-5" onSubmit={(ev) => void enregistrer(ev)} noValidate>
        <p className={`${HINT} mt-0`}>{e.edit_shelter_hint}</p>

        <SidePicker value={form.side} onChange={(side) => edit({ side })} />

        <fieldset className="min-w-0">
          <legend className="surtitre mb-2">{m.resp.s_capacity_block}</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tentes ? (
              <>
                {nombre("tents", m.shelters.tents, 1)}
                {nombre("perTent", m.shelters.per_tent, 1)}
              </>
            ) : (
              nombre("capacity", m.resp.s_capacity)
            )}
            {nombre("occupants", m.resp.s_occupants)}
            {nombre("staff", m.resp.s_staff)}
          </div>
          {tentes && (
            <p className={HINT}>
              {e.tents_hint} <span className="font-semibold text-fg">{labelValue(t, m.shelters.derived, String(capacite))}</span>
            </p>
          )}
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="surtitre mb-2">{m.resp.s_demography}</legend>
          <div className="grid grid-cols-3 gap-3">
            {nombre("adults", m.resp.s_adults)}
            {nombre("children", m.resp.s_children)}
            {nombre("elderly", m.resp.s_elderly)}
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="surtitre mb-2">{m.resp.s_needs}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor={`${uid}-supplies`} className={LABEL}>{m.resp.s_supplies}</label>
              <select id={`${uid}-supplies`} className={FIELD} value={form.supplies} onChange={(ev) => edit({ supplies: ev.target.value as Shelter["supplies"] })}>
                {(["ok", "low", "critical"] as const).map((lvl) => (
                  <option key={lvl} value={lvl}>{m.resp.supply[lvl]}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <ChipPicker
                legend={m.console.needs.legend}
                options={SHELTER_NEEDS.map((v) => ({ value: v, label: m.console.needs.items[v] }))}
                value={form.needItems}
                onChange={(needItems) => edit({ needItems })}
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor={`${uid}-needs`} className={LABEL}>{m.console.needs.remark}</label>
              <input id={`${uid}-needs`} dir="auto" className={FIELD} placeholder={m.console.needs.remark_ph} value={form.needs} maxLength={300} onChange={(ev) => edit({ needs: ev.target.value })} />
            </div>
          </div>
        </fieldset>

        {(choix.length > 0 || inconnu || shelter.incidentElsewhere) && (
          <fieldset className="min-w-0">
            <legend className="surtitre mb-2">{op.label}</legend>
            {shelter.incidentElsewhere ? (
              <p className="text-sm text-fg-2">{op.elsewhere}</p>
            ) : (
              <>
                <select id={`${uid}-incident`} aria-label={op.label} className={FIELD} value={form.incidentId} onChange={(ev) => edit({ incidentId: ev.target.value })}>
                  <option value="">{op.none_option}</option>
                  {inconnu && <option value={inconnu}>{inconnu}</option>}
                  {choix.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.id} — {i.titre}
                    </option>
                  ))}
                </select>
                <p className={HINT}>
                  {op.edit_hint}
                  {distance !== null && <span className="font-semibold text-fg"> {tpl(op.distance, { km: n(distance) })}.</span>}
                </p>
              </>
            )}
          </fieldset>
        )}

        {indice && (problem ? <FieldError>{indice}</FieldError> : <p className={`${HINT} mt-0`}>{indice}</p>)}
        {erreur && <FieldError>{erreur}</FieldError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={busy}>
            {t.cancel}
          </button>
          <button type="submit" className="btn-primaire text-sm max-lg:min-h-[44px]" disabled={!pret || busy} aria-busy={busy}>
            <Icon path={UI_ICONS.check} size={14} />
            {m.resp.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
