"use client";

// ============================================================================
// IRIS — le dispositif militaire d'un incident : qui conduit, qui tient le terrain
//
// À gauche le PC FAR, qui conduit et affecte ; à droite les PC tactiques, qui
// mettent en œuvre, un par zone. Chaque fonction a sa ligne, pourvue ou non :
// une fonction vide se voit, et se pourvoit de là par ceux qui le peuvent.
//
// Qui désigne qui est tranché par le serveur (le COIA compose les deux PC, le
// chef du PC tactique ses équipes) : la liste des officiers qu'il rend à ce
// compte dit seule quels gestes proposer.
// ============================================================================

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill, type Tone } from "@/components/ui/Pill";
import { api } from "@/lib/api";
import { FAR_SEATS, PCT_SEATS, farActive, farState, tacticalPosts, type CommandSeat, type FarState } from "@/lib/command";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { incidentHref } from "@/lib/nav";
import type { Role } from "@/lib/roles";
import { sideOfRole } from "@/lib/sides";
import { useArgos, useModules } from "@/lib/store";
import type { DeployableAccount, DeployedPost, Incident } from "@/lib/types";
import { useCan } from "@/lib/usePermissions";

export const STATE_TONE: Record<FarState, Tone> = { none: "gray", requested: "amber", active: "green", end_proposed: "amber", ended: "gray" };
/** Les responsables qu'on engage sur une opération, hors des postes de commandement. */
const ON_SITE: readonly Role[] = ["resp_shelter", "resp_equipment"];

export function DispositifPanel({ incident, className = "" }: { incident: Incident; className?: string }) {
  const m = useModules();
  const d = m.dispositif;
  const p = d.panel;
  const f = useFormat();
  const showToast = useArgos((s) => s.showToast);
  const loadDomain = useArgos((s) => s.loadDomain);
  const openCommand = useArgos((s) => s.openCommand);
  const windowOpen = useArgos((s) => s.commandWindow !== null);
  const mayDesignate = useCan("incidents:update");
  const mayCompose = useCan("command:create");
  // Celui qui valide sans pouvoir proposer attend quelqu'un : on lui dit qui, plutôt que de le laisser chercher un bouton.
  const mayValidate = useCan("closure:update");
  const mayPropose = useCan("closure:create");
  const civil = useArgos((s) => sideOfRole(s.role)) === "civil";
  const [posts, setPosts] = useState<DeployedPost[]>([]);
  const [officers, setOfficers] = useState<DeployableAccount[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [deployed, candidates] = await Promise.all([
      api.getDeployments(incident.id).catch(() => null),
      mayDesignate ? api.getDeployablePosts().catch(() => null) : null,
    ]);
    if (deployed?.data) setPosts(deployed.data);
    setOfficers(candidates?.data ?? []);
  }, [incident.id, mayDesignate]);
  // Relu quand la composition change et quand une fenêtre se referme : un responsable ajouté n'est pas sur la fiche.
  useEffect(() => {
    if (!windowOpen) void load();
  }, [load, incident.command, windowOpen]);

  const state = farState(incident);
  const far = incident.command?.far;
  const active = farActive(incident);
  const grounds = tacticalPosts(incident);
  const lead = far?.leadId;
  const cells = m.organisation.cells as Record<string, string>;
  const online = new Set(posts.filter((x) => x.online).map((x) => x.matricule));
  const mine = new Set(officers.map((o) => o.matricule));
  const open = incident.st !== "closed" && !incident.archived;
  const mayFill = (role: Role) => open && active && officers.some((o) => o.roles.includes(role));
  const seated = new Set([...(active ? (far?.seats ?? []) : []), ...grounds.flatMap((g) => g.seats)].map((s) => s.matricule));
  const others = posts.filter((x) => !seated.has(x.matricule));

  const withdraw = async (matricule: string, name: string) => {
    if (busy) return;
    setBusy(matricule);
    const res = await api.withdrawPost(incident.id, matricule).catch(() => null);
    setBusy(null);
    if (!res || !res.response.ok) return showToast(!res ? d.failure.network : res.response.status === 403 ? d.failure.denied : d.failure.conflict);
    showToast(tpl(p.withdrawn, { name }));
    await Promise.all([loadDomain({ ai: false }), load()]);
  };

  const person = (matricule: string, name: string): ReactNode => (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${online.has(matricule) ? "bg-emerald-500" : "bg-line-strong"}`} />
        <span className="sr-only">{online.has(matricule) ? p.online : p.offline}</span>
        <span dir="auto" className="line-clamp-2 min-w-0 text-sm font-medium leading-snug text-fg">{name}</span>
      </span>
      {mine.has(matricule) && open && !lead && (
        <button
          type="button"
          className="cible-tactile shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-fg-3 transition-colors hover:bg-danger-500/10 hover:text-red-700 disabled:opacity-40 dark:hover:text-danger-400"
          disabled={busy !== null}
          aria-label={tpl(p.withdraw_named, { name })}
          onClick={() => void withdraw(matricule, name)}
        >
          {p.withdraw}
        </button>
      )}
    </>
  );

  const seats = (list: readonly { key: string; role: Role }[], held: readonly CommandSeat[], postId?: string): ReactNode => (
    <ul className="flex flex-col divide-y divide-line">
      {list.map(({ role }) => {
        const here = held.filter((s) => s.role === role);
        return (
          <li key={role} className="grid grid-cols-1 gap-x-3 py-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:items-center">
            <span className="text-xs leading-snug text-fg-3">{cells[role] ?? m.roles[role]}</span>
            <div className="flex min-w-0 flex-col gap-1">
              {here.map((s) => (
                <div key={s.matricule} className="flex min-h-8 min-w-0 items-center gap-2">{person(s.matricule, s.name)}</div>
              ))}
              {here.length === 0 && (
                <div className="flex min-h-8 items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm text-fg-3">{p.vacant}</span>
                  {!lead && mayFill(role) && (
                    <button
                      type="button"
                      className="cible-tactile shrink-0 rounded-md border border-line-strong px-2 py-1 text-xs font-semibold text-fg-2 transition-colors hover:border-sec hover:text-sec"
                      aria-label={tpl(p.designate_named, { role: m.roles[role] })}
                      onClick={() => openCommand({ kind: "seat", incidentId: incident.id, roles: [role], ...(postId ? { postId } : {}) })}
                    >
                      {p.designate}
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  const block = (title: string, sub: string, icon: string, body: ReactNode, key?: string, tag?: string) => (
    <section key={key ?? title} className="min-w-0 rounded-xl border border-line bg-surface-2/40 p-3.5">
      <header className="mb-1 flex items-start gap-3">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sec/10 text-sec">
          <Icon path={icon} size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-fg">
            {title}
            {tag && <span dir="auto" className="rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-fg-2">{tag}</span>}
          </h3>
          <p className="text-xs leading-snug text-fg-3">{sub}</p>
        </div>
      </header>
      {body}
    </section>
  );

  const by = (text: string, act: { byName: string; at: string; note?: string }) => (
    <p className="text-sm leading-relaxed text-fg-2">
      {tpl(text, { name: act.byName })}
      <span className="text-fg-3"> · {f.when(act.at)}</span>
      {act.note && <span dir="auto" className="mt-1 block text-fg [text-align:match-parent]">« {act.note} »</span>}
    </p>
  );

  return (
    <Panel title={p.title} subtitle={p.subtitle} actions={<Pill tone={STATE_TONE[state]} label={p.state[state]} />} className={className}>
      <div className="flex flex-col gap-4">
        {state === "none" && <p className="text-sm leading-relaxed text-fg-2">{!mayCompose || !open ? p.none : civil ? p.none_ask : p.none_compose}</p>}
        {state === "requested" && incident.command?.requested && by(p.requested, incident.command.requested)}
        {state === "end_proposed" && far?.endProposed && by(p.end_proposed, far.endProposed)}
        {state === "ended" && far?.ended && by(p.ended, far.ended)}
        {state === "ended" && open && <p className="text-sm leading-relaxed text-fg-2">{p.none}</p>}
        {active && far && !far.endProposed && by(p.activated, far.activated)}
        {active && lead && (
          <Link href={incidentHref(lead)} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-sec underline-offset-2 hover:underline">
            <Icon path={UI_ICONS.shield} size={14} />
            {tpl(p.led_by, { id: lead })}
          </Link>
        )}
        {active && far && (
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {block(p.far, p.far_sub, UI_ICONS.shield, seats(FAR_SEATS, far.seats))}
            <div className="flex min-w-0 flex-col gap-3">
              {grounds.length === 0
                ? block(p.tactical, p.tactical_sub, NAV_ICONS.map, <p className="py-2 text-sm text-fg-3">{p.tactical_none}</p>)
                : grounds.map((g) => block(p.tactical, p.tactical_sub, NAV_ICONS.map, seats(PCT_SEATS, g.seats, g.id), g.id, g.zone || p.whole))}
            </div>
          </div>
        )}
        {(others.length > 0 || (open && officers.some((o) => o.roles.some((r) => ON_SITE.includes(r as Role))))) && (
          <section>
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-3">{p.others}</h3>
                <p className="text-xs text-fg-3">{p.others_hint}</p>
              </div>
              {open && ON_SITE.some((r) => officers.some((o) => o.roles.includes(r))) && (
                <button
                  type="button"
                  className="btn-secondaire cible-tactile text-xs"
                  onClick={() => openCommand({ kind: "seat", incidentId: incident.id, roles: ON_SITE.filter((r) => officers.some((o) => o.roles.includes(r))) })}
                >
                  <Icon path={UI_ICONS.plus} size={13} />
                  {p.add_other}
                </button>
              )}
            </div>
            {others.length > 0 && (
              <ul className="grid gap-1.5 md:grid-cols-2">
                {others.map((x) => (
                  <li key={x.matricule} className="flex min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5">
                    {person(x.matricule, x.nom)}
                    <span className="hidden shrink-0 text-xs text-fg-3 sm:inline">{x.roles.map((r) => m.roles[r as Role] ?? r).join(", ")}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {open && mayValidate && !mayPropose && !incident.closure?.proposed && (
          <p className="border-t border-line pt-3 text-xs leading-relaxed text-fg-3">{d.closure.to_propose}</p>
        )}
      </div>
    </Panel>
  );
}
