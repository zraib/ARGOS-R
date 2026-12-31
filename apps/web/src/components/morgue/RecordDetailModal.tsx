"use client";

import { useDict, useModules } from "@/lib/store";
import { formatDayTime, labelValue } from "@/lib/i18n/format";
import type { ModulesDict } from "@/lib/i18n/modules";
import { ComposerSummary, FactList, RecordAction, RecordModal, RecordSection } from "@/components/console";
import { Pill } from "@/components/ui/Pill";
import type { BodyGestures } from "@/components/morgue/useBodyGestures";
import { DVI_TONES } from "@/components/responsibility/Shared";
import { namedAs, whenShort } from "@/lib/victims";
import type { CustodyEvent, MorgueSite, MortuaryRecord, RecordChange } from "@/lib/types";

/** Les champs que le serveur tait à qui ne lit pas les noms (`names.ts` de l'API). */
const NAME_FIELDS: readonly string[] = ["lastName", "firstName", "cni", "identifiedAs", "releasedTo", "note"];

/** L'instant d'une étape, jour et heure dans la langue de l'interface ; « — » s'il est illisible. */
export function quand(iso: string): string {
  return formatDayTime(iso);
}

/** Libellé d'un champ du dossier, pour l'historique. */
export function fieldLabel(m: ModulesDict, k: string): string {
  const labels: Record<string, string> = {
    lastName: m.victims.f_last, firstName: m.victims.f_first, cni: m.victims.f_cni, sex: m.resp.g_sex, age: m.victims.f_age,
    deathAt: m.morgue.id_death_at, idMethod: m.morgue.id_method, identifiedAt: m.morgue.id_at, identifiedBy: m.morgue.id_by, note: m.morgue.t_note,
    status: m.morgue.h_field_status, identifiedAs: m.morgue.h_field_identity, releasedTo: m.morgue.h_field_released, samples: m.morgue.h_field_samples,
    foundAt: m.morgue.h_field_found, ageRange: m.morgue.h_field_age_range,
    idAuthority: m.pertes.body.authority, idAuthorityRef: m.pertes.body.authority_ref,
  };
  return labels[k] ?? k;
}

/** Une valeur de l'historique, lisible : statuts, sexes, modes et dates traduits ; le reste tel quel. */
export function valueLabel(m: ModulesDict, k: string, v: unknown): string {
  if (v === undefined || v === null || v === "") return m.morgue.h_empty;
  if (k === "status" && typeof v === "string" && v in m.resp.dvi_status) return m.resp.dvi_status[v as keyof typeof m.resp.dvi_status];
  if (k === "sex" && typeof v === "string" && v in m.resp.dvi_sex) return m.resp.dvi_sex[v as keyof typeof m.resp.dvi_sex];
  if (k === "idMethod" && typeof v === "string" && v in m.morgue.id_methods) return m.morgue.id_methods[v as keyof typeof m.morgue.id_methods];
  if (k === "idAuthority" && typeof v === "string" && v in m.pertes.body.authorities) return m.pertes.body.authorities[v as keyof typeof m.pertes.body.authorities];
  if ((k === "deathAt" || k === "identifiedAt") && typeof v === "string") return whenShort(v) ?? v;
  if (Array.isArray(v)) return v.map((x) => (typeof x === "string" && x in m.resp.dvi_sample ? m.resp.dvi_sample[x as keyof typeof m.resp.dvi_sample] : String(x))).join(" · ") || m.morgue.h_empty;
  return String(v);
}

/** L'autorité qui a signé l'identité, avec la référence de son acte. */
export function authorityLine(m: ModulesDict, r: MortuaryRecord): string | undefined {
  return r.idAuthority && [m.pertes.body.authorities[r.idAuthority], r.idAuthorityRef].filter(Boolean).join(" · ");
}

/**
 * La fiche d'un corps : son identité connue, son origine, sa chaîne de garde
 * dans l'ordre — chaque étape datée, signée, d'où à où — et l'historique des
 * modifications, signé lui aussi. C'est la traçabilité que la doctrine
 * demande, lisible d'un coup d'œil. Les gestes possibles sont en bas : chacun
 * ouvre sa fenêtre.
 */
export function RecordDetailModal({ record, sites, gestures, onClose }: { record: MortuaryRecord; sites: readonly MorgueSite[]; gestures: BodyGestures; onClose: () => void }) {
  const m = useModules();
  const t = useDict();
  const site = sites.find((s) => s.id === record.mid);
  const etapes: CustodyEvent[] = record.custody ?? [];
  const changes: RecordChange[] = record.history ?? [];
  const fact = (label: string, value: string | undefined, mono = false) => ({ label, value: value ? <span dir="auto" className={mono ? "font-mono" : ""}>{value}</span> : "—" });
  const origin = record.origin
    ? record.origin.kind === "hospital"
      ? `${m.morgue.origin_hospital} · ${record.origin.label}`
      : `${m.morgue.origin_field}${record.origin.label ? ` · ${record.origin.label}` : ""}`
    : record.foundAt;
  return (
    <RecordModal
      title={`${m.morgue.detail} — ${record.reference}`}
      eyebrow={m.fenetres.eb.body}
      onClose={onClose}
      summary={
        <ComposerSummary
          code={record.reference}
          title={namedAs(record, { ...m.victims, unidentified: m.morgue.unknown })}
          marks={
            <>
              <Pill tone={DVI_TONES[record.status]} label={m.resp.dvi_status[record.status]} size="sm" />
              {record.pendingReceipt && <Pill tone="amber" label={m.morgue.pending_badge} size="sm" />}
            </>
          }
          facts={[fact(m.fenetres.held_at, site?.nom ?? record.mid), fact(m.morgue.col_origin, origin), fact(m.resp.g_incident, record.incidentId, true)]}
        />
      }
      actions={gestures.of(record).map((g, i) => (
        <RecordAction
          key={g}
          tone={i === 0 ? "main" : "other"}
          label={gestures.label(g, record)}
          onClick={() => {
            onClose();
            gestures.run(g, record);
          }}
        />
      ))}
    >
      <RecordSection title={m.morgue.col_identity}>
        <div className="grid gap-x-8 sm:grid-cols-2">
          <FactList
            facts={[
              fact(m.resp.g_sex, record.sex ? m.resp.dvi_sex[record.sex] : undefined),
              fact(m.victims.f_age, record.age !== undefined ? `${record.age} ${m.victims.years}` : record.ageRange),
              ...(record.namesHidden ? [] : [fact(m.victims.f_cni, record.cni, true)]),
              fact(m.morgue.id_death_at, whenShort(record.deathAt) ?? undefined),
              fact(m.resp.g_samples, record.samples.length ? record.samples.map((s) => m.resp.dvi_sample[s]).join(" · ") : undefined),
            ]}
          />
          <FactList
            facts={[
              fact(m.morgue.id_method, record.idMethod ? m.morgue.id_methods[record.idMethod] : undefined),
              fact(m.morgue.id_at, whenShort(record.identifiedAt) ?? undefined),
              fact(m.morgue.id_by, record.identifiedBy),
              fact(m.pertes.body.authority, authorityLine(m, record)),
            ]}
          />
        </div>
        {!record.namesHidden && record.note && <p dir="auto" className="whitespace-pre-line break-words text-[13px] leading-relaxed text-fg [text-align:match-parent]">{record.note}</p>}
        {record.namesHidden && <p className="text-xs text-fg-3">{m.victims.reserved_hint}</p>}
      </RecordSection>

      <RecordSection title={m.fenetres.custody}>
          {etapes.length === 0 ? (
            <p className="text-[13px] text-fg-2">
              {m.morgue.custody_none} {quand(record.admittedAt)}.
            </p>
          ) : (
            <ol className="relative ms-1.5 flex flex-col gap-4 border-s border-line-strong ps-5">
              {etapes.map((e, i) => (
                <li key={`${e.at}-${i}`} className="relative">
                  {/* La dernière étape est l'état présent du corps : elle seule est pleine. */}
                  <span
                    aria-hidden="true"
                    className={`absolute -start-[26px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-surface ${i === etapes.length - 1 ? "bg-fg" : "bg-fg-3"}`}
                  />
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[13px] font-semibold text-fg">{m.morgue.custody[e.step]}</span>
                    <span className="font-mono text-xs text-fg-3">{quand(e.at)}</span>
                  </p>
                  <p className="text-xs leading-relaxed text-fg-2">
                    {e.from ? `${e.from} → ` : ""}
                    {e.to ?? ""}
                    <span className="text-fg-3"> · {m.morgue.by} {e.by}</span>
                  </p>
                  {e.note && <p className="text-xs leading-relaxed text-fg-2">{e.note}</p>}
                </li>
              ))}
            </ol>
          )}
      </RecordSection>

      {/* L'historique des modifications : qui, quand, quoi — avant → après. */}
      <RecordSection title={m.morgue.history}>
          {changes.length === 0 ? (
            <p className="text-[13px] text-fg-2">{m.morgue.history_none}</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {[...changes].reverse().map((c, i) => (
                <li key={`${c.at}-${i}`} className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-mono text-fg-3">{quand(c.at)}</span>
                    <span className="text-fg-2">
                      {m.morgue.by} <span className="font-semibold text-fg">{c.by}</span>
                    </span>
                  </p>
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {c.fields.map((k) => (
                      <li key={k} className="leading-relaxed text-fg">
                        {/* « Champ : avant → après », la ponctuation dans la langue de l'écran. */}
                        {record.namesHidden && NAME_FIELDS.includes(k) ? (
                          <span className="text-fg-3">{labelValue(t, fieldLabel(m, k), m.victims.reserved)}</span>
                        ) : (
                          <>
                            <span className="text-fg-3">{labelValue(t, fieldLabel(m, k), `${valueLabel(m, k, c.before[k])} → `)}</span>
                            <span className="font-semibold">{valueLabel(m, k, c.after[k])}</span>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
      </RecordSection>
    </RecordModal>
  );
}
