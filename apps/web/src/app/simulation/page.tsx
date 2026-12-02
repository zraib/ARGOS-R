"use client";

// Accueil de la section Simulation : le pas de tir des quatre simulateurs.
//
// Chaque carte dit ce que le simulateur calcule, ce qu'il lui faut et ce qu'il
// rend, puis le lance. Le chiffre posé au pied de la carte est lu dans la
// situation réelle : il dit s'il y a, en ce moment, matière à scénario.
//
// La liste générique des écrans de `SectionLanding` répéterait ces six entrées
// sous une autre forme : la page reprend son en-tête et compose le reste.

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { api } from "@/lib/api";
import { tpl } from "@/lib/i18n/format";
import { Icon } from "@/components/ui/Icon";
import { ScreenCard } from "@/components/ui/ScreenCard";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { UI_ICONS } from "@/lib/icons";
import { isActiveIncident, isHazmatType } from "@/lib/derive";
import { HREF, areaLabel, itemVisible, navItem, navLabel, type NavContext, type NavItem, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";

type SimKey = "nrbc" | "fire" | "flood" | "air";

const SIMULATORS: { sim: SimKey; nav: NavKey }[] = [
  { sim: "nrbc", nav: "simNrbc" },
  { sim: "fire", nav: "simFire" },
  { sim: "flood", nav: "simFlood" },
  { sim: "air", nav: "simAir" },
];

/** Types d'incident que le simulateur de feu et celui de crue savent rejouer. */
const estFeu = (type: string) => /wildfire|fire|feu|incendie/i.test(type);
const estCrue = (type: string) => /flood|inond|crue/i.test(type);

// ----------------------------------------------------------------------------
// Vignettes : un schéma de ce que le simulateur trace sur la carte. Tout est
// dessiné en `currentColor` : la vignette prend la couleur de la section, ou le
// gris d'une carte fermée, sans qu'aucune teinte soit écrite ici.
// ----------------------------------------------------------------------------

const TRAIT = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Zones emboîtées d'un panache, sous le vent de la source. */
function VignetteNrbc() {
  return (
    <>
      <path d="M32 48L119 7.4A96 96 0 0 1 126.8 63Z" fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeWidth={1.25} strokeDasharray="4 4" strokeLinejoin="round" />
      <path d="M32 48L90 20.9A64 64 0 0 1 95.2 58Z" fill="currentColor" fillOpacity={0.14} stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" />
      <path d="M32 48L62.8 33.6A34 34 0 0 1 65.6 53.3Z" fill="currentColor" fillOpacity={0.26} stroke="currentColor" strokeWidth={1.25} strokeLinejoin="round" />
      <circle cx={32} cy={48} r={11} {...TRAIT} />
      <path d="M32 42.5l5.5 5.5-5.5 5.5-5.5-5.5z" fill="currentColor" />
      {/* Le vent : c'est lui qui oriente les zones. */}
      <path d="M134 25L151 22.6 M151 22.6l-3.9 3.1 M151 22.6l-4.6-1.9 M139 35l11-1.6" {...TRAIT} strokeOpacity={0.7} />
    </>
  );
}

/** Fronts successifs d'un feu, étirés par le vent depuis le point de départ. */
function VignetteFeu() {
  return (
    <>
      <g transform="rotate(-10 44 44)">
        <ellipse cx={86} cy={44} rx={58} ry={24} fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeWidth={1.5} />
        <ellipse cx={72} cy={44} rx={38} ry={16} fill="currentColor" fillOpacity={0.12} stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.75} strokeDasharray="5 4" />
        <ellipse cx={59} cy={44} rx={20} ry={9} fill="currentColor" fillOpacity={0.22} stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.75} strokeDasharray="5 4" />
        <path d="M148 44h9 M157 44l-4.5-3.5 M157 44l-4.5 3.5" {...TRAIT} />
      </g>
      <circle cx={44} cy={44} r={5.5} fill="rgb(var(--surface-2))" stroke="currentColor" strokeWidth={1.5} />
      <circle cx={44} cy={44} r={2.4} fill="currentColor" />
    </>
  );
}

/** Un cours d'eau qui sort de son lit : emprise inondée et courbes du relief. */
function VignetteCrue() {
  return (
    <>
      <path d="M112 -4C120 6 138 10 164 8 M132 -4C138 2 150 4 164 2 M-4 58C10 60 20 66 24 76 M-4 68C4 69 8 72 10 76" {...TRAIT} strokeWidth={1} strokeOpacity={0.3} />
      <path d="M52 16C74 8 108 14 122 30C132 44 122 62 98 62C80 62 72 54 58 50C42 46 38 22 52 16Z" fill="currentColor" fillOpacity={0.1} stroke="currentColor" strokeWidth={1.25} strokeDasharray="4 4" />
      <path d="M64 24C78 19 98 23 106 33C112 42 104 52 92 51C80 50 76 44 66 41C57 38 55 28 64 24Z" fill="currentColor" fillOpacity={0.2} />
      <path d="M-4 46C22 46 38 31 60 32S114 52 164 44" {...TRAIT} strokeWidth={2.5} />
      <circle cx={60} cy={32} r={5.5} fill="rgb(var(--surface-2))" stroke="currentColor" strokeWidth={1.5} />
      <circle cx={60} cy={32} r={2.4} fill="currentColor" />
    </>
  );
}

/** Deux aéronefs et leur trace, sur les cercles de distance d'un écran radar. */
function VignetteAir() {
  return (
    <>
      <g {...TRAIT} strokeWidth={1} strokeOpacity={0.3}>
        <circle cx={88} cy={36} r={14} />
        <circle cx={88} cy={36} r={27} />
        <circle cx={88} cy={36} r={40} />
        <path d="M88 -4v80 M44 36h88" />
      </g>
      <path d="M30 62C50 58 84 44 106 23" {...TRAIT} strokeDasharray="3 5" />
      <g transform="translate(112 17) rotate(47) scale(0.85) translate(-12 -12)">
        <path d={UI_ICONS.plane} fill="currentColor" fillOpacity={0.3} stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" />
      </g>
      <path d="M156 63L139 55" {...TRAIT} strokeDasharray="3 5" strokeOpacity={0.7} />
      <circle cx={135} cy={53} r={3} fill="currentColor" />
      <circle cx={135} cy={53} r={7} {...TRAIT} strokeWidth={1.25} strokeOpacity={0.6} />
    </>
  );
}

const VIGNETTES: Record<SimKey, () => ReactNode> = { nrbc: VignetteNrbc, fire: VignetteFeu, flood: VignetteCrue, air: VignetteAir };

/** La scène d'une carte : quadrillage de carte, halo de la section, schéma. */
function Scene({ sim, icon, open }: { sim: SimKey; icon: string; open: boolean }) {
  const Vignette = VIGNETTES[sim];
  return (
    <div className={`relative aspect-[20/9] max-h-40 shrink-0 overflow-hidden border-b border-line bg-surface-2 ${open ? "text-sec" : "text-fg-3"}`}>
      {open && (
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(70%_80%_at_50%_60%,rgb(var(--sec)/0.16),transparent_72%)]" />
      )}
      <svg viewBox="0 0 160 72" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:group-hover:scale-100" aria-hidden="true">
        <path d="M20 0v72M60 0v72M100 0v72M140 0v72M0 12h160M0 36h160M0 60h160" stroke="currentColor" strokeOpacity={0.09} strokeWidth={1} />
        <Vignette />
      </svg>
      <span className={`absolute start-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl border bg-surface ${open ? "border-sec/40 text-sec" : "border-line text-fg-3"}`}>
        <Icon path={icon} size={18} />
      </span>
    </div>
  );
}

/** Pourquoi un écran est fermé : le rôle d'abord, sinon le module qui le porte. */
function lockReason(it: NavItem, ctx: NavContext, s: { locked_role: string; locked_map: string; locked_module: string }): string {
  if (it.roles && !it.roles.includes(ctx.role)) return s.locked_role;
  return it.gate === "map" ? s.locked_map : s.locked_module;
}

function LockNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[13px] leading-snug text-fg-2">
      <Icon path={UI_ICONS.key} size={14} className="mt-0.5 shrink-0 text-fg-3" />
      {children}
    </p>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="mt-1.5 flex flex-col gap-1">
      {items.map((x) => (
        <li key={x} className="flex gap-2 text-[13px] leading-snug text-fg-2">
          <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-sec/70" />
          {x}
        </li>
      ))}
    </ul>
  );
}

function SimulatorCard({ sim, nav, live, index }: { sim: SimKey; nav: NavKey; live: string | null; index: number }) {
  const t = useDict();
  const s = useModules().simu.landing;
  const ctx = useNavContext();
  const id = useId();
  const it = navItem(nav)!;
  const open = itemVisible(it, ctx);
  const copy = s[sim];
  const name = navLabel(nav, t);

  return (
    <article
      aria-labelledby={`${id}-nom`}
      className={`carte group relative flex animate-fade-in-up flex-col overflow-hidden transition-[border-color,box-shadow,transform] duration-200 ${
        open ? "hover:-translate-y-0.5 hover:border-sec/60 hover:shadow-raised motion-reduce:hover:translate-y-0" : ""
      }`}
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <Scene sim={sim} icon={it.icon} open={open} />

      <div className="flex flex-1 flex-col gap-3.5 p-4">
        <div>
          <h4 id={`${id}-nom`} className={`text-base font-semibold tracking-tight ${open ? "text-fg" : "text-fg-2"}`}>
            {name}
          </h4>
          <p className="mt-1 text-[13px] leading-relaxed text-fg-2">{copy.what}</p>
        </div>
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="surtitre">{s.needs}</dt>
            <dd>
              <Bullets items={copy.needs} />
            </dd>
          </div>
          <div>
            <dt className="surtitre">{s.produces}</dt>
            <dd>
              <Bullets items={copy.produces} />
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-col gap-3 border-t border-line p-4">
        {open ? (
          <>
            {/* Emplacement réservé même sans chiffre : les quatre boutons restent alignés. */}
            <p className="flex min-h-[20px] items-center gap-2 text-[13px] text-fg-2">
              {live && (
                <>
                  <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-sec" />
                  {live}
                </>
              )}
            </p>
            {/* Le lien couvre toute la carte ; son nom accessible réunit le verbe et le simulateur. */}
            <Link
              href={it.href}
              id={`${id}-lancer`}
              aria-labelledby={`${id}-lancer ${id}-nom`}
              className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-sec/40 bg-sec/10 px-4 text-sm font-semibold text-sec transition-colors after:absolute after:inset-0 after:rounded-card hover:bg-sec/15 group-hover:border-sec group-hover:bg-sec group-hover:text-surface max-lg:min-h-[44px]"
            >
              <Icon path={UI_ICONS.play} size={13} strokeWidth={2.2} className="rtl:rotate-180" />
              {s.launch}
            </Link>
          </>
        ) : (
          <LockNote>{lockReason(it, ctx, s)}</LockNote>
        )}
      </div>
    </article>
  );
}

/** Une entrée secondaire fermée : la même carte qu'un écran ouvert, sans lien. */
function LockedEntry({ icon, label, reason }: { icon: string; label: string; reason: string }) {
  return (
    <div className="carte flex min-h-[76px] items-start gap-3 p-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-fg-2">
        <Icon path={icon} size={19} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-fg-2">{label}</p>
        <div className="mt-1">
          <LockNote>{reason}</LockNote>
        </div>
      </div>
    </div>
  );
}

function Meta({ children }: { children: ReactNode }) {
  return <span className="mt-0.5 shrink-0 whitespace-nowrap rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium tabular-nums text-fg-2 max-sm:hidden">{children}</span>;
}

export default function SimulationPage() {
  const t = useDict();
  const md = useModules();
  const sh = md.shell;
  const s = md.simu.landing;
  const ctx = useNavContext();
  const lang = useArgos((st) => st.lang);
  const incidents = useArgos((st) => st.incidents);
  const domainLoaded = useArgos((st) => st.domainLoaded);
  const tracked = useArgos((st) => st.aircraft);
  const feed = useArgos((st) => st.aircraftFeed);
  const n = (v: number) => v.toLocaleString(lang === "ar" ? "ar-MA" : lang);

  const whatif = navItem("simulation")!;
  const chemlib = navItem("chemlib")!;
  const airOpen = itemVisible(navItem("simAir")!, ctx);
  const chemOpen = itemVisible(chemlib, ctx);
  const whatifOpen = itemVisible(whatif, ctx);

  // Aéronefs inscrits. La carte tient ce compte à jour quand elle est ouverte ;
  // sinon on lit la seule liste des inscrits — sans interroger le flux de
  // positions, dont le quota se garde pour la carte.
  const [registered, setRegistered] = useState<number | null>(null);
  useEffect(() => {
    if (!airOpen || feed) return;
    let vivant = true;
    void api.getAircraft().then(({ data }) => {
      if (vivant && data) setRegistered(data.filter((a) => !a.archived).length);
    });
    return () => {
      vivant = false;
    };
  }, [airOpen, feed]);
  const aircraft = feed ? tracked.length : registered;

  // Taille de la bibliothèque, pour l'entrée « Substances dangereuses ».
  const [sheets, setSheets] = useState<number | null>(null);
  useEffect(() => {
    if (!chemOpen) return;
    let vivant = true;
    void api.getChemLibrary({ limit: 1 }).then(({ data }) => {
      if (vivant && data) setSheets(data.matched);
    });
    return () => {
      vivant = false;
    };
  }, [chemOpen]);

  const active = incidents.filter(isActiveIncident);
  const critical = active.filter((i) => i.sev === "high").length;
  const count = (v: number | null, c: { live_none: string; live_one: string; live_many: string }) =>
    v === null ? null : v === 0 ? c.live_none : v === 1 ? c.live_one : tpl(c.live_many, { n: n(v) });
  const fromIncidents = (v: number) => (domainLoaded ? v : null);
  const live: Record<SimKey, string | null> = {
    nrbc: count(fromIncidents(active.filter((i) => isHazmatType(i.type)).length), s.nrbc),
    fire: count(fromIncidents(active.filter((i) => estFeu(i.type)).length), s.fire),
    flood: count(fromIncidents(active.filter((i) => estCrue(i.type)).length), s.flood),
    air: count(aircraft, s.air),
  };

  const replayable = incidents.filter((i) => !i.archived).length;
  const mosaicOpen = itemVisible(navItem("mosaic")!, ctx);
  const copy = sh.sections.simulation;

  return (
    <div data-section="simulation" className="relative mx-auto flex w-full max-w-[1400px] animate-fade-in flex-col gap-6">
      <header className="flex items-center gap-4 sm:gap-5">
        <SectionEmblem section="simulation" size={72} className="max-sm:hidden" />
        <div className="min-w-0">
          <p className="surtitre text-sec">{copy.tagline}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-fg">{areaLabel("simulation", t)}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-fg-2">{copy.desc}</p>
        </div>
      </header>

      {/* L'exercice d'un côté, le réel de l'autre : on sait dans quel monde on joue. */}
      <aside aria-label={s.exercise_title} className="flex flex-col gap-4 rounded-card border border-dashed border-sec/50 bg-sec/5 p-4 lg:flex-row lg:items-center lg:gap-6">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sec/15 text-sec">
            <Icon path={UI_ICONS.info} size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-fg">{s.exercise_title}</p>
            <p className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-fg-2">{s.exercise_body}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-sec/25 pt-3.5 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
          <div>
            <p className="surtitre">{s.real_title}</p>
            <dl className="mt-1.5 flex items-end gap-5">
              <div className="flex items-baseline gap-1.5">
                <dd className="text-xl font-semibold leading-none tabular-nums text-fg">{domainLoaded ? n(active.length) : sh.m_none}</dd>
                <dt className="text-xs text-fg-2">{sh.m_active_incidents}</dt>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dd className={`text-xl font-semibold leading-none tabular-nums ${critical > 0 ? "text-danger-600 dark:text-danger-400" : "text-fg"}`}>
                  {domainLoaded ? n(critical) : sh.m_none}
                </dd>
                <dt className="text-xs text-fg-2">{sh.m_critical}</dt>
              </div>
            </dl>
          </div>
          {mosaicOpen && (
            <Link
              href={HREF.mosaic}
              className="flex min-h-[32px] items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg max-lg:min-h-[44px] max-lg:-ms-2"
            >
              {s.real_link}
              <Icon path={UI_ICONS.chevronRight} size={13} strokeWidth={2.2} className="rtl:rotate-180" aria-hidden />
            </Link>
          )}
        </div>
      </aside>

      <section aria-labelledby="simulateurs-carte">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 id="simulateurs-carte" className="surtitre">
            {s.sims_title}
          </h3>
          <p className="text-xs text-fg-3">{s.sims_hint}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {SIMULATORS.map(({ sim, nav }, i) => (
            <SimulatorCard key={sim} sim={sim} nav={nav} live={live[sim]} index={i} />
          ))}
        </div>
      </section>

      <section aria-labelledby="simulation-outils">
        <h3 id="simulation-outils" className="surtitre mb-2.5">
          {s.more_title}
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {whatifOpen ? (
            <ScreenCard
              href={whatif.href}
              icon={whatif.icon}
              label={navLabel("simulation", t)}
              desc={s.whatif_desc}
              meta={domainLoaded && replayable > 0 ? <Meta>{replayable === 1 ? s.whatif_meta_one : tpl(s.whatif_meta_many, { n: n(replayable) })}</Meta> : undefined}
            />
          ) : (
            <LockedEntry icon={whatif.icon} label={navLabel("simulation", t)} reason={lockReason(whatif, ctx, s)} />
          )}
          {chemOpen ? (
            <ScreenCard
              href={chemlib.href}
              icon={chemlib.icon}
              label={navLabel("chemlib", t)}
              desc={s.chemlib_desc}
              meta={sheets !== null && sheets > 0 ? <Meta>{sheets === 1 ? s.chemlib_meta_one : tpl(s.chemlib_meta_many, { n: n(sheets) })}</Meta> : undefined}
            />
          ) : (
            <LockedEntry icon={chemlib.icon} label={navLabel("chemlib", t)} reason={lockReason(chemlib, ctx, s)} />
          )}
        </div>
      </section>
    </div>
  );
}
