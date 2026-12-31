"use client";

// ============================================================================
// IRIS — vue de veille de l'accueil d'Anticipation
//
// Trois blocs qui répondent, d'un regard, à « de quoi dois-je m'inquiéter
// maintenant ? » : la posture nationale et le plan ORSEC, l'activité sismique,
// les derniers événements du fil. Chacun mène à son écran.
//
// Tout vient du magasin déjà chargé (niveau d'alerte, fil) ; le flux sismique
// et le tableau ORSEC sont relus à l'ouverture, comme le font leurs écrans.
// ============================================================================

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { FLUX } from "@/lib/i18n/flux";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { Panel } from "@/components/ui/Panel";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pill } from "@/components/ui/Pill";
import { UI_ICONS } from "@/lib/icons";
import { itemVisible, navItem, navLabel, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { pointInMorocco } from "@/lib/map/morocco";
import { feedDot } from "@/lib/feed";
import { fmtUTC, magClass, quakesLast24h } from "@/app/anticipation/_parts/quakes";
import { EventTime } from "@/components/ui/EventTime";

/**
 * Le niveau d'alerte est un ÉTAT : il garde les couleurs que lui donne la barre
 * du haut (vert, ambre, orange, rouge), hors couleur de section.
 */
const ALERT: Record<1 | 2 | 3 | 4, { chip: string; text: string; fill: string }> = {
  1: { chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", text: "text-emerald-700 dark:text-emerald-400", fill: "bg-emerald-500" },
  2: { chip: "bg-amber-500/15 text-amber-800 dark:text-amber-400", text: "text-amber-800 dark:text-amber-400", fill: "bg-amber-500" },
  3: { chip: "bg-orange-500/15 text-orange-800 dark:text-orange-400", text: "text-orange-800 dark:text-orange-400", fill: "bg-orange-500" },
  4: { chip: "bg-danger-500/15 text-red-700 dark:text-danger-400", text: "text-red-700 dark:text-danger-400", fill: "bg-danger-500" },
};

const LEVELS = [1, 2, 3, 4] as const;

/**
 * « NIVEAU 3 · VIGILANCE RENFORCÉE » : le chiffre est déjà dans la pastille,
 * on ne garde que le nom du niveau.
 */
const nomNiveau = (label: string) => (label.includes("·") ? label.slice(label.indexOf("·") + 1).trim() : label);

/** Nombre de séismes récents listés sous le plus fort. */
const RECENTS = 3;
/** Nombre d'événements du fil affichés. */
const FIL = 5;

/** Lien d'un bloc vers son écran ; absent si la session n'y a pas accès. */
function Ouvrir({ href, label, title }: { href: string | null; label: string; title: string }) {
  if (!href) return null;
  return (
    <Link
      href={href}
      aria-label={title}
      className="-me-1.5 flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-sec transition-colors hover:bg-sec/10 hover:text-sec max-lg:min-h-[44px]"
    >
      {label}
      <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.4} className="rtl:rotate-180" />
    </Link>
  );
}

/**
 * Petit chiffre libellé, dans une rangée de trois. Le libellé précède la valeur
 * dans le document (un `dt` avant son `dd`) ; la colonne inversée pose le
 * chiffre au-dessus, là où l'œil le cherche.
 */
function Chiffre({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end rounded-xl border border-line bg-surface-2 px-3 py-2">
      <dt className="mt-1.5 truncate text-xs text-fg-2">{label}</dt>
      <dd className="text-xl font-semibold leading-none tabular-nums text-fg">{value}</dd>
    </div>
  );
}

export function WatchOverview() {
  const t = useDict();
  const m = useModules();
  const a = m.anticipation;
  const fmt = useFormat();
  const lang = useArgos((s) => s.lang);
  const f = FLUX[lang];
  const ctx = useNavContext();
  const alertLevel = useArgos((s) => s.alertLevel);
  const orsec = useArgos((s) => s.orsecBoard);
  const orsecStatus = useArgos((s) => s.orsecStatus);
  const loadOrsec = useArgos((s) => s.loadOrsec);
  const permissions = useArgos((s) => s.permissions);
  const quakes = useArgos((s) => s.quakes);
  const minmag = useArgos((s) => s.quakesMinMag);
  const region = useArgos((s) => s.quakesRegion);
  const loadQuakes = useArgos((s) => s.loadQuakes);
  const feed = useArgos((s) => s.feed);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void loadQuakes().finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [loadQuakes]);

  // Relu quand les droits arrivent ou changent : sans requête pour un rôle qui ne le lit pas.
  useEffect(() => {
    void loadOrsec();
  }, [loadOrsec, permissions]);

  const href = (key: NavKey) => {
    const it = navItem(key);
    return it && itemVisible(it, ctx) ? it.href : null;
  };
  const ouvrir = (key: NavKey) => {
    const label = navLabel(key, t);
    return <Ouvrir href={href(key)} label={label} title={tpl(a.open_screen, { ecran: label })} />;
  };

  // --- posture ---
  const al = ALERT[alertLevel];
  const levelLabels = { 1: t.lvl1, 2: t.lvl2, 3: t.lvl3, 4: t.lvl4 };
  const levelName = nomNiveau(levelLabels[alertLevel]);
  // Un rôle sans `orsec:view` ne voit pas l'état du plan : le bloc disparaît.
  const planLisible = orsecStatus !== "denied";
  const planActif = orsec?.activation.active ?? null;
  const depuis = orsec?.activation.since ?? null;

  // --- séismes : le plus fort, puis les plus récents ---
  const quakesFeed = useArgos((s) => s.quakesFeed);
  const strongest = useMemo(() => (quakes.length ? quakes.reduce((x, y) => (y.mag > x.mag ? y : x)) : null), [quakes]);
  const recents = useMemo(
    () =>
      quakes
        .filter((q) => q.id !== strongest?.id)
        .sort((x, y) => new Date(y.time).getTime() - new Date(x.time).getTime())
        .slice(0, RECENTS),
    [quakes, strongest],
  );
  const last24 = useMemo(() => quakesLast24h(quakes).length, [quakes]);
  const national = useMemo(() => quakes.filter((q) => pointInMorocco(q.lon, q.lat)).length, [quakes]);
  const liste = strongest ? [strongest, ...recents] : [];

  return (
    <section aria-label={a.watch.region} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {/* ==== Posture nationale + plan ORSEC ==== */}
      <Panel title={a.watch.alert_title} actions={ouvrir("orsec")} className="md:col-span-2 xl:col-span-1">
        <div className="flex h-full flex-col gap-4 md:max-xl:flex-row md:max-xl:items-center md:max-xl:gap-8">
          <div className="flex min-w-0 items-center gap-4 md:max-xl:flex-1">
            {/* Le chiffre se lit « Niveau 3 sur 4 » : l'échelle n'est plus écrite en surtitre. */}
            <div role="img" aria-label={tpl(a.watch.alert_scale, { n: alertLevel })} className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-[34px] font-semibold leading-none tabular-nums ${al.chip}`}>
              <span aria-hidden>{alertLevel}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-lg font-semibold leading-snug lowercase first-letter:uppercase ${al.text}`}>{levelName}</p>
              <div aria-hidden className="mt-2 flex max-w-[220px] gap-1 xl:hidden">
                {LEVELS.map((n) => (
                  <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= alertLevel ? al.fill : "bg-surface-3"}`} />
                ))}
              </div>
            </div>
          </div>

          {/* En colonne large, la place existe : l'échelle se déplie et l'on lit
              où se situe le niveau courant parmi les quatre. */}
          <ol aria-label={a.watch.alert_ladder} className="hidden flex-col gap-0.5 xl:flex">
            {LEVELS.map((n) => {
              const courant = n === alertLevel;
              return (
                <li
                  key={n}
                  aria-current={courant ? "true" : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] ${courant ? `font-semibold ${ALERT[n].chip}` : "text-fg-2"}`}
                >
                  <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${ALERT[n].fill}`} />
                  <span className="w-3 shrink-0 tabular-nums">{n}</span>
                  <span className="min-w-0 flex-1 truncate lowercase first-letter:uppercase">{nomNiveau(levelLabels[n])}</span>
                </li>
              );
            })}
          </ol>

          {planLisible && (
            <dl className="grid grid-cols-2 gap-3 border-t border-line pt-4 md:max-xl:flex-1 md:max-xl:border-s md:max-xl:border-t-0 md:max-xl:ps-8 md:max-xl:pt-0 max-md:mt-auto xl:mt-auto">
              <div className="min-w-0">
                <dt className="surtitre">{a.watch.orsec_plan}</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-fg">
                  {planActif === null ? (
                    <span className="font-medium text-fg-2">{orsecStatus === "error" ? a.watch.orsec_unknown : "—"}</span>
                  ) : planActif ? (
                    <>
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-danger-500" />
                      {a.watch.orsec_active}
                    </>
                  ) : (
                    <span className="font-medium text-fg-2">{a.watch.orsec_inactive}</span>
                  )}
                </dd>
              </div>
              {/* Jamais déclenché : rien à dater, la première colonne suffit. */}
              {planActif !== null && depuis && (
                <div className="min-w-0">
                  <dt className="surtitre">{planActif ? a.watch.orsec_since : a.watch.orsec_lifted}</dt>
                  <dd className="mt-1 text-sm font-semibold tabular-nums text-fg">{fmt.dayTime(depuis)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </Panel>

      {/* ==== Activité sismique ==== */}
      <Panel
        title={a.watch.quakes_title}
        subtitle={tpl(a.watch.quakes_scope, { zone: region === "morocco" ? f.seis_region_morocco : f.seis_region_world, m: minmag })}
        actions={ouvrir("seismic")}
      >
        {liste.length === 0 ? (
          loading ? (
            <p role="status" className="py-8 text-center text-[13px] text-fg-3">{a.watch.quakes_loading}</p>
          ) : (
            <EmptyState label={quakesFeed === "down" ? a.seis.down : a.watch.quakes_empty} />
          )
        ) : (
          <div className="flex flex-col gap-3">
            <dl className="grid grid-cols-3 gap-2">
              <Chiffre label={a.watch.quakes_24h} value={fmt.n(last24)} />
              <Chiffre label={a.seis.national_count} value={fmt.n(national)} />
              <Chiffre label={a.watch.quakes_strongest} value={strongest ? `M ${strongest.mag.toFixed(1)}` : "—"} />
            </dl>
            <ul className="flex flex-col">
              {liste.map((q, i) => (
                <li key={q.id} className="flex items-center gap-3 border-b border-line/60 py-2 last:border-b-0 last:pb-0">
                  <span className={`inline-flex h-7 min-w-[2.75rem] shrink-0 items-center justify-center rounded-lg px-1.5 text-[13px] font-semibold tabular-nums ${magClass(q.mag)}`}>
                    {q.mag.toFixed(1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    {/* `dir="auto"` : un nom de région latin se tronque par la fin, même dans une page en arabe. */}
                    <span dir="auto" className="block truncate text-[13px] font-medium text-fg rtl:text-right" title={q.region}>{q.region}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-3">
                      <bdi className="font-mono tabular-nums">{fmtUTC(q.time)} UTC</bdi>
                      <span aria-hidden>·</span>
                      <span className="tabular-nums">{tpl(a.watch.quakes_depth, { n: Math.round(Math.abs(q.depth)) })}</span>
                      {i === 0 && <Pill tone="gray" size="sm" label={a.watch.quakes_strongest} />}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      {/* ==== Derniers événements du fil ==== */}
      <Panel title={a.watch.feed_title} actions={ouvrir("dashboard")}>
        {feed.length === 0 ? (
          <EmptyState label={a.watch.feed_empty} />
        ) : (
          <ol className="flex flex-col">
            {feed.slice(0, FIL).map((e, i) => (
              <li key={`${e.at ?? e.time}-${i}`} className="flex items-start gap-3 border-b border-line/60 py-2 first:pt-0 last:border-b-0 last:pb-0">
                <EventTime stack at={e.at} time={e.time} className="w-12 shrink-0 pt-px font-mono text-xs text-fg-3" />
                {/* La teinte du point vient du serveur avec la ligne : un repère, le texte dit tout. */}
                <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${feedDot(e.c)}`} />
                {/* Le texte vient du serveur, dans sa langue : il se pose dans son propre sens d'écriture. */}
                <span dir="auto" className="min-w-0 flex-1 break-words text-[13px] leading-snug text-fg rtl:text-right">{e.txt}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </section>
  );
}
