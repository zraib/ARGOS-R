"use client";

// ============================================================================
// IRIS — schéma de la chaîne de commandement ORSEC
//
// Deux lignes : les militaires, du COIA au terrain, et les civils qui
// collaborent, du Ministère de l'Intérieur au PC opérationnel. Chaque échelon
// porte ce qu'il tient en ce moment, lu sur les opérations, et les noms que
// l'organigramme y place. Une fonction hors chaîne se lit dessous.
// ============================================================================

import { useState } from "react";
import { useArgos, useModules } from "@/lib/store";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { HREF } from "@/lib/nav";
import { useOpens } from "@/lib/useNavContext";
import { Icon } from "@/components/ui/Icon";
import { StepChain, type ChainStep } from "@/components/charts/StepChain";
import { DashPanel, SPAN } from "@/components/dashboards/DashPanel";
import { CHAINS, chainFigures, type ChainKey, type OrsecBoardView, type OrsecEchelon, type OrsecPost } from "@/lib/orsec";
import { PostsModal } from "./PostsModal";

const ICON: Record<OrsecEchelon, string> = {
  coia: UI_ICONS.shield,
  far: UI_ICONS.flag,
  pct: NAV_ICONS.map,
  interieur: UI_ICONS.scale,
  wali: UI_ICONS.key,
  pco: UI_ICONS.users,
};

export function CommandChart({ board }: { board: OrsecBoardView }) {
  const a = useModules().anticipation.orsec;
  const c = a.chart;
  const { n } = useFormat();
  const opens = useOpens();
  const incidents = useArgos((s) => s.incidents);
  const [editing, setEditing] = useState(false);
  const g = chainFigures(incidents);

  const at: Record<OrsecEchelon, Pick<ChainStep, "signal" | "value" | "sub">> = {
    coia: { signal: g.awaiting > 0 ? "warn" : "ok", value: n(g.awaiting), sub: tpl(c.sub.coia, { n: n(g.ending) }) },
    far: { signal: g.far > 0 ? "info" : "idle", value: n(g.far), sub: tpl(c.sub.far, { n: n(g.open) }) },
    pct: { signal: g.noPost > 0 ? "warn" : g.posts > 0 ? "info" : "idle", value: n(g.posts), sub: tpl(c.sub.pct, { n: n(g.noPost) }) },
    interieur: { signal: g.open > 0 ? "info" : "idle", value: n(g.open), sub: tpl(c.sub.interieur, { n: n(g.closures) }) },
    wali: { signal: g.regions > 0 ? "info" : "idle", value: n(g.regions), sub: c.sub.wali },
    pco: { signal: g.civil > 0 ? "info" : "idle", value: n(g.civil), sub: c.sub.pco },
  };
  const holders = (e: OrsecEchelon | undefined) => board.organisation.filter((p) => p.echelon === e);
  const vacant = [...CHAINS.military, ...CHAINS.civil].filter((e) => holders(e).length === 0);
  const apart = holders(undefined);
  const to = opens(HREF.incidents) ? HREF.incidents : null;

  const lane = (key: ChainKey) => (
    <section>
      <h3 className="surtitre mb-2">{c.lane[key]}</h3>
      <StepChain
        label={c.lane[key]}
        steps={CHAINS[key].map((e) => ({
          key: e,
          icon: ICON[e],
          title: c.echelon[e],
          label: c.label[e],
          href: to,
          named: true,
          who: <Holders posts={holders(e)} none={c.vacant} />,
          ...at[e],
        }))}
      />
    </section>
  );

  return (
    <DashPanel
      title={c.title}
      className={SPAN.full}
      insight={
        g.awaiting > 0 ? tpl(c.say.awaiting, { n: n(g.awaiting) })
        : g.noPost > 0 ? tpl(c.say.no_post, { n: n(g.noPost) })
        : vacant.length > 0 ? tpl(c.say.vacant, { list: vacant.map((e) => c.echelon[e]).join(", ") })
        : c.say.held
      }
      actions={
        board.canOrganise && (
          <button type="button" className="btn-secondaire cible-tactile text-[13px]" onClick={() => setEditing(true)}>
            <Icon path={UI_ICONS.edit} size={14} />
            {a.edit}
          </button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        {lane("military")}
        {lane("civil")}
        {apart.length > 0 && (
          <section>
            <h3 className="surtitre mb-2">{c.apart}</h3>
            <ul className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {apart.map((p) => <li key={p.id}><Holder post={p} /></li>)}
            </ul>
          </section>
        )}
      </div>
      {editing && <PostsModal list="organisation" posts={board.organisation} onClose={() => setEditing(false)} />}
    </DashPanel>
  );
}

const Holder = ({ post: p }: { post: OrsecPost }) => (
  <span className="block">
    <span dir="auto" className="block break-words text-[13px] font-medium leading-snug text-fg [text-align:match-parent]">{p.name}</span>
    <span dir="auto" className="block break-words text-fg-3 [text-align:match-parent]">{p.role}</span>
  </span>
);

function Holders({ posts, none }: { posts: readonly OrsecPost[]; none: string }) {
  if (posts.length === 0) return <>{none}</>;
  return <span className="flex flex-col gap-1.5">{posts.map((p) => <Holder key={p.id} post={p} />)}</span>;
}
