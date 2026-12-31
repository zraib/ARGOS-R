"use client";

// ============================================================================
// IRIS — la deuxième entité d'un responsable (ADR 0058)
//
// Un hôpital et son hôpital de campagne, deux abris, une morgue et une morgue
// mobile : un même compte peut tenir les deux, et passe de l'une à l'autre dans
// son espace. L'entité est facultative, sauf quand les rôles cochés se
// partagent la même nature : chacun demande alors la sienne.
// ============================================================================

import { useModules } from "@/lib/store";
import { SelectField } from "@/components/console";
import { RESPONSIBILITY_OF_ROLE, ROLE_GROUPS, type Role, type SecondEntity } from "@/lib/roles";

const RESPONSABLES = ROLE_GROUPS.find((g) => g.key === "responsables")!.roles;

export function SecondEntityField({
  value,
  forced,
  taken,
  options,
  onChange,
}: {
  value: SecondEntity | null;
  /** Rôle déjà coché qui réclame sa propre entité : il ne se choisit pas ici. */
  forced: Role | null;
  /** L'entité déjà donnée au compte : elle ne se propose pas une deuxième fois. */
  taken: (role: Role) => string | undefined;
  options: (role: Role) => { id: string; label: string }[];
  onChange: (next: SecondEntity | null) => void;
}) {
  const m = useModules();
  const a = m.admin;
  const role = forced ?? value?.role ?? null;
  const choices = role ? options(role).filter((o) => o.id !== taken(role)) : [];
  const kind = role ? RESPONSIBILITY_OF_ROLE[role] : undefined;
  const same = !!role && !!value?.id && taken(role) === value.id;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {!forced && (
        <SelectField
          label={a.uf_second_role}
          value={value?.role ?? ""}
          none={a.uf_second_none}
          options={RESPONSABLES.map((r) => ({ value: r, label: m.roles[r] }))}
          onChange={(r) => onChange(r ? { role: r as Role, id: "" } : null)}
        />
      )}
      {role && kind && (
        <SelectField
          label={forced ? m.roles[role] : m.users.responsibility[kind]}
          value={same ? "" : (value?.id ?? "")}
          choose={choices.length > 0 ? m.users.assignment_none : m.users.assignment_empty}
          disabled={choices.length === 0}
          options={choices.map((o) => ({ value: o.id, label: o.label }))}
          onChange={(id) => onChange({ role, id })}
          error={same ? a.uf_second_same : undefined}
        />
      )}
    </div>
  );
}
