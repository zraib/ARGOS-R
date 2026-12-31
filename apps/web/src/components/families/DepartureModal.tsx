"use client";

import { useMemo, useState } from "react";
import { ChoiceTiles, COMPOSE_INPUT, COMPOSE_LABEL, ComposerModal, ComposerStep, ComposerSummary } from "@/components/console";
import { useFamilyGesture } from "@/components/families/useFamilyGesture";
import { api } from "@/lib/api";
import { DEPARTURES, FAMILY_LIMITS, placeRequired, type Departure, type Household, type HouseholdsView } from "@/lib/families";
import { distKm } from "@/lib/geo";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";
import type { Shelter } from "@/lib/data/modules";

/** Les abris qu'on compare d'un coup d'œil ; les suivants s'ouvrent à la demande. */
const FIRST = 4;
const HOUSE = "M3 11.5 12 4l9 7.5 M5.5 10v10h13V10 M10 20v-5h4v5";
const ICONS: Record<Departure, string> = { home: HOUSE, relatives: UI_ICONS.users, shelter: NAV_ICONS.shelters, hospital: UI_ICONS.hospitals, other: UI_ICONS.map };

/** Le départ d'une famille : où elle va, puisque c'est là qu'un proche ira la chercher. */
export function DepartureModal({ shelter, family, onClose, onSaved }: { shelter: Shelter; family: Household; onClose: () => void; onSaved: (view: HouseholdsView) => void }) {
  const m = useModules();
  const f = m.familles;
  const optional = m.console.compose.optional;
  const d = f.departure;
  const { n } = useFormat();
  const shelters = useArgos((s) => s.shelters);
  const hospitals = useArgos((s) => s.hospitals);
  const { busy, error, play } = useFamilyGesture();
  const [to, setTo] = useState<Departure | "">("");
  const [site, setSite] = useState("");
  const [place, setPlace] = useState("");
  const [all, setAll] = useState(false);

  // Le plus proche d'abord, parmi ceux qui ont la place.
  const open = useMemo(() => {
    const km = (s: Shelter) => (s.ll && shelter.ll ? distKm(shelter.ll as [number, number], s.ll as [number, number]) : Infinity);
    return shelters
      .filter((s) => s.id !== shelter.id && s.capacity - s.occupants >= family.people)
      .map((s) => ({ s, km: km(s) }))
      .sort((a, b) => a.km - b.km);
  }, [shelters, shelter, family.people]);
  const chosen = open.find((x) => x.s.id === site)?.s;
  const where = to === "shelter" ? chosen?.nom : place.trim();
  const ready = to !== "" && (to === "shelter" ? !!chosen : !placeRequired(to) || !!where);

  const submit = async () => {
    if (!to) return;
    const data = await play(() => api.departHousehold(shelter.id, family.id, { to, ...(to === "shelter" ? { shelterId: site } : where ? { place: where } : {}) }), d.done);
    if (data) onSaved(data);
  };

  return (
    <ComposerModal
      title={d.title}
      eyebrow={tpl(f.form.eyebrow, { name: shelter.nom })}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={d.submit}
      busy={busy}
      error={error}
      checks={[{ key: "to", label: d.check_to, ok: ready }]}
      preview={
        <ComposerSummary
          code={family.id}
          title={family.head ?? f.reserved}
          facts={[
            { label: f.register.families, value: family.people === 1 ? f.people.one : tpl(f.people.many, { n: n(family.people) }) },
            { label: d.step_to, value: to ? f.to[to] : "—" },
            ...(where ? [{ label: d.place, value: <span dir="auto">{where}</span> }] : []),
          ]}
        />
      }
    >
      <ComposerStep index={1} title={d.step_to} hint={d.step_to_hint} done={to !== ""} last={to === ""}>
        <ChoiceTiles label={d.step_to} hideLabel columns="grid-cols-2 sm:grid-cols-3" value={to} onChange={setTo} tiles={DEPARTURES.map((v) => ({ value: v, title: f.to[v], icon: ICONS[v] }))} />
      </ComposerStep>
      {to === "shelter" ? (
        <ComposerStep index={2} last title={d.step_shelter} hint={d.step_shelter_hint} done={!!chosen}>
          {open.length === 0 ? (
            <p className="text-[13px] text-fg-2">{d.no_shelter}</p>
          ) : (
            <>
              <ChoiceTiles
                label={d.step_shelter}
                hideLabel
                compact
                columns="sm:grid-cols-2"
                value={site}
                onChange={setSite}
                tiles={open
                  .filter((x, i) => all || i < FIRST || x.s.id === site)
                  .map(({ s, km }) => ({ value: s.id, title: s.nom, sub: [s.ville, Number.isFinite(km) && `${n(Math.round(km))} km`, tpl(d.free, { n: n(s.capacity - s.occupants) })].filter(Boolean).join(" · ") }))}
              />
              {!all && open.length > FIRST && (
                <button type="button" className="btn-discret self-start text-[13px] max-lg:min-h-[44px]" onClick={() => setAll(true)}>
                  {tpl(d.more, { n: n(open.length - FIRST) })}
                </button>
              )}
            </>
          )}
        </ComposerStep>
      ) : (
        to !== "" && (
          <ComposerStep index={2} last title={d.step_place} optional={placeRequired(to) ? undefined : optional} done={!!where}>
            <label className="block">
              <span className={COMPOSE_LABEL}>{d.place}</span>
              <input dir="auto" className={COMPOSE_INPUT} value={place} maxLength={FAMILY_LIMITS.noteChars} placeholder={d.place_ph} list={to === "hospital" ? "depart-hopitaux" : undefined} onChange={(e) => setPlace(e.target.value)} />
              {to === "hospital" && (
                <datalist id="depart-hopitaux">
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.nom} />
                  ))}
                </datalist>
              )}
            </label>
          </ComposerStep>
        )
      )}
    </ComposerModal>
  );
}
