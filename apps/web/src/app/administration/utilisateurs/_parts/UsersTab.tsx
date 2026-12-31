"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Pill } from "@/components/ui/Pill";
import { Modal } from "@/components/ui/Modal";
import { StatTile } from "@/components/ui/StatTile";
import { Table, TD, TR } from "@/components/ui/Table";
import { UI_ICONS } from "@/lib/icons";
import { RoleOptions } from "@/components/roles/RoleOptions";
import { assignableRoles, isSuperAdmin, type Role } from "@/lib/roles";
import { initials } from "@/lib/data/users";
import { type ApiUser, fullName } from "@/app/administration/utilisateurs/_parts/shared";
import { RoleChips } from "@/app/administration/utilisateurs/_parts/RoleChips";
import { CodeCell } from "@/app/administration/utilisateurs/_parts/CodeCell";
import { RowActions } from "@/app/administration/utilisateurs/_parts/RowActions";
import { SummaryRow } from "@/app/administration/utilisateurs/_parts/SummaryRow";
import { UserForm } from "@/app/administration/utilisateurs/_parts/UserForm";
import { AccountDisc, DATA_LINE, DATA_STACK, FIELD, Notice, PresenceDot, Skeleton } from "@/app/administration/_parts/AdminUI";
import { issueDe, messageEchec } from "@/app/administration/_parts/appels";

/** Filtre de statut de la barre d'outils. */
type Statut = "all" | "active" | "inactive" | "pending";

/** Commande de la barre d'outils : même hauteur pour toutes, 44 px au doigt. */
const OUTIL = "h-10 max-lg:h-11";

// ===========================================================================
// Onglet Utilisateurs (données depuis l'API)
// ===========================================================================
export function UsersTab({ creatorRole, currentMatricule }: { creatorRole: Role; currentMatricule: string | null }) {
  const m = useModules();
  const a = m.admin;
  const f = useFormat();
  const showToast = useArgos((s) => s.showToast);
  // Une demande « mot de passe oublié » arrive par la cloche : la liste se
  // relit pour la montrer, sans attendre un rafraîchissement.
  const resetNotices = useArgos((s) => s.rtNotices.filter((n) => n.kind === "password_reset_requested").length);

  const [users, setUsers] = useState<ApiUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [statut, setStatut] = useState<Statut>("all");
  const [roleFiltre, setRoleFiltre] = useState<Role | "all">("all");
  const [codes, setCodes] = useState<Record<string, string>>({});
  // Pop-up récapitulatif des identifiants à remettre : compte créé, ou code
  // provisoire régénéré — même geste de remise, même écran.
  const [recap, setRecap] = useState<{ user: ApiUser; code: string; mode: "created" | "reset" } | null>(null);
  const [form, setForm] = useState<{ mode: "create" } | { mode: "edit"; user: ApiUser } | null>(null);
  const [confirmDel, setConfirmDel] = useState<ApiUser | null>(null);
  const [confirmReset, setConfirmReset] = useState<ApiUser | null>(null);
  const uid = useId();

  const superAdmin = isSuperAdmin(creatorRole);
  const adminRoles = assignableRoles("admin");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listUsers();
      if (res.data) setUsers(res.data);
      setFailed(!res.data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Relecture à chaque nouvelle demande reçue — pas au montage, `load` s'en charge.
  const premiereAlerte = useRef(true);
  useEffect(() => {
    if (premiereAlerte.current) {
      premiereAlerte.current = false;
      return;
    }
    void load();
  }, [resetNotices, load]);

  const manageable = (u: ApiUser) =>
    !u.builtin && (superAdmin || u.roles.every((r) => adminRoles.includes(r)));

  // Les comptes qui appellent à l'aide passent en tête : c'est ce que
  // l'administrateur vient chercher quand la cloche l'a mené ici.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const liste = users.filter((u) => {
      if (q && !u.matricule.toLowerCase().includes(q) && !fullName(u).toLowerCase().includes(q)) return false;
      if (statut === "active" && u.status !== "active") return false;
      if (statut === "inactive" && u.status === "active") return false;
      if (statut === "pending" && !u.resetRequestedAt) return false;
      if (roleFiltre !== "all" && !u.roles.includes(roleFiltre)) return false;
      return true;
    });
    return [...liste].sort((x, y) => Number(!!y.resetRequestedAt) - Number(!!x.resetRequestedAt));
  }, [users, query, statut, roleFiltre]);
  const enAttente = useMemo(() => users.filter((u) => u.resetRequestedAt).length, [users]);
  const chiffres = useMemo(() => {
    const actifs = users.filter((u) => u.status === "active").length;
    return {
      actifs,
      inactifs: users.length - actifs,
      connectes: users.filter((u) => u.online).length,
      codes: users.filter((u) => u.hasTempCode).length,
    };
  }, [users]);
  const filtre = query.trim() !== "" || statut !== "all" || roleFiltre !== "all";
  // Lecture manquée sans rien à montrer : l'encart d'échec parle seul. Des
  // tuiles à zéro et « aucun compte » diraient ce qu'on ne sait pas.
  const illisible = failed && !loading && users.length === 0;
  const effacerFiltres = () => {
    setQuery("");
    setStatut("all");
    setRoleFiltre("all");
  };

  /**
   * Demande au serveur le code provisoire d'un compte. Rend `null` s'il n'en a
   * plus ; si la lecture échoue, un message le dit.
   */
  const lireCode = async (u: ApiUser): Promise<string | null> => {
    const issue = await issueDe(() => api.revealUserCode(u.id));
    if (!issue.ok) {
      showToast(a.us_code_error);
      return null;
    }
    return (issue.data as { tempPassword?: string | null } | undefined)?.tempPassword || null;
  };

  const reveal = async (u: ApiUser) => {
    if (codes[u.id]) {
      setCodes((s) => { const n = { ...s }; delete n[u.id]; return n; });
      return;
    }
    const code = await lireCode(u);
    if (code) setCodes((s) => ({ ...s, [u.id]: code }));
  };

  /** Copie un texte dans le presse-papiers (confirmation par toast). */
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(m.users.copied_toast);
    } catch {
      /* presse-papiers indisponible (permissions navigateur) */
    }
  };

  /**
   * Copie le mot de passe provisoire d'un compte SANS l'afficher : s'il n'a pas
   * encore été révélé, il est demandé à l'API à la volée.
   */
  const copyUserCode = async (u: ApiUser) => {
    const code = codes[u.id] || (await lireCode(u));
    if (!code) return;
    await copyText(code);
  };

  // Activer, désactiver, supprimer : le message de réussite n'est donné que
  // si le serveur a confirmé ; sinon la phrase d'échec dit quoi faire. La
  // liste est relue dans les deux cas : elle montre l'état réel du compte.
  const toggleActive = async (u: ApiUser, active: boolean) => {
    const issue = await issueDe(() => api.setUserActive(u.id, active));
    showToast(issue.ok ? m.users.activated_toast : messageEchec(a, issue.code));
    void load();
  };

  const doDelete = async (u: ApiUser) => {
    const issue = await issueDe(() => api.deleteUser(u.id));
    setConfirmDel(null);
    showToast(issue.ok ? m.users.deleted_toast : messageEchec(a, issue.code));
    void load();
  };

  /**
   * Régénère le code provisoire : l'ancien mot de passe cesse de valoir, le
   * compte repasse par le premier login. Le code n'est montré qu'ici, une
   * fois, à remettre par un canal sûr — comme à la création.
   */
  const doReset = async (u: ApiUser) => {
    const issue = await issueDe(() => api.resetUserCode(u.id));
    setConfirmReset(null);
    if (!issue.ok) {
      // Rien n'a été régénéré : l'ancien mot de passe vaut toujours.
      showToast(messageEchec(a, issue.code));
      return;
    }
    const code = issue.data?.tempPassword;
    if (!code) {
      // Régénéré, mais la réponse ne porte pas le code : la liste relue
      // permet de le révéler depuis la ligne du compte.
      showToast(a.us_code_error);
      void load();
      return;
    }
    setCodes((s) => ({ ...s, [u.id]: code }));
    setRecap({ user: u, code, mode: "reset" });
    void load();
  };

  /** Pastille « réinitialisation demandée », avec le jour et l'heure de la demande. */
  const demande = (u: ApiUser) =>
    u.resetRequestedAt ? (
      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5" title={m.users.reset_requested_hint}>
        <Pill tone="amber" label={m.users.reset_requested} size="sm" />
        <span className="whitespace-nowrap text-[11px] tabular-nums text-fg-3">{f.dayTime(u.resetRequestedAt)}</span>
      </span>
    ) : null;

  /** Le compte : initiales, présence, nom, identifiant et grade. */
  const identite = (u: ApiUser, isSelf: boolean, enLigne: boolean) => (
    <>
      <AccountDisc text={initials(fullName(u))}>
        <PresenceDot online={u.online} label={u.online ? m.users.online : m.users.offline} />
      </AccountDisc>
      <div className="min-w-0 flex-1">
        <div className={`flex items-center gap-1.5 font-medium text-fg ${enLigne ? "" : "flex-wrap text-sm"}`}>
          <span dir="auto" className={enLigne ? "truncate" : "min-w-0 break-words"}>
            {fullName(u)}
          </span>
          {isSelf && <span className="shrink-0 text-[11px] font-normal text-fg-3">({m.users.you})</span>}
        </div>
        {/* Identifiant et grade : une suite latine, lue de gauche à droite et
            calée au début de la ligne. Seul l'identifiant est en chasse fixe. */}
        <div className="flex text-[11px] text-fg-3">
          <span dir="ltr" className={enLigne ? "truncate" : "min-w-0 break-all"}>
            <span className="font-mono">{u.matricule}</span>
            {u.grade ? ` · ${u.grade}` : ""}
          </span>
        </div>
      </div>
    </>
  );

  const actions = (u: ApiUser, active: boolean, isSelf: boolean) => {
    const canManage = manageable(u);
    return (
      <RowActions
        name={fullName(u)}
        active={active}
        showPower={superAdmin && !u.builtin && !isSelf}
        canManage={canManage}
        canReset={canManage && !isSelf}
        resetPending={!!u.resetRequestedAt}
        canDelete={canManage && !isSelf}
        onToggleActive={(next) => void toggleActive(u, next)}
        onReset={() => setConfirmReset(u)}
        onEdit={() => setForm({ mode: "edit", user: u })}
        onDelete={() => setConfirmDel(u)}
      />
    );
  };

  const code = (u: ApiUser) => (
    <CodeCell hasCode={u.hasTempCode} code={codes[u.id]} name={fullName(u)} onReveal={() => void reveal(u)} onCopy={() => void copyUserCode(u)} />
  );

  /** Rappel du compte visé par une confirmation. */
  const cible = (u: ApiUser) => (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
      <AccountDisc text={initials(fullName(u))} />
      <div className={DATA_STACK}>
        <span dir="auto" className="max-w-full break-words text-sm font-medium text-fg">
          {fullName(u)}
        </span>
        <span dir="ltr" className="max-w-full break-all font-mono text-[11px] text-fg-3">
          {u.matricule}
        </span>
      </div>
    </div>
  );

  const vide = (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center" role="status">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-3 text-fg-3">
        <Icon path={UI_ICONS.users} size={18} />
      </span>
      <p className="text-sm text-fg-2">{filtre ? a.us_none_match : tpl(a.us_empty, { action: m.users.new_user })}</p>
      {filtre && (
        <button type="button" className="btn-discret min-h-[36px] text-xs max-lg:min-h-[44px]" onClick={effacerFiltres}>
          {a.us_clear_filters}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Repères : combien de comptes, dans quel état. */}
      {!illisible && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy={loading}>
          {loading && users.length === 0 ? (
            [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] rounded-card" />)
          ) : (
            <>
              <StatTile label={a.ov_accounts} value={f.n(users.length)} icon={UI_ICONS.users} tint="gray" />
              <StatTile
                label={a.ov_active}
                value={f.n(chiffres.actifs)}
                icon={UI_ICONS.check}
                tint="green"
                sub={chiffres.inactifs > 0 ? tpl(a.ov_inactive_n, { n: f.n(chiffres.inactifs) }) : undefined}
              />
              <StatTile label={a.ov_online} value={f.n(chiffres.connectes)} icon={UI_ICONS.activity} tint="gray" />
              <StatTile
                label={a.us_codes}
                value={f.n(chiffres.codes)}
                icon={UI_ICONS.key}
                tint={enAttente > 0 ? "amber" : "gray"}
                sub={enAttente > 0 ? tpl(a.ov_requests_n, { n: f.n(enAttente) }) : undefined}
              />
            </>
          )}
        </div>
      )}

      {/* Barre d'outils : recherche, filtres, puis l'action principale au bout.
          Sous `sm` chaque commande prend la largeur — côte à côte elles se
          seraient réduites à une centaine de pixels. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 basis-full sm:max-w-[300px] sm:flex-1 sm:basis-56">
          <Icon path={UI_ICONS.search} size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-fg-3" />
          <input
            type="search"
            className={`${FIELD} ${OUTIL} py-0 ps-9`}
            placeholder={m.users.search}
            aria-label={m.users.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="sr-only" htmlFor={`${uid}-statut`}>
          {m.users.col_status}
        </label>
        <select
          id={`${uid}-statut`}
          className={`${FIELD} ${OUTIL} min-w-0 flex-1 basis-36 py-0 sm:w-auto sm:flex-none`}
          value={statut}
          onChange={(e) => setStatut(e.target.value as Statut)}
        >
          <option value="all">{a.us_status_all}</option>
          <option value="active">{m.users.status_active}</option>
          <option value="inactive">{m.users.status_inactive}</option>
          <option value="pending">{m.users.reset_requested}</option>
        </select>
        <label className="sr-only" htmlFor={`${uid}-role`}>
          {m.users.col_roles}
        </label>
        <select
          id={`${uid}-role`}
          className={`${FIELD} ${OUTIL} min-w-0 flex-1 basis-36 py-0 sm:w-auto sm:max-w-[220px] sm:flex-none`}
          value={roleFiltre}
          onChange={(e) => setRoleFiltre(e.target.value as Role | "all")}
        >
          <option value="all">{a.us_role_all}</option>
          <RoleOptions />
        </select>
        <button type="button" className={`btn-primaire ${OUTIL} w-full py-0 text-sm sm:ms-auto sm:w-auto`} onClick={() => setForm({ mode: "create" })}>
          <Icon path={UI_ICONS.plus} size={15} />
          {m.users.new_user}
        </button>
      </div>

      {enAttente > 0 && (
        <Notice
          tone="warn"
          icon={UI_ICONS.key}
          role="status"
          action={
            statut !== "pending" ? (
              <button type="button" className="btn-discret min-h-[32px] px-2 py-1 text-xs max-lg:min-h-[44px]" onClick={() => setStatut("pending")}>
                {a.us_show_pending}
              </button>
            ) : undefined
          }
        >
          <span className="font-medium">{tpl(a.us_pending_n, { n: f.n(enAttente) })}</span>
        </Notice>
      )}

      {failed && !loading && (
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
      )}

      {!loading && filtre && filtered.length > 0 && (
        <p className="-mb-2 text-xs text-fg-3" role="status">
          {tpl(a.us_shown, { n: f.n(filtered.length), total: f.n(users.length) })}
        </p>
      )}

      {/* Tableau : à partir de `md`, six colonnes redeviennent lisibles. */}
      <div className="hidden md:block">
        {loading && users.length === 0 ? (
          <div className="carte flex flex-col gap-3 p-4" aria-busy>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : illisible ? null : filtered.length === 0 ? (
          <div className="carte">{vide}</div>
        ) : (
          <Table
            caption={a.ov_accounts}
            headers={[
              m.users.col_user,
              m.users.col_phone,
              m.users.col_roles,
              m.users.col_status,
              m.users.col_code,
              <span key="actions" className="block text-end">
                {m.users.col_actions}
              </span>,
            ]}
          >
            {filtered.map((u) => {
              const active = u.status === "active";
              const isSelf = currentMatricule != null && u.matricule === currentMatricule;
              return (
                <tr key={u.id} className={TR}>
                  <td className={TD}>
                    <div className="flex max-w-[280px] items-center gap-3">{identite(u, isSelf, true)}</div>
                  </td>
                  <td className={TD}>
                    {u.phone ? (
                      <span className="whitespace-nowrap font-mono text-xs text-fg-2" dir="ltr">
                        {u.phone}
                      </span>
                    ) : (
                      <span className="text-fg-3">—</span>
                    )}
                  </td>
                  <td className={TD}>
                    <div className="max-w-[260px]">
                      <RoleChips roles={u.roles} fonction={u.fonction} />
                    </div>
                  </td>
                  <td className={TD}>
                    <div className="flex flex-col items-start gap-1">
                      <Pill tone={active ? "green" : "gray"} label={active ? m.users.status_active : m.users.status_inactive} />
                      {u.activatedByAdmin && u.hasTempCode && <span className="whitespace-nowrap text-[11px] text-fg-3">{m.users.admin_activated}</span>}
                      {demande(u)}
                    </div>
                  </td>
                  <td className={TD}>{code(u)}</td>
                  <td className={TD}>
                    <div className="flex items-center justify-end gap-0.5">{actions(u, active, isSelf)}</div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </div>

      {/* Sous `md` : une carte par compte — mêmes colonnes, mêmes actions. */}
      <div className="flex flex-col gap-2 md:hidden">
        {loading && users.length === 0 ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-card" />)
        ) : illisible ? null : filtered.length === 0 ? (
          <div className="carte">{vide}</div>
        ) : (
          filtered.map((u) => {
            const active = u.status === "active";
            const isSelf = currentMatricule != null && u.matricule === currentMatricule;
            return (
              <article key={u.id} className="carte flex flex-col gap-2.5 p-3">
                <div className="flex items-start gap-3">
                  {identite(u, isSelf, false)}
                  <span className="shrink-0">
                    <Pill tone={active ? "green" : "gray"} label={active ? m.users.status_active : m.users.status_inactive} />
                  </span>
                </div>
                {/* Sous le nom plutôt qu'en marge : à côté de la pastille, ces
                    mentions réduisaient le nom à quelques caractères. */}
                {(u.resetRequestedAt || (u.activatedByAdmin && u.hasTempCode)) && (
                  <div className="flex flex-col items-start gap-1">
                    {u.activatedByAdmin && u.hasTempCode && <span className="text-[11px] text-fg-3">{m.users.admin_activated}</span>}
                    {demande(u)}
                  </div>
                )}

                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                  <div className="min-w-0">
                    <dt className="surtitre">{m.users.col_phone}</dt>
                    <dd className="flex min-h-[44px] items-center break-all">
                      {u.phone ? (
                        <span className="font-mono text-fg-2" dir="ltr">
                          {u.phone}
                        </span>
                      ) : (
                        <span className="text-fg-3">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="surtitre">{m.users.col_code}</dt>
                    <dd className="flex min-h-[44px] items-center">{code(u)}</dd>
                  </div>
                  <div className="col-span-2 min-w-0">
                    <dt className="surtitre mb-1">{m.users.col_roles}</dt>
                    <dd>
                      <RoleChips roles={u.roles} fonction={u.fonction} />
                    </dd>
                  </div>
                </dl>

                <div className="flex items-center justify-end gap-1 border-t border-line pt-1">{actions(u, active, isSelf)}</div>
              </article>
            );
          })
        )}
      </div>

      <p className="flex items-start gap-2 text-xs leading-snug text-fg-3">
        <Icon path={UI_ICONS.shield} size={13} className="mt-0.5 shrink-0" />
        {m.users.code_active_note}
      </p>

      <Modal open={form !== null} size="lg" title={form?.mode === "edit" ? m.users.edit_user : m.users.new_user} onClose={() => setForm(null)}>
        {form && (
          <UserForm
            creatorRole={creatorRole}
            user={form.mode === "edit" ? form.user : undefined}
            onClose={() => setForm(null)}
            onDone={() => { setForm(null); void load(); }}
            onCreated={(user, code) => { setForm(null); setRecap({ user, code, mode: "created" }); void load(); }}
          />
        )}
      </Modal>

      {/* Récapitulatif des identifiants à remettre : compte créé, ou code
          provisoire régénéré pour un compte qui avait oublié son mot de passe. */}
      <Modal
        open={recap !== null}
        size="md"
        title={recap?.mode === "reset" ? m.users.reset_pw_done_title : m.users.created_title}
        onClose={() => setRecap(null)}
      >
        {recap && (
          <div className="flex flex-col gap-4">
            {/* Les rôles passent à la ligne sous `sm` : sur 375 px ils écrasaient
                le nom du compte à quelques caractères. */}
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface-2 p-3">
              <AccountDisc text={initials(fullName(recap.user))} size={44} />
              <div className={`${DATA_STACK} flex-1`}>
                <span dir="auto" className="max-w-full break-words text-sm font-semibold text-fg">
                  {fullName(recap.user)}
                </span>
                <span dir="auto" className={`${DATA_LINE} text-xs text-fg-3`}>
                  {recap.user.grade ?? "—"}
                </span>
              </div>
              <div className="w-full sm:ms-auto sm:w-auto">
                <RoleChips roles={recap.user.roles} fonction={recap.user.fonction} />
              </div>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              <SummaryRow label={m.users.matricule} value={recap.user.matricule} mono onCopy={() => void copyText(recap.user.matricule)} copyLabel={a.us_copy_username} />
              <SummaryRow label={m.users.phone} value={recap.user.phone ?? "—"} mono />
              <SummaryRow label={m.users.name} value={recap.user.nom} />
              <SummaryRow label={m.users.firstname} value={recap.user.prenom ?? "—"} />
              {/* Mot de passe provisoire : lisible et copiable en un geste, sans
                  aplat de couleur — c'est un secret, pas une annonce. */}
              <div className="sm:col-span-2">
                <dt className="surtitre mb-1">{m.users.col_code}</dt>
                <dd className="flex items-center gap-2 rounded-lg border border-line-strong bg-surface-2 py-1.5 pe-1.5 ps-3">
                  <Icon path={UI_ICONS.key} size={15} className="shrink-0 text-fg-3" />
                  <span dir="ltr" className="min-w-0 flex-1 select-all break-all font-mono text-base font-semibold tracking-wider text-fg">
                    {recap.code}
                  </span>
                  <button
                    type="button"
                    className="btn-secondaire min-h-[36px] shrink-0 px-3 py-1 text-xs max-lg:min-h-[44px]"
                    onClick={() => void copyText(recap.code)}
                  >
                    <Icon path={UI_ICONS.copy} size={14} />
                    {m.users.copy_code}
                  </button>
                </dd>
              </div>
            </dl>

            <p className="flex items-start gap-2 text-xs leading-snug text-fg-2">
              <Icon path={UI_ICONS.shield} size={13} className="mt-0.5 shrink-0 text-fg-3" />
              {recap.mode === "reset" ? m.users.reset_pw_done_hint : m.users.created_hint}
            </p>

            <div className="flex justify-end">
              <button type="button" className="btn-primaire w-full text-sm max-lg:min-h-[44px] sm:w-auto" onClick={() => setRecap(null)}>
                {m.users.created_close}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Réinitialiser n'est pas anodin : l'ancien mot de passe cesse de valoir. */}
      <Modal open={confirmReset !== null} size="sm" title={m.users.reset_pw} onClose={() => setConfirmReset(null)}>
        {confirmReset && (
          <div className="flex flex-col gap-4">
            {cible(confirmReset)}
            {confirmReset.resetRequestedAt && (
              <p className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-400">
                <Icon path={UI_ICONS.key} size={14} className="shrink-0" />
                {m.users.reset_requested} · {f.dayTime(confirmReset.resetRequestedAt)}
              </p>
            )}
            <p className="text-sm leading-relaxed text-fg-2">{m.users.reset_pw_body}</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setConfirmReset(null)}>
                {m.users.cancel}
              </button>
              <button type="button" className="btn-primaire text-sm max-lg:min-h-[44px]" onClick={() => void doReset(confirmReset)}>
                {m.users.reset_pw_confirm}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={confirmDel !== null} size="sm" title={m.users.delete_title} onClose={() => setConfirmDel(null)}>
        {confirmDel && (
          <div className="flex flex-col gap-4">
            {cible(confirmDel)}
            <Notice tone="danger" icon={UI_ICONS.alert}>
              {m.users.delete_body}
            </Notice>
            {/* Empilé sous `sm`, l'annulation en bas de pile : l'action
                destructrice n'est jamais sous le pouce par défaut. */}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-discret text-sm max-lg:min-h-[44px]" onClick={() => setConfirmDel(null)}>
                {m.users.cancel}
              </button>
              <button type="button" className="btn-danger text-sm max-lg:min-h-[44px]" onClick={() => void doDelete(confirmDel)}>
                <Icon path={UI_ICONS.trash} size={14} />
                {m.users.delete}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
