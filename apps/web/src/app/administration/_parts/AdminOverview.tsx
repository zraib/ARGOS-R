"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { initials } from "@/lib/data/users";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { StatTile } from "@/components/ui/StatTile";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { FLAGGABLE_KEYS, HREF, itemVisible, navItem, navLabel } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { ROLES, ROLE_ICONS } from "@/lib/roles";
import type { AuditVerification } from "@/lib/types";
import { type ApiUser, fullName } from "@/app/administration/utilisateurs/_parts/shared";
import { AccountDisc, DATA_LINE, DATA_STACK, Notice, Skeleton } from "@/app/administration/_parts/AdminUI";

/** Nombre de comptes « à traiter » montrés avant le renvoi vers la liste. */
const A_TRAITER_MAX = 5;

/**
 * Vue d'ensemble de l'administration : combien de comptes, dans quel état, qui
 * attend une action — et, pour qui règle la station, les modules désactivés
 * et l'intégrité du journal d'audit.
 *
 * Les comptes viennent du même appel que l'écran des utilisateurs ; ce bloc ne
 * fait que les compter.
 */
export function AdminOverview() {
  const t = useDict();
  const m = useModules();
  const a = m.admin;
  const f = useFormat();
  const ctx = useNavContext();
  const flags = useArgos((s) => s.flags);
  const apiConnected = useArgos((s) => s.apiConnected);

  const [users, setUsers] = useState<ApiUser[]>([]);
  const [etat, setEtat] = useState<"loading" | "ready" | "error">("loading");
  const [chain, setChain] = useState<AuditVerification | null>(null);

  // Les paramètres de la station ne concernent que qui peut les ouvrir.
  const reglages = navItem("settings");
  const voitStation = reglages !== null && itemVisible(reglages, ctx);

  const load = useCallback(async () => {
    setEtat("loading");
    try {
      const res = await api.listUsers();
      if (res.data) {
        setUsers(res.data);
        setEtat("ready");
      } else {
        setEtat("error");
      }
    } catch {
      setEtat("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!voitStation || !apiConnected) return;
    api
      .verifyAudit()
      .then((r) => r.data && setChain(r.data))
      .catch(() => {});
  }, [voitStation, apiConnected]);

  const chiffres = useMemo(() => {
    const actifs = users.filter((u) => u.status === "active").length;
    const demandes = users.filter((u) => u.resetRequestedAt);
    const codes = users.filter((u) => u.hasTempCode && !u.resetRequestedAt);
    const parRole = ROLES.map((r) => ({ role: r, n: users.filter((u) => u.roles.includes(r)).length }));
    return {
      total: users.length,
      actifs,
      inactifs: users.length - actifs,
      connectes: users.filter((u) => u.online).length,
      aTraiter: [...demandes, ...codes],
      demandes: demandes.length,
      parRole: parRole.filter((x) => x.n > 0).sort((x, y) => y.n - x.n),
      rolesVides: parRole.filter((x) => x.n === 0).length,
    };
  }, [users]);

  const coupes = FLAGGABLE_KEYS.filter((k) => flags[k] === false);

  if (etat === "error") {
    return (
      <Notice
        tone="danger"
        role="alert"
        action={
          <button type="button" className="btn-secondaire min-h-[36px] px-3 py-1 text-xs max-lg:min-h-[44px]" onClick={() => void load()}>
            <Icon path={UI_ICONS.refresh} size={13} />
            {a.retry}
          </button>
        }
      >
        {a.ov_error}
      </Notice>
    );
  }

  const charge = etat === "loading";
  const maxRole = Math.max(1, ...chiffres.parRole.map((x) => x.n));

  return (
    <section aria-label={a.ov_title} aria-busy={charge} className="flex flex-col gap-4">
      {charge ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[74px] rounded-card" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={a.ov_accounts} value={f.n(chiffres.total)} icon={UI_ICONS.users} tint="gray" />
          <StatTile
            label={a.ov_active}
            value={f.n(chiffres.actifs)}
            icon={UI_ICONS.check}
            tint="green"
            sub={chiffres.inactifs > 0 ? tpl(a.ov_inactive_n, { n: f.n(chiffres.inactifs) }) : undefined}
          />
          <StatTile label={a.ov_online} value={f.n(chiffres.connectes)} icon={UI_ICONS.activity} tint="gray" />
          <StatTile
            label={a.ov_todo}
            value={f.n(chiffres.aTraiter.length)}
            icon={UI_ICONS.key}
            tint={chiffres.demandes > 0 ? "amber" : "gray"}
            sub={chiffres.demandes > 0 ? tpl(a.ov_requests_n, { n: f.n(chiffres.demandes) }) : undefined}
          />
        </div>
      )}

      <div className={`grid gap-4 ${voitStation ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2"}`}>
        <Panel
          title={a.ov_by_role}
          subtitle={!charge && chiffres.rolesVides > 0 ? tpl(a.ov_roles_empty_n, { n: f.n(chiffres.rolesVides) }) : undefined}
        >
          {charge ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-6" />
              ))}
            </div>
          ) : chiffres.parRole.length === 0 ? (
            <p className="text-[13px] text-fg-2">{m.users.empty}</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {chiffres.parRole.map(({ role, n }) => (
                <li key={role} className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-[13px]">
                    <Icon path={ROLE_ICONS[role]} size={14} className="shrink-0 text-fg-3" />
                    <span className="min-w-0 flex-1 truncate text-fg">{m.roles[role]}</span>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-fg-2">{f.n(n)}</span>
                  </div>
                  <ProgressBar value={(n / maxRole) * 100} fill="bg-sec" height="h-1" />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={a.ov_todo}
          actions={
            <Link href={HREF.users} className="btn-discret min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]">
              {a.ov_open_users}
              <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.2} className="rtl:rotate-180" />
            </Link>
          }
          flush
        >
          {charge ? (
            <div className="flex flex-col gap-3 p-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-9" />
              ))}
            </div>
          ) : chiffres.aTraiter.length === 0 ? (
            <p className="flex items-start gap-2 p-4 text-[13px] leading-snug text-fg-2">
              <Icon path={UI_ICONS.check} size={15} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              {a.ov_todo_empty}
            </p>
          ) : (
            <ul className="divide-y divide-line/60">
              {chiffres.aTraiter.slice(0, A_TRAITER_MAX).map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                  <AccountDisc text={initials(fullName(u))} size={32} />
                  <div className={`${DATA_STACK} flex-1`}>
                    <span dir="auto" className={`${DATA_LINE} text-[13px] font-medium text-fg`}>
                      {fullName(u)}
                    </span>
                    <span dir="ltr" className={`${DATA_LINE} font-mono text-[11px] text-fg-3`}>
                      {u.matricule}
                    </span>
                  </div>
                  {u.resetRequestedAt ? (
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <Pill tone="amber" label={a.ov_todo_reset} size="sm" />
                      <span className="whitespace-nowrap text-[11px] tabular-nums text-fg-3">{f.dayTime(u.resetRequestedAt)}</span>
                    </span>
                  ) : (
                    <Pill tone="gray" label={a.ov_todo_code} size="sm" />
                  )}
                </li>
              ))}
              {chiffres.aTraiter.length > A_TRAITER_MAX && (
                <li className="px-4 py-2.5 text-xs text-fg-3">{tpl(a.ov_todo_more, { n: f.n(chiffres.aTraiter.length - A_TRAITER_MAX) })}</li>
              )}
            </ul>
          )}
        </Panel>

        {voitStation && (
          <Panel title={a.ov_station} className="lg:col-span-2 xl:col-span-1" flush>
            <div className="flex flex-col divide-y divide-line/60">
              <div className="flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-medium text-fg">{a.ov_modules_off}</h3>
                  <span className="whitespace-nowrap text-xs tabular-nums text-fg-2">
                    {tpl(a.ov_n_of_total, { n: f.n(coupes.length), total: f.n(FLAGGABLE_KEYS.length) })}
                  </span>
                </div>
                {coupes.length === 0 ? (
                  <p className="flex items-start gap-2 text-[13px] leading-snug text-fg-2">
                    <Icon path={UI_ICONS.check} size={15} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    {a.ov_modules_all_on}
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {coupes.map((k) => (
                      <li key={k} className="rounded-md border border-line-strong px-2 py-0.5 text-xs text-fg-2">
                        {navLabel(k, t)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-[13px] font-medium text-fg">
                    <Icon path={NAV_ICONS.reports} size={14} className="shrink-0 text-fg-3" />
                    {m.settings.audit_title}
                  </h3>
                  {chain && <Pill tone={chain.valid ? "green" : "red"} label={chain.valid ? m.settings.audit_intact : m.settings.audit_broken} />}
                </div>
                {chain && <p className="text-xs tabular-nums text-fg-2">{tpl(a.st_audit_count, { n: f.n(chain.count) })}</p>}
                <p className="text-[13px] leading-snug text-fg-2">{a.ov_audit_desc}</p>
                <Link href={`${HREF.settings}#audit`} className="btn-discret -ms-2 min-h-[32px] self-start px-2 py-1 text-xs max-lg:min-h-[44px]">
                  {a.ov_audit_open}
                  <Icon path={UI_ICONS.chevronRight} size={12} strokeWidth={2.2} className="rtl:rotate-180" />
                </Link>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </section>
  );
}
