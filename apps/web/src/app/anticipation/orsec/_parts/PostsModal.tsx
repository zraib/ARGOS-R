"use client";

// ============================================================================
// IRIS — tenir l'organigramme du commandement, ou la permanence
//
// Le serveur garde la liste entière, dans l'ordre affiché. Une fonction de la
// plateforme choisie à la frappe se range seule à son échelon ; on peut le
// changer, ou laisser la fonction hors chaîne.
// ============================================================================

import { useId, useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { UI_ICONS } from "@/lib/icons";
import { Icon } from "@/components/ui/Icon";
import { ComposerModal, ComposerStep, ComposerSummary, SelectField, TextField } from "@/components/console";
import { ROLES } from "@/lib/roles";
import { ECHELONS, ORSEC_LIMITS, bodyOf, echelonOf, rowsOf, type OrsecEchelon, type OrsecPost, type PostRow } from "@/lib/orsec";
import { failureText } from "./failure";

let serial = 0;
const blank = (): PostRow => ({ key: `new-${++serial}`, role: "", name: "", echelon: "" });

/** Les fonctions qui commandent : l'administration et les responsables d'entité n'y figurent pas. */
const OFFERED = ROLES.filter((r) => r !== "superadmin" && r !== "admin" && !r.startsWith("resp_"));

export function PostsModal({ list, posts, onClose }: { list: "organisation" | "duty"; posts: readonly OrsecPost[]; onClose: () => void }) {
  const m = useModules();
  const a = m.anticipation.orsec;
  const p = a.posts;
  const { n } = useFormat();
  const save = useArgos((s) => s.saveOrsecPosts);
  const showToast = useArgos((s) => s.showToast);
  const offered = useId();
  const [rows, setRows] = useState<PostRow[]>(() => (posts.length > 0 ? rowsOf(posts) : [blank()]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chain = list === "organisation";
  const body = bodyOf(rows, chain);
  const before = bodyOf(rowsOf(posts), chain);
  const change = (key: string, patch: Partial<PostRow>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const setRole = (r: PostRow, role: string) => {
    const known = chain ? OFFERED.find((x) => m.roles[x] === role) : undefined;
    change(r.key, { role, ...(known ? { echelon: echelonOf(known) ?? "" } : {}) });
  };
  const checks = [
    { key: "rows", label: p.check_rows, ok: body !== null },
    { key: "changed", label: m.fenetres.ck.changed, ok: body === null || JSON.stringify(body) !== JSON.stringify(before) },
  ];

  const submit = async () => {
    if (busy || !body || checks.some((c) => !c.ok)) return;
    setBusy(true);
    setError(null);
    const r = await save(list, body);
    setBusy(false);
    if (!r.ok) return setError(failureText(r.reason, a));
    showToast(a.saved);
    onClose();
  };

  const title = chain ? p.title_chain : p.title_duty;
  return (
    <ComposerModal
      title={title}
      eyebrow={m.fenetres.eb.orsec}
      onClose={onClose}
      onSubmit={() => void submit()}
      submitLabel={a.save}
      cancelLabel={a.cancel}
      busy={busy}
      error={error}
      checks={checks}
      preview={
        <ComposerSummary
          title={title}
          facts={
            chain
              ? [...ECHELONS.map((e) => ({ label: a.chart.echelon[e], value: n((body ?? []).filter((r) => r.echelon === e).length) })), { label: a.chart.apart, value: n((body ?? []).filter((r) => !r.echelon).length) }]
              : [{ label: p.count, value: n((body ?? []).length) }]
          }
        />
      }
    >
      <ComposerStep index={1} last title={p.step} hint={chain ? p.hint_chain : undefined} done={body !== null && body.length > 0}>
        <datalist id={offered}>
          {OFFERED.map((r) => <option key={r} value={m.roles[r]} />)}
        </datalist>
        <div className="flex flex-col gap-3">
          <ol className="flex flex-col gap-3">
            {rows.map((r, i) => {
              const k = n(i + 1);
              return (
                <li key={r.key} className="flex flex-col gap-2.5 rounded-xl border border-line p-3">
                  <div className="flex items-end gap-2">
                    <TextField className="flex-1" label={tpl(p.role, { n: k })} value={r.role} maxLength={ORSEC_LIMITS.chars} list={offered} onChange={(role) => setRole(r, role)} />
                    <button
                      type="button"
                      aria-label={tpl(p.drop, { n: k })}
                      title={tpl(p.drop, { n: k })}
                      className="btn-discret h-10 w-10 shrink-0 justify-center p-0 max-lg:h-11 max-lg:w-11"
                      onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                    >
                      <Icon path={UI_ICONS.trash} size={15} />
                    </button>
                  </div>
                  <div className={`grid grid-cols-1 gap-2.5 ${chain ? "sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
                    <TextField label={p.holder} value={r.name} maxLength={ORSEC_LIMITS.chars} placeholder={p.holder_ph} onChange={(name) => change(r.key, { name })} />
                    {chain && <SelectField label={p.echelon} value={r.echelon} none={a.chart.apart} options={ECHELONS.map((e) => ({ value: e, label: a.chart.echelon[e] }))} onChange={(e) => change(r.key, { echelon: e as OrsecEchelon | "" })} />}
                  </div>
                </li>
              );
            })}
          </ol>
          {rows.length < ORSEC_LIMITS.rows ? (
            <button type="button" className="btn-secondaire cible-tactile self-start text-[13px]" onClick={() => setRows([...rows, blank()])}>
              <Icon path={UI_ICONS.plus} size={14} strokeWidth={2.4} />
              {p.add}
            </button>
          ) : (
            <p className="text-xs text-fg-3">{tpl(p.max, { max: n(ORSEC_LIMITS.rows) })}</p>
          )}
        </div>
      </ComposerStep>
    </ComposerModal>
  );
}
