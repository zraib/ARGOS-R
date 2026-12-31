"use client";

// ============================================================================
// IRIS — effectif nominatif d'un établissement ou d'un site mortuaire, et
// équipes formables maintenant (ADR 0032)
//
// Au-dessus de la liste nominative : combien de médecins, de paramédicaux,
// d'autres ; combien sont libres, partis sur un incident, au repos. Puis ce
// qui compte en crise : combien d'équipes chirurgicales, d'équipes médicales
// projetables (établissement) ou d'équipes d'identification (site mortuaire)
// on peut former avec les personnes libres, et le maillon qui manque d'abord.
// Les règles d'équipe sont écrites dans `lib/soins.ts`.
// ============================================================================

import { useId } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { careTeams, identificationTeams, staffingOf } from "@/lib/soins";
import type { CareTeams, IdentificationTeams } from "@/lib/soins";
import type { SoinsDict } from "@/lib/i18n/areas/soins.fr";

/** Un chiffre et son nom, sans couleur : ce sont des comptes, pas des états. */
export function Chiffre({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface-2 px-3 py-2">
      <dt className="truncate text-xs text-fg-2" title={label}>{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold leading-tight tabular-nums text-fg">{value}</dd>
    </div>
  );
}

function Equipe({ title, rule, n, limit }: { title: string; rule: string; n: string; limit: string | null }) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-lg border border-line bg-surface-2 p-3">
      <span className="min-w-[2.5rem] text-center text-2xl font-semibold leading-none tabular-nums text-fg">{n}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg">{title}</p>
        <p className="text-xs text-fg-2">{rule}</p>
        {limit && <p className="mt-0.5 text-xs font-medium text-fg-2">{limit}</p>}
      </div>
    </div>
  );
}

const careLimit = (c: CareTeams, s: SoinsDict, which: "surgical" | "projectable"): string | null => {
  if (which === "surgical") {
    if (c.surgicalLimit === null) return null;
    const what = { surgeon: s.limit_surgeon, anesthesia: s.limit_anesthesia, bloc: s.limit_bloc }[c.surgicalLimit];
    return tpl(s.limit, { what });
  }
  if (c.projectableLimit === null) return null;
  const what = { doctor: s.limit_doctor, nurse: s.limit_nurse, vehicle: s.limit_vehicle }[c.projectableLimit];
  return tpl(s.limit, { what });
};

const dviLimit = (c: IdentificationTeams, s: SoinsDict): string | null =>
  c.limit === null ? null : tpl(s.limit, { what: c.limit === "legiste" ? s.limit_legiste : s.limit_technician });

/** Lit la liste et le parc ouverts dans le magasin (ceux de `HolderRosterScope`). */
export function StaffingSummary({ kind }: { kind: "hospital" | "field_hospital" | "morgue" }) {
  const s = useModules().soins;
  const uid = useId();
  const { n } = useFormat();
  const view = useArgos((st) => st.holderMembers);
  const vehicles = useArgos((st) => st.holderVehicles);
  if (!view || view.holderKind !== kind) return null;
  // Un hôpital de campagne soigne comme un établissement : mêmes catégories, mêmes équipes.
  const soigne = kind !== "morgue";

  const st = staffingOf(view.members);
  const sameHolder = vehicles && vehicles.holderKind === view.holderKind && vehicles.holderId === view.holderId;
  const fleet = sameHolder ? vehicles.vehicles : [];
  // Sans aucun inscrit, la phrase « personne n'est inscrit » suffit : la note ne
  // vaut que pour une liste commencée mais incomplète.
  const partial = view.declared > 0 && view.members.length > 0 && view.members.length < view.declared;

  return (
    <section aria-labelledby={`${uid}-t`} className="flex flex-col gap-3">
      <h3 id={`${uid}-t`} className="surtitre">{s.staff_title}</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {soigne ? (
          <>
            <Chiffre label={s.k_doctors} value={n(st.medical)} />
            <Chiffre label={s.k_paramedical} value={n(st.paramedical)} />
            <Chiffre label={s.k_others} value={n(st.other + st.forensic)} />
          </>
        ) : (
          <>
            <Chiffre label={s.k_forensic} value={n(st.forensic)} />
            <Chiffre label={s.k_others} value={n(st.other + st.medical + st.paramedical)} />
          </>
        )}
        <Chiffre label={s.k_free} value={n(st.free)} />
        <Chiffre label={s.k_engaged} value={n(st.engaged)} />
        <Chiffre label={s.k_away} value={n(st.rest + st.unavailable)} />
      </dl>

      <div className="flex flex-col gap-2">
        <div>
          <h4 className="text-sm font-semibold text-fg">{s.teams_title}</h4>
          <p className="text-xs text-fg-2">{s.teams_hint}</p>
        </div>
        {view.members.length === 0 ? (
          <p className="rounded-lg border border-line p-3 text-sm text-fg-2">{s.teams_empty}</p>
        ) : soigne ? (
          (() => {
            const c = careTeams(view.members, fleet);
            return (
              <>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <Equipe title={s.team_surgical} rule={s.team_surgical_rule} n={n(c.surgical)} limit={careLimit(c, s, "surgical")} />
                  <Equipe title={s.team_projectable} rule={s.team_projectable_rule} n={n(c.projectable)} limit={careLimit(c, s, "projectable")} />
                </div>
                <p className="text-xs text-fg-3">{s.teams_shared}</p>
              </>
            );
          })()
        ) : (
          (() => {
            const c = identificationTeams(view.members);
            return (
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <Equipe title={s.team_dvi} rule={s.team_dvi_rule} n={n(c.teams)} limit={dviLimit(c, s)} />
              </div>
            );
          })()
        )}
        {partial && <p className="text-xs text-fg-3">{tpl(s.partial, { n: n(view.members.length), declared: n(view.declared) })}</p>}
      </div>
    </section>
  );
}
