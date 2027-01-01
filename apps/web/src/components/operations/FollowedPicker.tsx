"use client";

// ============================================================================
// IRIS — l'opération suivie, dans le bandeau des écrans d'Opérations (ADR 0089)
//
// Un seul choix pour toute la section : l'écran ouvert ne montre que cette
// opération, le suivant aussi. Il reste sous les yeux, coloré tant qu'il agit,
// et se retire d'un geste.
// ============================================================================

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { mosaicOrder } from "@/components/incidents/incidentView";
import { useFollowed } from "@/components/operations/useFollowed";
import { Icon } from "@/components/ui/Icon";
import { isActiveIncident } from "@/lib/derive";
import { UI_ICONS } from "@/lib/icons";
import { useArgos, useModules } from "@/lib/store";

export function FollowedPicker() {
  const p = useModules().pilotage.follow;
  const incidents = useArgos((s) => s.incidents);
  const follow = useArgos((s) => s.follow);
  const followed = useFollowed();
  // « Renforts », « Triage » depuis la fiche d'une opération : `?incident=INC-…` la fait suivre.
  const path = usePathname();
  const asked = useSearchParams().get("incident");
  useEffect(() => {
    if (asked) follow(asked);
  }, [asked, follow]);
  /** Changer d'opération referme la fiche ouverte : elle n'est pas de celle-ci. L'onglet reste. */
  const choose = (id: string | null) => {
    follow(id);
    const view = new URLSearchParams(window.location.search).get("vue");
    window.history.replaceState(null, "", view ? `${path}?vue=${view}` : path);
  };
  const open = useMemo(() => incidents.filter(isActiveIncident).sort(mosaicOrder), [incidents]);
  // Après la clôture, l'opération se documente encore : formulaires, rapports, communiqués.
  const closed = useMemo(() => incidents.filter((i) => i.st === "closed" && !i.archived).sort(mosaicOrder), [incidents]);
  // Une seule opération sous les yeux : il n'y a rien à choisir.
  if (!followed && open.length + closed.length < 2) return null;
  const option = (list: typeof open) => list.map((i) => <option key={i.id} value={i.id}>{`${i.id} · ${i.titre}`}</option>);
  return (
    <div className="flex min-w-0 shrink-0 items-center max-sm:max-w-[46%] sm:max-w-[22rem]">
      <label
        className={`relative flex h-8 min-w-0 items-center gap-2 rounded-full border ps-3 text-[13px] transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-[rgb(var(--focus))] max-lg:h-10 ${
          followed ? "rounded-e-none border-e-0 border-sec/40 bg-sec/10 pe-1.5 text-fg" : "border-line bg-surface pe-3 text-fg-2 hover:border-line-strong hover:text-fg"
        }`}
      >
        <Icon path={UI_ICONS.target} size={14} className="shrink-0 text-sec" />
        {followed && <span className="shrink-0 font-mono text-[11px] text-fg-2 max-sm:hidden">{followed.id}</span>}
        <span dir="auto" className="min-w-0 truncate font-medium">{followed ? followed.titre : p.all}</span>
        {!followed && <Icon path={UI_ICONS.caretDown} size={12} strokeWidth={2.4} className="shrink-0 text-fg-3" />}
        {/* Le choix natif couvre la pastille : au doigt, la liste est celle du téléphone. */}
        <select aria-label={p.label} value={followed?.id ?? ""} onChange={(e) => choose(e.target.value || null)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0">
          <option value="">{p.all}</option>
          {option(open)}
          {closed.length > 0 && <optgroup label={p.closed}>{option(closed)}</optgroup>}
        </select>
      </label>
      {followed && (
        <button
          type="button"
          onClick={() => choose(null)}
          title={p.clear}
          aria-label={p.clear}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-e-full border border-s-0 border-sec/40 bg-sec/10 text-fg-2 transition-colors hover:bg-sec/20 hover:text-fg max-lg:h-10 max-lg:w-10"
        >
          <Icon path={UI_ICONS.close} size={13} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}
