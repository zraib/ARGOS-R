"use client";

// Accueil de la plateforme : quatre sections, quatre grandes entrées.
//
// Chaque carte dit ce que la section contient, donne deux chiffres vivants et
// mène à sa page d'accueil. Une section fermée au rôle actif reste affichée,
// verrouillée : on sait qu'elle existe, on sait qu'on n'y a pas accès.

import Link from "next/link";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { isActiveIncident, isPlumeCandidate } from "@/lib/derive";
import { isResponsibleRole } from "@/lib/responsibility";
import { canReportIncident } from "@/lib/roles";
import {
  HREF,
  SECTIONS,
  areaDef,
  areaEntryHref,
  areaItems,
  areaLabel,
  areaVisible,
  itemVisible,
  moduleEnabled,
  navLabel,
  visibleGroups,
  type NavArea,
  type SectionKey,
} from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useFormat } from "@/lib/i18n/useFormat";

interface Figure {
  value: string;
  label: string;
  /** Le chiffre signale une tension (incidents critiques) : il passe au rouge. */
  alert?: boolean;
}

/** Les deux chiffres de chaque carte, lus dans l'état déjà chargé. */
function useFigures(): Record<SectionKey, Figure[]> {
  const sh = useModules().shell;
  const ctx = useNavContext();
  const { n } = useFormat();
  const incidents = useArgos((s) => s.incidents);
  const units = useArgos((s) => s.units);
  const hospitals = useArgos((s) => s.hospitals);
  const quakes = useArgos((s) => s.quakes);

  const active = incidents.filter(isActiveIncident);
  const critical = active.filter((i) => i.sev === "high").length;
  const freeBeds = hospitals.reduce((sum, h) => sum + Math.max(0, h.lits - h.occ), 0);
  const maxMag = quakes.reduce((max, q) => Math.max(max, q.mag), 0);
  const simulators = visibleGroups(areaDef("simulation"), ctx).find((g) => g.key === "scenarios")?.items.length ?? 0;

  return {
    anticipation: [
      { value: n(quakes.length), label: sh.m_quakes },
      { value: maxMag > 0 ? maxMag.toFixed(1) : sh.m_none, label: sh.m_mag_max },
    ],
    capacite: [
      { value: n(units.filter((u) => u.dispo === "ready").length), label: sh.m_units_ready },
      { value: n(freeBeds), label: sh.m_beds_free_short },
    ],
    operations: [
      { value: n(active.length), label: sh.m_active_incidents },
      { value: n(critical), label: sh.m_critical, alert: critical > 0 },
    ],
    simulation: [
      { value: n(simulators), label: sh.m_simulators },
      { value: n(active.filter(isPlumeCandidate).length), label: sh.m_chem_incidents },
    ],
  };
}

function SectionCard({ area, figures, index }: { area: NavArea; figures: Figure[]; index: number }) {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const key = area.key as SectionKey;
  const open = areaVisible(area, ctx);
  const name = areaLabel(key, t);
  const copy = sh.sections[key];
  const screens = areaItems(area)
    .slice(1)
    .filter((it) => itemVisible(it, ctx));

  return (
    <article
      data-section={key}
      aria-labelledby={`section-${key}`}
      className={`carte group relative flex animate-fade-in-up flex-col overflow-hidden transition-[border-color,box-shadow,transform] duration-200 ${
        open ? "hover:-translate-y-1 hover:border-sec/60 hover:shadow-raised motion-reduce:hover:translate-y-0" : "opacity-60"
      }`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      {/* Scène de l'emblème : un halo à la couleur de la section, rien d'autre.
          Sur téléphone la carte se resserre (emblème réduit, nom, un chiffre) :
          les quatre sections tiennent ensemble à l'écran, sans défiler. */}
      <div className="relative flex h-28 items-center justify-center overflow-hidden border-b border-line bg-surface-2 sm:h-52 xl:h-56">
        <div
          aria-hidden
          className="absolute inset-0 opacity-70"
          style={{ background: "radial-gradient(60% 70% at 50% 60%, rgb(var(--sec) / 0.22), transparent 70%)" }}
        />
        <div className="relative max-sm:scale-[0.62]">
          <SectionEmblem section={key} size={164} live={open} className="transition-transform duration-300 group-hover:scale-105 motion-reduce:group-hover:scale-100" />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-5">
        <div>
          <p className="surtitre text-sec max-sm:hidden">{copy.tagline}</p>
          <h2 id={`section-${key}`} className="text-base font-semibold tracking-tight text-fg sm:mt-1 sm:text-xl">
            {open ? (
              // Le lien du titre couvre toute la carte ; les liens d'écran, plus
              // bas, repassent au-dessus de lui.
              <Link href={areaEntryHref(area, ctx)} className="text-fg outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[rgb(var(--focus))]">
                {name}
              </Link>
            ) : (
              name
            )}
          </h2>
          <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2 max-sm:hidden">{copy.desc}</p>
        </div>

        <dl className="grid gap-3 sm:grid-cols-2">
          {figures.map((f, i) => (
            <div key={f.label} className={`rounded-xl border border-line bg-surface-2 px-3 py-2.5 ${i > 0 ? "max-sm:hidden" : ""}`}>
              <dd className={`text-2xl font-semibold leading-none tabular-nums ${f.alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{f.value}</dd>
              <dt className="mt-1.5 text-xs leading-tight text-fg-2">{f.label}</dt>
            </div>
          ))}
        </dl>

        {open ? (
          <>
            <ul className="relative z-10 flex flex-wrap gap-1.5 max-sm:hidden">
              {screens.slice(0, 5).map((it) => (
                <li key={it.key}>
                  <Link
                    href={it.href}
                    // Seules les quatre entrées de section sont préchargées :
                    // vingt-cinq écrans d'avance doubleraient le poids de l'accueil.
                    prefetch={false}
                    className="flex min-h-[28px] items-center rounded-full border border-line px-2.5 text-xs font-medium text-fg-2 transition-colors hover:border-sec/50 hover:bg-sec/10 hover:text-fg max-lg:min-h-[36px]"
                  >
                    {navLabel(it.key, t)}
                  </Link>
                </li>
              ))}
              {screens.length > 5 && <li className="flex items-center px-1 text-xs text-fg-3">+{screens.length - 5}</li>}
            </ul>
            <div className="mt-auto flex items-center justify-between border-t border-line pt-3.5 text-[13px] max-sm:hidden">
              <span className="text-fg-3">{sh.hub_screens.replace("{n}", String(screens.length + 1))}</span>
              <span aria-hidden className="flex items-center gap-1.5 font-semibold text-sec">
                {sh.hub_open}
                <Icon path={UI_ICONS.chevronRight} size={14} strokeWidth={2.4} className="transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
              </span>
            </div>
          </>
        ) : (
          <p className="mt-auto flex items-center gap-2 border-t border-line pt-3 text-xs text-fg-3 sm:pt-3.5 sm:text-[13px]">
            <Icon path={UI_ICONS.key} size={14} />
            {sh.hub_locked}
          </p>
        )}
      </div>
    </article>
  );
}

export default function Home() {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const sessionUser = useArgos((s) => s.sessionUser);
  const role = useArgos((s) => s.role);
  const openWizard = useArgos((s) => s.openWizard);
  const ticker = useArgos((s) => s.feed[0]);
  const figures = useFigures();

  const admin = areaDef("admin");
  const title = sessionUser?.nom ? sh.hub_title.replace("{nom}", sessionUser.nom) : sh.hub_title_anon;
  const canDeclare = moduleEnabled("incidents", ctx) && canReportIncident(role);
  const shortcut = "flex min-h-[36px] items-center gap-2 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-fg-2 transition-colors hover:border-line-strong hover:text-fg max-lg:min-h-[44px]";

  return (
    <div className="mx-auto flex w-full max-w-[1480px] flex-col gap-6 lg:gap-8 lg:pt-2">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="surtitre text-accent">{sh.hub_eyebrow}</p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-fg sm:text-[28px]">{title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-fg-2">{sh.hub_subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isResponsibleRole(role) && (
            <Link href={HREF.myresp} className={shortcut}>
              <Icon path={UI_ICONS.shield} size={15} className="text-fg-3" />
              {navLabel("myresp", t)}
            </Link>
          )}
          {areaVisible(admin, ctx) && (
            <Link href={admin.href} className={shortcut}>
              <Icon path={admin.icon} size={15} className="text-fg-3" />
              {areaLabel("admin", t)}
            </Link>
          )}
          {canDeclare && (
            <button onClick={() => openWizard()} className="btn-primaire flex items-center gap-2 text-[13px]">
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {sh.hub_declare}
            </button>
          )}
        </div>
      </header>

      <section aria-label={sh.hub_sections} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-5">
        {SECTIONS.map((area, i) => (
          <SectionCard key={area.key} area={area} figures={figures[area.key as SectionKey]} index={i} />
        ))}
      </section>

      <p className="flex min-w-0 items-center gap-2.5 text-xs text-fg-3" aria-live="off">
        <span className="surtitre shrink-0">{sh.hub_last_event}</span>
        {ticker ? (
          <>
            <span className="shrink-0 font-mono tabular-nums">{ticker.time}</span>
            <span className="truncate text-fg-2">{ticker.txt}</span>
          </>
        ) : (
          <span>{sh.hub_no_event}</span>
        )}
      </p>
    </div>
  );
}
