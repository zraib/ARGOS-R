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
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { RESPONSIBILITY_OF_ROLE, ROLE_GROUPS, type Role, type SecondEntity } from "@/lib/roles";
import { FIELD, FieldError, LABEL } from "@/app/administration/_parts/AdminUI";

const RESPONSABLES = ROLE_GROUPS.find((g) => g.key === "responsables")!.roles;

export function SecondEntityField({
  id,
  value,
  forced,
  taken,
  options,
  onChange,
  error,
}: {
  id: string;
  value: SecondEntity | null;
  /** Rôle déjà coché qui réclame sa propre entité : il ne se choisit pas ici. */
  forced: Role | null;
  /** L'entité déjà donnée au compte : elle ne se propose pas une deuxième fois. */
  taken: (role: Role) => string | undefined;
  options: (role: Role) => { id: string; label: string }[];
  onChange: (next: SecondEntity | null) => void;
  error?: string;
}) {
  const m = useModules();
  const a = m.admin;
  const role = forced ?? value?.role ?? null;
  const choices = role ? options(role).filter((o) => o.id !== taken(role)) : [];
  const kind = role ? RESPONSIBILITY_OF_ROLE[role] : undefined;
  return (
    <fieldset className="rounded-lg border border-line bg-surface-2 p-3 sm:p-4">
      <legend className="sr-only">{a.uf_second}</legend>
      <div aria-hidden className="flex items-center gap-2 text-sm font-medium text-fg">
        <Icon path={UI_ICONS.plus} size={14} className="shrink-0 text-fg-3" />
        {a.uf_second}
        {!forced && <span className="text-[11px] font-normal text-fg-3">{m.console.compose.optional}</span>}
      </div>
      <p id={`${id}-aide`} className="mb-3 mt-1 text-[13px] leading-snug text-fg-2">
        {forced ? a.uf_second_forced : a.uf_second_hint}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!forced && (
          <div className="min-w-0">
            <label className={LABEL} htmlFor={`${id}-role`}>{a.uf_second_role}</label>
            <select
              id={`${id}-role`}
              className={FIELD}
              value={value?.role ?? ""}
              aria-describedby={`${id}-aide`}
              onChange={(e) => onChange(e.target.value ? { role: e.target.value as Role, id: "" } : null)}
            >
              <option value="">{a.uf_second_none}</option>
              {RESPONSABLES.map((r) => (
                <option key={r} value={r}>{m.roles[r]}</option>
              ))}
            </select>
          </div>
        )}
        {role && kind && (
          <div className="min-w-0">
            <label className={LABEL} htmlFor={id}>{forced ? m.roles[role] : m.users.responsibility[kind]}</label>
            <select
              id={id}
              className={FIELD}
              value={value?.id ?? ""}
              disabled={choices.length === 0}
              aria-invalid={!!error}
              aria-describedby={error ? `${id}-erreur` : `${id}-aide`}
              onChange={(e) => onChange({ role, id: e.target.value })}
            >
              <option value="">{choices.length > 0 ? m.users.assignment_none : m.users.assignment_empty}</option>
              {choices.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      {error && <FieldError id={`${id}-erreur`}>{error}</FieldError>}
    </fieldset>
  );
}
