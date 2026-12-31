"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import type { ModuleFeature } from "@/lib/api-client";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { UI_ICONS } from "@/lib/icons";
import { navLabel } from "@/lib/nav";
import { tpl } from "@/lib/i18n/format";
import { ROLE_GROUPS, ROLE_ICONS, type Role } from "@/lib/roles";
import { celluleOf } from "@/lib/organisation";
import { RoleOptions } from "@/components/roles/RoleOptions";
import { MODULE_FEATURES, DEFAULT_ROLE_FEATURES } from "@/lib/data/users";
import { FIELD, LABEL, Notice, Toggle } from "@/app/administration/_parts/AdminUI";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";

/** Les deux rôles d'administration gardent tous les modules : leurs lignes ne se règlent pas. */
const verrouille = (r: Role) => r === "superadmin" || r === "admin";

/** Pastille « différent du réglage par défaut ». */
function Modifie({ label, className = "" }: { label: string; className?: string }) {
  return (
    <span title={label} className={`h-2 w-2 shrink-0 rounded-full bg-accent-fill ${className}`}>
      <span className="sr-only">{label}</span>
    </span>
  );
}

// ===========================================================================
// Onglet Rôles & fonctionnalités (via l'API)
//
// Une MATRICE : une ligne par rôle, une colonne par module. On compare deux
// rôles d'un regard, ce qu'une liste par rôle ne permettait pas. En-têtes et
// première colonne restent en vue pendant le défilement. Sous `lg`, dix-neuf
// colonnes ne tiennent sur aucun téléphone : on revient à un rôle à la fois.
//
// Une case ne change qu'après une écriture confirmée par le serveur, puis
// relue chez lui. Une écriture refusée laisse la case où elle était et
// s'annonce.
// ===========================================================================
export function RolesTab() {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const roleFeatures = useArgos((s) => s.roleFeatures);
  const setRoleFeatures = useArgos((s) => s.setRoleFeatures);
  const showToast = useArgos((s) => s.showToast);

  const [selected, setSelected] = useState<Role>("strategic");
  /** Écriture en cours : « rôle:module », ou « rôle » pour une réinitialisation. */
  const [busy, setBusy] = useState<string | null>(null);
  const uid = useId();

  /** Relit la matrice au serveur ; s'il ne répond pas, l'écran garde ce qu'il montrait. */
  const refresh = useCallback(async () => {
    try {
      const res = await api.getRoleFeatures();
      if (res.data) setRoleFeatures(res.data);
    } catch {
      /* serveur muet : rien à appliquer */
    }
  }, [setRoleFeatures]);

  useEffect(() => { void refresh(); }, [refresh]);

  const featsOf = (r: Role) => roleFeatures[r] ?? {};
  const estOuvert = (r: Role, k: string) => (verrouille(r) ? true : featsOf(r)[k] === true);
  const estModifie = (r: Role, k: string) => !verrouille(r) && estOuvert(r, k) !== DEFAULT_ROLE_FEATURES[r][k];
  const ouverts = (r: Role) => MODULE_FEATURES.filter((k) => estOuvert(r, k)).length;
  const modifies = (r: Role) => MODULE_FEATURES.filter((k) => estModifie(r, k)).length;

  /**
   * Ouvre ou ferme un module à un rôle. Rien n'est appliqué à l'écran avant la
   * réponse : sur un refus ou un serveur muet, la case reste à sa valeur et un
   * message dit ce qui s'est passé. La relecture qui suit vaut dans les deux cas.
   */
  const toggle = async (role: Role, feature: ModuleFeature, enabled: boolean) => {
    setBusy(`${role}:${feature}`);
    try {
      const issue = await issueDe(() => api.setRoleFeature(role, feature, enabled));
      if (!issue.ok) showToast(messageEchec(a, issue.code));
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  /**
   * Remet un rôle au réglage par défaut : une écriture par module qui s'en
   * écarte, chacune vérifiée. Si une partie seulement est passée, le message
   * donne le compte exact ; la matrice relue montre lesquels restent modifiés.
   */
  const reset = async (role: Role) => {
    const def = DEFAULT_ROLE_FEATURES[role];
    const feats = featsOf(role);
    const ecarts = MODULE_FEATURES.filter((k) => (feats[k] ?? false) !== def[k]);
    setBusy(role);
    try {
      const issues = await Promise.all(ecarts.map((k) => issueDe(() => api.setRoleFeature(role, k as ModuleFeature, def[k]))));
      const refus = issues.flatMap((i) => (i.ok ? [] : [i.code]));
      if (refus.length > 0) {
        showToast(
          refus.length === issues.length
            ? messageEchec(a, refus[0])
            : tpl(a.mx_reset_partial, { n: issues.length - refus.length, total: issues.length, action: m.users.reset_role }),
        );
      }
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const reinitialiser = (r: Role) => (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => void reset(r)}
      className="rounded font-medium text-accent underline-offset-2 hover:underline disabled:opacity-50 max-lg:min-h-[44px] max-lg:px-2"
      aria-label={`${m.users.reset_role} — ${m.roles[r]}`}
    >
      {m.users.reset_role}
    </button>
  );

  /** Sous le titre de son poste de commandement, une cellule porte son nom court. */
  const court = (r: Role) => {
    const c = celluleOf(r);
    return c ? m.organisation.cells[c.role] : m.roles[r];
  };

  const selVerrouille = verrouille(selected);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="max-w-3xl text-[13px] leading-relaxed text-fg-2">{m.users.role_features_hint}</p>

      {/* Légende : chaque signe de la matrice est nommé une fois. */}
      <ul className="hidden flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-fg-2 lg:flex">
        <li className="flex items-center gap-2">
          <span className="flex h-6 items-center gap-1 rounded-md border border-line-strong bg-surface-3 px-1.5 text-[11px] font-medium text-fg">
            <Icon path={UI_ICONS.check} size={11} strokeWidth={3} />
            {a.mx_yes}
          </span>
          {a.mx_legend_on}
        </li>
        <li className="flex items-center gap-2">
          <span className="flex h-6 items-center gap-1 rounded-md border border-dashed border-line-strong px-1.5 text-[11px] font-medium text-fg-3">
            <Icon path={UI_ICONS.close} size={10} strokeWidth={2.6} />
            {a.mx_no}
          </span>
          {a.mx_legend_off}
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2 rounded-full bg-accent-fill" />
          {a.mx_legend_modified}
        </li>
        <li className="flex items-center gap-2">
          <Icon path={UI_ICONS.shield} size={13} className="text-fg-3" />
          {m.users.locked_all}
        </li>
      </ul>

      {/* ≥ lg : la matrice. Le conteneur défile dans les deux sens ; la ligne
          d'en-tête et la colonne des rôles y restent collées. */}
      <div className="carte hidden overflow-hidden lg:block">
        <div className="max-h-[calc(100dvh-19rem)] min-h-[320px] overflow-auto">
          <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">{m.users.role_features_title}</caption>
            <thead>
              <tr>
                <th scope="col" className="surtitre sticky start-0 top-0 z-30 min-w-[250px] border-b border-e border-line bg-surface-2 px-4 py-2.5 text-start align-bottom">
                  {m.users.roles_single}
                </th>
                {MODULE_FEATURES.map((k) => (
                  <th
                    key={k}
                    scope="col"
                    className="sticky top-0 z-20 w-[84px] min-w-[84px] border-b border-line bg-surface-2 px-1.5 py-2.5 text-center align-bottom text-[11px] font-medium leading-tight text-fg-2"
                  >
                    {navLabel(k, t)}
                  </th>
                ))}
              </tr>
            </thead>
            {ROLE_GROUPS.map((g) => (
              <tbody key={g.key}>
                {/* Une ligne de titre par groupe de l'organigramme. */}
                <tr>
                  <th scope="rowgroup" className="surtitre sticky start-0 z-10 border-b border-e border-line bg-surface-2 px-4 py-1.5 text-start">
                    {m.organisation.groups[g.key]}
                  </th>
                  <td colSpan={MODULE_FEATURES.length} className="border-b border-line bg-surface-2" />
                </tr>
              {g.roles.map((r) => {
                const locked = verrouille(r);
                const nbModifies = modifies(r);
                return (
                  <tr key={r} className="group">
                    <th scope="row" className="sticky start-0 z-10 border-b border-e border-line bg-surface px-4 py-2 text-start font-normal group-last:border-b-0 group-hover:bg-surface-2">
                      <div className="flex items-center gap-2">
                        <Icon path={ROLE_ICONS[r]} size={15} className="shrink-0 text-fg-3" />
                        <span className="min-w-0 truncate font-medium text-fg" title={m.roles[r]}>{court(r)}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 ps-[23px] text-[11px] text-fg-3">
                        {locked ? (
                          <>
                            <Icon path={UI_ICONS.shield} size={11} className="shrink-0" />
                            {m.users.locked_all}
                          </>
                        ) : (
                          <>
                            <span className="tabular-nums">{tpl(a.mx_open_n, { n: ouverts(r) })}</span>
                            {nbModifies > 0 && reinitialiser(r)}
                          </>
                        )}
                      </div>
                    </th>
                    {MODULE_FEATURES.map((k) => {
                      const on = estOuvert(r, k);
                      const modif = estModifie(r, k);
                      const nom = `${m.roles[r]} — ${navLabel(k, t)}`;
                      return (
                        <td key={k} className="border-b border-line/60 p-1 text-center group-last:border-b-0 group-hover:bg-surface-2">
                          <button
                            type="button"
                            aria-pressed={on}
                            aria-label={modif ? `${nom} (${a.mx_legend_modified})` : nom}
                            title={locked ? m.users.locked_all : nom}
                            disabled={locked || busy !== null}
                            onClick={() => void toggle(r, k as ModuleFeature, !on)}
                            className={`relative mx-auto flex h-8 w-[68px] items-center justify-center gap-1 rounded-md border text-[11px] font-medium transition-colors disabled:cursor-not-allowed ${
                              on
                                ? "border-line-strong bg-surface-3 text-fg enabled:hover:border-fg-3"
                                : "border-dashed border-line-strong text-fg-3 enabled:hover:border-solid enabled:hover:border-fg-3 enabled:hover:text-fg"
                            } ${locked ? "opacity-60" : ""} ${busy === `${r}:${k}` ? "animate-pulse motion-reduce:animate-none" : ""}`}
                          >
                            <Icon path={on ? UI_ICONS.check : UI_ICONS.close} size={on ? 11 : 10} strokeWidth={on ? 3 : 2.6} />
                            {on ? a.mx_yes : a.mx_no}
                            {modif && <span aria-hidden className="absolute -end-1 -top-1 h-2 w-2 rounded-full bg-accent-fill ring-2 ring-surface" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              </tbody>
            ))}
          </table>
        </div>
      </div>

      {/* < lg : un rôle à la fois, ses modules en liste. */}
      <div className="flex flex-col gap-3 lg:hidden">
        <div>
          <label htmlFor={`${uid}-role`} className={LABEL}>
            {m.users.select_role}
          </label>
          <select id={`${uid}-role`} className={FIELD} value={selected} onChange={(e) => setSelected(e.target.value as Role)}>
            <RoleOptions suffix={(r) => ` (${ouverts(r)})`} />
          </select>
        </div>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Icon path={ROLE_ICONS[selected]} size={15} className="shrink-0 text-fg-3" />
              <span className="min-w-0 truncate">{m.roles[selected]}</span>
            </span>
          }
          subtitle={selVerrouille ? m.users.locked_all : tpl(a.mx_open_n, { n: ouverts(selected) })}
          actions={!selVerrouille && modifies(selected) > 0 ? <span className="text-xs">{reinitialiser(selected)}</span> : undefined}
          flush
        >
          <ul className="divide-y divide-line/60">
            {MODULE_FEATURES.map((k) => {
              const on = estOuvert(selected, k);
              return (
                <li key={k} className="flex items-center justify-between gap-3 px-4 py-1">
                  <span className="flex min-w-0 items-center gap-2 text-sm text-fg">
                    <span className="min-w-0 break-words">{navLabel(k, t)}</span>
                    {estModifie(selected, k) && <Modifie label={a.mx_legend_modified} />}
                  </span>
                  <Toggle
                    checked={on}
                    disabled={selVerrouille || busy !== null}
                    label={navLabel(k, t)}
                    onLabel={a.mx_yes}
                    offLabel={a.mx_no}
                    onChange={(v) => void toggle(selected, k as ModuleFeature, v)}
                  />
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <Notice icon={UI_ICONS.shield}>{a.mx_locked_note}</Notice>
    </div>
  );
}
