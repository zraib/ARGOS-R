"use client";

// Accueil de la section Simulation.
//
// De haut en bas : ce que simuler engage (rien), où en est le registre des
// scénarios — ce qui a été joué, ce qui attend, ce que la veille annonce sans
// qu'on l'ait joué (ADR 0100) —, puis les modèles, avec les données qu'il leur
// faut. Le chiffre posé au pied de chaque carte est lu dans la situation
// réelle : il dit s'il y a, en ce moment, matière à scénario.
//
// La liste générique des écrans de `SectionLanding` répéterait ces entrées
// sous une autre forme : la page compose elle-même ses entrées.

import Link from "next/link";
import { useCan } from "@/lib/usePermissions";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Pill } from "@/components/ui/Pill";
import { useArgos, useDict, useModules, type ArgosState } from "@/lib/store";
import type { ScenarioHazard } from "@/lib/scenarios";
import { api, loadMyPermissions } from "@/lib/api";
import { mayRead } from "@/lib/permissions";
import { tpl } from "@/lib/i18n/format";
import { useFormat } from "@/lib/i18n/useFormat";
import { Icon } from "@/components/ui/Icon";
import { ScreenCard } from "@/components/ui/ScreenCard";
import { SectionLanding } from "@/components/sections/SectionLanding";
import { UI_ICONS } from "@/lib/icons";
import { isActiveIncident, isFireType, isFloodType, isPlumeCandidate } from "@/lib/derive";
import { HREF, itemVisible, navItem, navLabel, type NavContext, type NavItem, type NavKey } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { RegisterBand } from "./_parts/RegisterBand";

type SimKey = "nrbc" | "fire" | "flood" | "quake" | "tsunami" | "air";

const SIMULATORS: { sim: SimKey; nav: NavKey }[] = [
  { sim: "nrbc", nav: "simNrbc" },
  { sim: "fire", nav: "simFire" },
  { sim: "flood", nav: "simFlood" },
  { sim: "quake", nav: "simQuake" },
  { sim: "tsunami", nav: "simTsunami" },
  { sim: "air", nav: "simAir" },
];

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
    <ul className="flex flex-col gap-1">
      {items.map((x) => (
        <li key={x} className="flex gap-2 text-[13px] leading-snug text-fg-2">
          <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-sec/70" />
          {x}
        </li>
      ))}
    </ul>
  );
}

function SimulatorCard({ sim, nav, live }: { sim: SimKey; nav: NavKey; live: string | null }) {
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
      className={`carte relative flex flex-col transition-colors duration-150 ${open ? "hover:border-sec/60" : ""}`}
    >
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${open ? "bg-sec/10 text-sec" : "bg-surface-3 text-fg-3"}`}>
            <Icon path={it.icon} size={18} />
          </span>
          <h2 id={`${id}-nom`} className={`min-w-0 text-base font-semibold tracking-tight ${open ? "text-fg" : "text-fg-2"}`}>
            {name}
          </h2>
        </div>
        <Bullets items={copy.needs} />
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
              className="btn-secondaire min-h-10 text-sm after:absolute after:inset-0 after:rounded-card max-lg:min-h-11"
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
  return <span className="shrink-0 whitespace-nowrap rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium tabular-nums text-fg-2 max-sm:hidden">{children}</span>;
}

export default function SimulationPage() {
  const t = useDict();
  const md = useModules();
  const sh = md.shell;
  const s = md.simu.landing;
  const ctx = useNavContext();
  const incidents = useArgos((st) => st.incidents);
  const domainLoaded = useArgos((st) => st.domainLoaded);
  const tracked = useArgos((st) => st.aircraft);
  const feed = useArgos((st) => st.aircraftFeed);
  const { n } = useFormat();

  const whatif = navItem("simulation")!;
  const chemlib = navItem("chemlib")!;
  const airOpen = itemVisible(navItem("simAir")!, ctx);
  const chemOpen = itemVisible(chemlib, ctx);
  // Tant que les permissions ne sont pas lues, on n'interroge pas la bibliothèque.
  const litNrbc = useCan("nrbc:view");
  const whatifOpen = itemVisible(whatif, ctx);

  // Aéronefs inscrits. La carte tient ce compte à jour quand elle est ouverte ;
  // sinon on lit la seule liste des inscrits — sans interroger le flux de
  // positions, dont le quota se garde pour la carte.
  const [registered, setRegistered] = useState<number | null>(null);
  useEffect(() => {
    if (!airOpen || feed) return;
    let vivant = true;
    void (async () => {
      // Le suivi aérien a sa propre permission : sans elle, la carte garde son tiret.
      if (!mayRead(await loadMyPermissions(), "aviation:view")) return;
      const { data } = await api.getAircraft();
      if (vivant && data) setRegistered(data.filter((a) => !a.archived).length);
    })();
    return () => {
      vivant = false;
    };
  }, [airOpen, feed]);
  const aircraft = feed ? tracked.length : registered;

  // Taille de la bibliothèque, pour l'entrée « Substances dangereuses ».
  const [sheets, setSheets] = useState<number | null>(null);
  useEffect(() => {
    if (!chemOpen || !litNrbc) return;
    let vivant = true;
    void api.getChemLibrary({ limit: 1 }).then(({ data }) => {
      if (vivant && data) setSheets(data.matched);
    });
    return () => {
      vivant = false;
    };
  }, [chemOpen, litNrbc]);

  const exercises = navItem("exercises")!;
  const running = useArgos((st) => st.exercisesBoard?.open ?? null);

  const drafts = (hazard: ScenarioHazard) => (st: ArgosState) =>
    st.scenariosRegister ? st.scenariosRegister.scenarios.filter((k) => k.hazard === hazard && k.status === "draft").length : null;
  const quakeDrafts = useArgos(drafts("quake"));
  const tsunamiDrafts = useArgos(drafts("tsunami"));
  const active = incidents.filter(isActiveIncident);
  const critical = active.filter((i) => i.sev === "high").length;
  const count = (v: number | null, c: { live_none: string; live_one: string; live_many: string }) =>
    v === null ? null : v === 0 ? c.live_none : v === 1 ? c.live_one : tpl(c.live_many, { n: n(v) });
  const fromIncidents = (v: number) => (domainLoaded ? v : null);
  const live: Record<SimKey, string | null> = {
    nrbc: count(fromIncidents(active.filter(isPlumeCandidate).length), s.nrbc),
    fire: count(fromIncidents(active.filter((i) => isFireType(i.type)).length), s.fire),
    flood: count(fromIncidents(active.filter((i) => isFloodType(i.type)).length), s.flood),
    // Ni le séisme ni le tsunami n'ont d'incident en cours à lire : ils disent ce que le registre attend d'eux.
    quake: count(quakeDrafts, s.quake),
    tsunami: count(tsunamiDrafts, s.tsunami),
    air: count(aircraft, s.air),
  };

  const replayable = incidents.filter((i) => !i.archived).length;
  const mosaicOpen = itemVisible(navItem("mosaic")!, ctx);

  return (
    <SectionLanding area="simulation" screens={false}>
      {/* S'exercer tous ensemble, sur les vrais écrans ; dessous, simuler un phénomène chacun pour soi. */}
      {itemVisible(exercises, ctx) && (
        <ScreenCard
          href={exercises.href}
          icon={exercises.icon}
          label={running ? running.name : md.exercice.eyebrow}
          meta={<Pill tone={running ? "amber" : "gray"} label={running ? md.exercice.status.open : navLabel("exercises", t)} size="sm" />}
        />
      )}

      {/* La simulation d'un côté, le réel de l'autre : on sait dans quel monde on joue. */}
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
          <dl className="flex items-end gap-5">
            <div className="flex items-baseline gap-1.5">
              <dd className="text-xl font-semibold leading-none tabular-nums text-fg">{domainLoaded ? n(active.length) : sh.m_none}</dd>
              <dt className="text-xs text-fg-2">{sh.m_active_incidents}</dt>
            </div>
            <div className="flex items-baseline gap-1.5">
              <dd className={`text-xl font-semibold leading-none tabular-nums ${critical > 0 ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>
                {domainLoaded ? n(critical) : sh.m_none}
              </dd>
              <dt className="text-xs text-fg-2">{sh.m_critical}</dt>
            </div>
          </dl>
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

      {/* Le fil de la section : ce qui a été joué, ce qui attend, ce qui s'annonce. */}
      <RegisterBand />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {SIMULATORS.map(({ sim, nav }) => (
          <SimulatorCard key={sim} sim={sim} nav={nav} live={live[sim]} />
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {whatifOpen ? (
          <ScreenCard
            href={whatif.href}
            icon={whatif.icon}
            label={navLabel("simulation", t)}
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
            meta={sheets !== null && sheets > 0 ? <Meta>{sheets === 1 ? s.chemlib_meta_one : tpl(s.chemlib_meta_many, { n: n(sheets) })}</Meta> : undefined}
          />
        ) : (
          <LockedEntry icon={chemlib.icon} label={navLabel("chemlib", t)} reason={lockReason(chemlib, ctx, s)} />
        )}
      </div>
    </SectionLanding>
  );
}
