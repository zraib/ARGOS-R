"use client";

import { useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { POST_DRAG_MIME, POST_FILL, pickGroups, type PickItem } from "@/lib/posts";
import { isOnlineAs } from "@/lib/responsibles";
import { SwitchRow } from "@/components/map/parts/Switch";
import { PanelBody } from "@/components/map/parts/Panel";
import { Encart } from "@/components/map/parts/simui";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { MAP_FIELD } from "@/lib/map/overlay";
import type { PostKind } from "@/lib/types";

// ============================================================================
// Boîte à outils du mode édition (lot #12) — Super Administrateur seulement.
//
// Il n'y a pas UN PC OPÉRATIONNEL, UN PC TACTIQUE, UNE cellule : il y en a plusieurs, et
// plusieurs abris, plusieurs parcs. La boîte liste donc les INSTANCES, par
// nature — chaque compte tenant le rôle (avec l'opération qu'il sert déjà),
// chaque abri, chaque parc — et dit pour chacune si elle est disponible,
// déployée ailleurs, ou déjà posée. Deux gestes pour poser, parce que le
// glisser-déposer HTML5 n'existe pas au doigt : glisser le chip sur la carte,
// OU le choisir (il s'arme) puis cliquer la carte.
// ============================================================================

export function postKindLabel(kind: PostKind, t: ReturnType<typeof useDict>, m: ReturnType<typeof useModules>): string {
  return kind === "shelter" ? t.post_kind_shelter : kind === "equipment" ? t.post_kind_equipment : m.roles[kind];
}

export function PostToolbox() {
  const t = useDict();
  const m = useModules();
  const f = useFormat();
  const mapEdit = useArgos((s) => s.mapEdit);
  const setMapEdit = useArgos((s) => s.setMapEdit);
  const armedPost = useArgos((s) => s.armedPost);
  const armPost = useArgos((s) => s.armPost);
  const accounts = useArgos((s) => s.deployable);
  const loadDeployable = useArgos((s) => s.loadDeployable);
  const shelters = useArgos((s) => s.shelters);
  const units = useArgos((s) => s.units);
  const posts = useArgos((s) => s.posts);
  const online = useArgos((s) => s.rtOnline);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});

  // Les comptes déployables se lisent quand le mode s'allume — pas avant :
  // la liste n'a de sens que pour qui va poser.
  useEffect(() => {
    if (mapEdit) void loadDeployable();
  }, [mapEdit, loadDeployable]);

  const groups = useMemo(() => pickGroups({ accounts, shelters, units, posts }, t.post_kind_equipment), [accounts, shelters, units, posts, t.post_kind_equipment]);
  const q = query.trim().toLocaleLowerCase("fr");
  const matches = (i: PickItem) => !q || `${i.pick.title} ${i.sub ?? ""}`.toLocaleLowerCase("fr").includes(q);
  const isArmed = (i: PickItem) => !!armedPost && armedPost.kind === i.pick.kind && armedPost.matricule === i.pick.matricule && armedPost.entityId === i.pick.entityId;

  return (
    <PanelBody>
      <div className="flex flex-col gap-1">
        <SwitchRow label={<span className="font-semibold">{t.map_edit_mode}</span>} on={mapEdit} onToggle={() => setMapEdit(!mapEdit)} />
        <p className="text-[12px] leading-snug text-fg-2">{t.map_edit_hint}</p>
      </div>

      {mapEdit && armedPost && (
        <Encart role="status">
          {t.map_edit_armed} — <bdi className="font-semibold text-fg">{armedPost.title}</bdi>
        </Encart>
      )}

      {mapEdit && (
        <>
          <input className={MAP_FIELD} type="search" placeholder={t.post_search} aria-label={t.post_search} value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex flex-col">
            {groups.map((g) => {
              const items = g.items.filter(matches);
              const libres = g.items.filter((i) => !i.placedOn && !i.deployedOn).length;
              const ouvert = open[g.kind] ?? (!!q || g.items.length <= 4);
              return (
                <section key={g.kind} className="border-t border-line py-1.5 first:border-t-0 first:pt-0">
                  <button
                    type="button"
                    onClick={() => setOpen((o) => ({ ...o, [g.kind]: !ouvert }))}
                    aria-expanded={ouvert}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md text-start transition-colors hover:text-accent lg:min-h-8"
                  >
                    <Icon path={UI_ICONS.caretDown} size={10} strokeWidth={2.5} className={`shrink-0 text-fg-3 transition-transform motion-reduce:transition-none ${ouvert ? "" : "-rotate-90 rtl:rotate-90"}`} />
                    <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-fg/30" style={{ background: POST_FILL[g.kind] }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{postKindLabel(g.kind, t, m)}</span>
                    <span className="shrink-0 text-[11.5px] tabular-nums text-fg-3">
                      {tpl(m.carte.post_free, { n: f.n(libres), total: f.n(g.items.length) })}
                    </span>
                  </button>
                  {ouvert && (
                    <div className="mt-1 flex flex-col gap-1.5">
                      {items.length === 0 && <p className="ps-5 text-[12px] text-fg-3">{t.post_none_kind}</p>}
                      {items.map((i) => {
                        const key = i.pick.matricule ?? i.pick.entityId ?? i.pick.title;
                        const armed = isArmed(i);
                        const inactif = !!i.placedOn;
                        // Présent sous CE rôle : connecté sous un autre de ses rôles, on ne tient pas ce poste.
                        const present = !!i.pick.matricule && isOnlineAs(online, i.pick.matricule, g.kind);
                        return (
                          <button
                            key={key}
                            type="button"
                            draggable={!inactif}
                            disabled={inactif}
                            title={i.placedOn ? `${t.post_placed_on} ${i.placedOn}` : i.deployedOn ? `${t.post_deployed_on} ${i.deployedOn}` : undefined}
                            onDragStart={(e) => {
                              e.dataTransfer.setData(POST_DRAG_MIME, JSON.stringify(i.pick));
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            onClick={() => armPost(armed ? null : i.pick)}
                            aria-pressed={armed}
                            className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-start transition-colors ${
                              inactif
                                ? "cursor-not-allowed border-line bg-surface-2 opacity-60"
                                : armed
                                  ? "cursor-grab border-accent/60 bg-accent-fill/20 active:cursor-grabbing"
                                  : "cursor-grab border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3 active:cursor-grabbing"
                            }`}
                          >
                            {i.pick.matricule && (
                              // Présent : pastille pleine ; absent : pastille creuse — la forme double la couleur.
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${present ? "bg-emerald-500" : "border border-fg-3"}`}
                                role="img"
                                aria-label={present ? t.cm_online : t.cm_offline}
                              />
                            )}
                            <span className="min-w-0 flex-1">
                              <span dir="auto" className={`block truncate text-left text-[13px] font-semibold rtl:text-right ${armed ? "text-accent" : "text-fg"}`}>
                                {i.pick.title}
                              </span>
                              <span className="block truncate text-[11.5px] text-fg-3">
                                {i.placedOn
                                  ? `${t.post_placed_on} ${i.placedOn}`
                                  : i.deployedOn
                                    ? `${t.post_deployed_on} ${i.deployedOn}`
                                    : (i.sub ?? t.post_available)}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
    </PanelBody>
  );
}
