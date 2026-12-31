"use client";

import { useCallback, useEffect, useState } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import type { Role } from "@/lib/roles";
import { useCan } from "@/lib/usePermissions";
import type { DeployableAccount, DeployedPost } from "@/lib/types";

// ============================================================================
// « Postes déployés » — l'état-major d'une opération, dans sa fiche (lot V-2)
//
// Jusqu'ici, savoir QUI conduisait une opération demandait d'ouvrir la gestion
// des utilisateurs et de lire les affectations une par une. La fiche d'incident
// ne le disait pas, alors que c'est la première question qu'on se pose en
// arrivant sur une opération en cours.
//
// Deux choses que cet écran rend visibles, et qui ne l'étaient pas :
//
//  • l'affectation COURANTE de chaque candidat. Déployer quelqu'un le retire de
//    l'opération qu'il servait ; le voir avant de cliquer évite de dégarnir un
//    autre théâtre sans s'en rendre compte.
//  • la conséquence du retrait. Un poste retiré ne voit plus AUCUNE opération
//    (doctrine V-1) — ce n'est pas un simple changement d'étiquette.
//
// Le masquage des boutons n'est PAS le contrôle d'accès : l'API refuse déjà
// (`incidents:update` + visibilité de l'incident). Ici on ne fait qu'éviter de
// proposer un geste voué au 403.
// ============================================================================

type Post = DeployedPost;
type Candidate = DeployableAccount;

export function DeployedPosts({ incidentId, variant = "section" }: { incidentId: string; /** `panel` sur une page ; `section` dans une modale, sous un titre de rang 3. */ variant?: "section" | "panel" }) {
  const t = useDict();
  const m = useModules();
  const showToast = useArgos((s) => s.showToast);

  const [posts, setPosts] = useState<Post[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);

  // Qui désigne qui est tranché par le serveur (le COIA compose les deux PC, le
  // chef du PC tactique ses équipes) : la liste rendue ne porte que ceux que le
  // compte peut envoyer, et les gestes ne s'offrent que pour ceux-là.
  const mayAsk = useCan("incidents:update");

  const load = useCallback(async () => {
    const { data } = await api.getDeployments(incidentId);
    setPosts(data ?? []);
    if (mayAsk) {
      const { data: cand } = await api.getDeployablePosts();
      setCandidates(cand ?? []);
    }
  }, [incidentId, mayAsk]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<{ error?: unknown }>, okMsg: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await fn();
      showToast(error ? t.dep_fail : okMsg);
      if (!error) await load();
    } finally {
      setBusy(false);
    }
  };

  const deployed = new Set(posts.map((p) => p.matricule));
  const commands = new Set(candidates.map((c) => c.matricule));
  const canDeploy = mayAsk && candidates.length > 0;
  const selectable = candidates.filter((c) => !deployed.has(c.matricule));
  const roleLabel = (r: string) => m.roles[r as Role] ?? r;
  const count = posts.length > 0 ? <Pill tone="gray" label={String(posts.length)} /> : null;

  const body = (
    <>
      {posts.length === 0 ? (
        <p className="text-xs text-fg-2">{t.dep_none}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {posts.map((p) => (
            <li key={p.matricule} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                {/* La présence se dit aussi en clair : une pastille grise seule ne se lit pas. */}
                <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${p.online ? "bg-emerald-500" : "bg-line-strong"}`} />
                {!p.online && <span className="sr-only">{t.dep_offline}</span>}
                <span dir="auto" className="truncate text-sm font-medium text-fg">{p.nom}</span>
                <span className="truncate text-xs text-fg-2">{p.roles.map(roleLabel).join(", ")}</span>
              </div>
              {commands.has(p.matricule) && (
                <button
                  type="button"
                  className="cible-tactile rounded-md px-2 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-danger-500/10 disabled:opacity-40 dark:text-danger-400"
                  disabled={busy}
                  aria-label={`${t.dep_withdraw} — ${p.nom}`}
                  onClick={() => act(() => api.withdrawPost(incidentId, p.matricule), t.dep_out)}
                >
                  {t.dep_withdraw}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canDeploy && (
        <div className="mt-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input-champ min-w-0 flex-1 basis-56 text-base md:text-sm"
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              aria-label={t.dep_pick}
            >
              <option value="">{t.dep_pick}</option>
              {selectable.map((c) => (
                <option key={c.matricule} value={c.matricule}>
                  {c.nom} — {c.roles.map(roleLabel).join(", ")}
                  {/* L'affectation courante figure DANS l'option : c'est le seul
                      moment où l'on peut encore renoncer sans dégarnir ailleurs. */}
                  {c.currentIncidentId ? ` (${t.dep_on} ${c.currentIncidentId})` : ` — ${t.dep_free}`}
                </option>
              ))}
            </select>
            {/* Geste de second rang : l'action principale de la vue reste celle de l'écran qui héberge ce bloc. */}
            <button
              type="button"
              className="btn-secondaire cible-tactile text-sm"
              disabled={!pick || busy}
              onClick={() =>
                act(async () => {
                  const res = await api.deployPost(incidentId, pick);
                  if (!res.error) setPick("");
                  return res;
                }, t.dep_ok)
              }
            >
              {t.dep_add}
            </button>
          </div>
          <p className="mt-2 text-xs leading-snug text-fg-3">{t.dep_hint}</p>
        </div>
      )}
    </>
  );

  if (variant === "panel") {
    return (
      <Panel title={t.dep_title} actions={count ?? undefined}>
        {body}
      </Panel>
    );
  }
  return (
    <section className="rounded-xl border border-line bg-surface p-3">
      <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">
        <Icon path={UI_ICONS.users} size={13} />
        {t.dep_title}
        {count}
      </h3>
      {body}
    </section>
  );
}
