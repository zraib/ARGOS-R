"use client";

import { useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_ICONS, groupRoles, type Role } from "@/lib/roles";
import { attributionsOf, celluleOf } from "@/lib/organisation";

/**
 * Le choix d'un rôle (ou de plusieurs) sur l'organigramme : un groupe par
 * poste de commandement, une tuile par cellule. Des champs natifs dessous :
 * les flèches et la barre d'espace font ce qu'on en attend.
 */
export function RolePicker({
  options,
  value,
  onToggle,
  multiple,
  name,
  firstId,
}: {
  options: readonly Role[];
  value: readonly Role[];
  onToggle: (r: Role) => void;
  multiple: boolean;
  /** Nom du groupe de champs. */
  name: string;
  /** Identifiant du premier champ, visé par le renvoi d'erreur. */
  firstId?: string;
}) {
  const m = useModules();
  const o = m.organisation;
  const first = options[0];
  return (
    <div className="flex flex-col gap-3">
      {groupRoles(options).map((g) => (
        <div key={g.key} role="group" aria-label={o.groups[g.key]} className="rounded-xl border border-line bg-surface-2 p-3">
          <p aria-hidden className="surtitre mb-2">{o.groups[g.key]}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.roles.map((r) => {
              const on = value.includes(r);
              const cellule = celluleOf(r);
              return (
                <label
                  key={r}
                  className={`relative flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border bg-surface px-2.5 py-2 text-[13px] font-medium leading-snug transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[rgb(var(--focus))] ${
                    on ? "border-accent text-fg" : "border-line text-fg-2 hover:border-line-strong hover:text-fg"
                  }`}
                >
                  <input
                    id={r === first ? firstId : undefined}
                    type={multiple ? "checkbox" : "radio"}
                    name={name}
                    className="sr-only"
                    aria-label={m.roles[r]}
                    checked={on}
                    onChange={() => onToggle(r)}
                  />
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${on ? "bg-accent-fill text-accent-on" : "bg-surface-3 text-fg-3"}`}>
                    <Icon path={on ? UI_ICONS.check : ROLE_ICONS[r]} size={14} strokeWidth={on ? 3 : undefined} />
                  </span>
                  {/* Sous le titre du poste de commandement, le nom court de la cellule
                      suffit ; ses attributions disent ce qu'elle a en charge. */}
                  <span className="min-w-0 break-words">
                    {cellule ? o.cells[cellule.role] : m.roles[r]}
                    {attributionsOf(m, r) && <span className="mt-0.5 block text-[11px] font-normal leading-snug text-fg-3">{attributionsOf(m, r)}</span>}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
