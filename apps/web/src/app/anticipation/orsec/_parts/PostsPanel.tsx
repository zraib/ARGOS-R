"use client";

// ============================================================================
// IRIS — organigramme du commandement et officiers de permanence
//
// Deux listes « fonction → titulaire » tenues par le serveur. Un compte qui
// détient `orsec:update` les modifie sur place ; l'enregistrement envoie la
// liste entière, dans l'ordre affiché, et le serveur la rend telle qu'il la garde.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { UI_ICONS } from "@/lib/icons";
import { ROLE_GROUPS } from "@/lib/roles";
import type { OrsecPost } from "@/lib/orsec";
import type { OrsecPostBody } from "@/lib/api-client";
import { FIELD, ICON_BTN, Notice } from "@/app/administration/_parts/AdminUI";
import { failureText } from "./failure";

/** Bornes du serveur (`ORSEC_LIMITS`) : 30 lignes, 120 caractères par champ. */
const MAX_ROWS = 30;
const MAX_CHARS = 120;

/** Les fonctions qui commandent : l'administration et les responsables d'entité n'y figurent pas. */
const FONCTIONS = ROLE_GROUPS.filter((g) => g.key !== "station" && g.key !== "responsables").flatMap((g) => [...g.roles]);

interface Row {
  /** Clé React stable, y compris pour une ligne pas encore enregistrée. */
  key: string;
  id?: string;
  role: string;
  name: string;
}

let compteur = 0;
const nouvelleCle = () => `new-${++compteur}`;

export function PostsPanel({
  title,
  list,
  posts,
  canManage,
  empty,
  layout,
  className,
}: {
  title: string;
  list: "organisation" | "duty";
  posts: OrsecPost[];
  canManage: boolean;
  empty: string;
  /** `list` : une colonne (organigramme) ; `grid` : des cartes (permanence). */
  layout: "list" | "grid";
  className?: string;
}) {
  const m = useModules();
  const a = m.anticipation.orsec;
  const saveOrsecPosts = useArgos((s) => s.saveOrsecPosts);
  const showToast = useArgos((s) => s.showToast);
  const uid = useId();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const editing = rows !== null;

  const ouvrir = () => {
    setErreur(null);
    setRows(posts.length ? posts.map((p) => ({ key: p.id, id: p.id, role: p.role, name: p.name })) : [{ key: nouvelleCle(), role: "", name: "" }]);
  };
  const fermer = () => {
    setRows(null);
    setErreur(null);
  };
  const changer = (key: string, patch: Partial<Row>) => setRows((r) => r?.map((x) => (x.key === key ? { ...x, ...patch } : x)) ?? r);

  const enregistrer = async () => {
    if (!rows) return;
    // Une ligne laissée vide est ignorée ; une ligne à moitié remplie est une erreur.
    const remplies = rows
      .map((r) => ({ ...r, role: r.role.trim(), name: r.name.trim() }))
      .filter((r) => r.role || r.name);
    if (remplies.some((r) => !r.role || !r.name)) {
      setErreur(a.err_rows);
      return;
    }
    const corps: OrsecPostBody[] = remplies.map((r) => (r.id ? { id: r.id, role: r.role, name: r.name } : { role: r.role, name: r.name }));
    setSaving(true);
    setErreur(null);
    const res = await saveOrsecPosts(list, corps);
    setSaving(false);
    if (res.ok) {
      fermer();
      showToast(a.saved);
    } else {
      setErreur(failureText(res.reason, a));
    }
  };

  const action =
    canManage && !editing ? (
      <button type="button" className="btn-discret min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={ouvrir}>
        <Icon path={UI_ICONS.edit} size={13} />
        {a.edit}
      </button>
    ) : undefined;

  return (
    <Panel title={title} actions={action} className={className}>
      {editing ? (
        <div className="flex flex-col gap-3">
          {/* En-têtes de colonnes, une fois pour toutes, au-dessus des lignes. */}
          <div aria-hidden className="hidden grid-cols-[1fr_1fr_auto] gap-2 text-[11px] font-medium uppercase tracking-wider text-fg-3 sm:grid">
            <span>{a.field_role}</span>
            <span>{a.field_name}</span>
            <span className="w-8" />
          </div>
          {/* Les fonctions de l'organisation ORSEC, proposées à la frappe ; une autre reste possible. */}
          <datalist id={`${uid}-fonctions`}>
            {FONCTIONS.map((r) => (
              <option key={r} value={m.roles[r]} />
            ))}
          </datalist>
          <ol className="flex flex-col gap-2.5 sm:gap-2">
            {rows.map((r, i) => {
              const n = i + 1;
              const ligne = tpl(a.row_label, { n });
              return (
                // Sur téléphone, la fonction et son titulaire s'empilent : un
                // cadre par ligne les garde ensemble, à côté de leur corbeille.
                <li key={r.key} className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-1.5 rounded-lg border border-line/60 p-2 sm:grid-cols-[1fr_1fr_auto] sm:gap-y-2 sm:border-0 sm:p-0">
                  <input
                    id={`${uid}-role-${r.key}`}
                    className={`${FIELD} w-full`}
                    dir="auto"
                    list={`${uid}-fonctions`}
                    value={r.role}
                    maxLength={MAX_CHARS}
                    placeholder={a.field_role}
                    aria-label={`${a.field_role}, ${ligne}`}
                    onChange={(e) => changer(r.key, { role: e.target.value })}
                  />
                  <input
                    className={`${FIELD} col-start-1 w-full sm:col-start-auto`}
                    dir="auto"
                    value={r.name}
                    maxLength={MAX_CHARS}
                    placeholder={a.field_name}
                    aria-label={`${a.field_name}, ${ligne}`}
                    onChange={(e) => changer(r.key, { name: e.target.value })}
                  />
                  <button
                    type="button"
                    className={`${ICON_BTN} col-start-2 row-span-2 row-start-1 self-center hover:text-red-700 sm:col-start-auto sm:row-span-1 sm:row-start-auto dark:hover:text-danger-400`}
                    aria-label={tpl(a.remove_row, { n })}
                    title={tpl(a.remove_row, { n })}
                    onClick={() => setRows((x) => x?.filter((y) => y.key !== r.key) ?? x)}
                  >
                    <Icon path={UI_ICONS.trash} size={15} />
                  </button>
                </li>
              );
            })}
          </ol>
          <div>
            <button
              type="button"
              className="btn-discret min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]"
              disabled={rows.length >= MAX_ROWS}
              onClick={() => setRows((x) => [...(x ?? []), { key: nouvelleCle(), role: "", name: "" }])}
            >
              <Icon path={UI_ICONS.plus} size={13} />
              {a.add_row}
            </button>
            {rows.length >= MAX_ROWS && <p className="mt-1 text-xs text-fg-3">{tpl(a.rows_max, { max: MAX_ROWS })}</p>}
          </div>
          {erreur && (
            <Notice tone="danger" icon={UI_ICONS.alert} role="alert">
              {erreur}
            </Notice>
          )}
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-3 sm:flex-row sm:justify-end">
            <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={fermer} disabled={saving}>
              {a.cancel}
            </button>
            <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => void enregistrer()} disabled={saving} aria-busy={saving}>
              {a.save}
            </button>
          </div>
        </div>
      ) : posts.length === 0 ? (
        <EmptyState label={empty} />
      ) : layout === "list" ? (
        <ul className="flex flex-col">
          {posts.map((o) => (
            <li key={o.id} className="flex items-center gap-3 border-b border-line/60 py-2.5 first:pt-0 last:border-b-0 last:pb-0">
              <Avatar nom={o.name} size={32} />
              <div className="min-w-0">
                <div dir="auto" className="break-words text-[13px] font-semibold leading-snug text-fg">{o.name}</div>
                <div dir="auto" className="break-words text-xs leading-snug text-fg-2">{o.role}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <Avatar nom={d.name} size={32} />
              <div className="min-w-0">
                <div dir="auto" className="break-words text-[13px] font-semibold leading-snug text-fg">{d.name}</div>
                <div dir="auto" className="break-words text-xs leading-snug text-fg-2">{d.role}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
