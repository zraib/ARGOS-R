"use client";

// La fenêtre des quatre sections, posée sur le globe de l'accueil.
//
// Fenêtre NON modale : le globe reste visible et manipulable à côté d'elle,
// c'est tout l'intérêt d'arriver sur la carte. Sur grand écran elle est ancrée
// sur le bord de départ de la lecture (gauche, droite en arabe) ; sur
// téléphone c'est une feuille posée en bas. Refermée, il en reste un bouton
// « Sections » en bas de l'écran ; le logo de la barre du haut la rouvre aussi.
//
// La carte lit la place qu'elle occupe (`lib/launcher.ts`) pour garder le
// Maroc dans la partie visible.

import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { isResponsibleRole } from "@/lib/responsibility";
import { canReportIncident } from "@/lib/roles";
import { LAUNCHER_ID } from "@/lib/launcher";
import {
  HREF,
  SECTIONS,
  areaDef,
  areaEntryHref,
  areaLabel,
  areaVisible,
  moduleEnabled,
  navLabel,
  type NavArea,
  type SectionKey,
} from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useSectionFigures, type SectionFigure } from "@/components/home/useSectionFigures";

const TITRE_ID = "iris-launcher-titre";

function SectionTile({ area, figures, first }: { area: NavArea; figures: SectionFigure[]; first: boolean }) {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const key = area.key as SectionKey;
  const open = areaVisible(area, ctx);
  const name = areaLabel(key, t);

  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <SectionEmblem section={key} size={72} live={open} className="max-lg:!h-11 max-lg:!w-11" />
        {open ? (
          <Icon
            path={UI_ICONS.chevronRight}
            size={16}
            strokeWidth={2.2}
            className="mt-1 text-fg-3 transition-[color,transform] duration-150 group-hover:translate-x-0.5 group-hover:text-sec motion-reduce:group-hover:translate-x-0 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
          />
        ) : (
          <Icon path={UI_ICONS.key} size={15} className="mt-1 text-fg-3" />
        )}
      </span>
      <span className="mt-2.5 text-[15px] font-semibold leading-tight text-fg lg:mt-3 lg:text-base">{name}</span>
      {open ? (
        <dl className="mt-2 grid gap-x-3 gap-y-1 sm:grid-cols-2">
          {figures.map((f, i) => (
            <div key={f.label} className={`flex min-w-0 flex-col-reverse ${i > 0 ? "max-sm:hidden" : ""}`}>
              <dt className="line-clamp-2 text-xs leading-tight text-fg-2">{f.label}</dt>
              <dd className={`text-xl font-semibold leading-tight tabular-nums ${f.alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <span className="mt-2 text-xs leading-snug text-fg-3">{sh.hub_locked}</span>
      )}
    </>
  );

  const frame = "group flex h-full flex-col rounded-xl border p-3 lg:p-4";
  if (!open) {
    return <div className={`${frame} border-line bg-surface-2/60 opacity-70`}>{body}</div>;
  }
  return (
    <Link
      href={areaEntryHref(area, ctx)}
      data-launcher-first={first || undefined}
      className={`${frame} border-line bg-surface-2 outline-none transition-colors duration-150 hover:border-sec/60 hover:bg-surface-3 focus-visible:border-sec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--focus))]`}
    >
      {body}
    </Link>
  );
}

function LauncherPanel() {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const role = useArgos((s) => s.role);
  const openWizard = useArgos((s) => s.openWizard);
  const closeLauncher = useArgos((s) => s.closeLauncher);
  const ticker = useArgos((s) => s.feed[0]);
  const figures = useSectionFigures();
  const panelRef = useRef<HTMLElement>(null);

  const admin = areaDef("admin");
  const canDeclare = moduleEnabled("incidents", ctx) && canReportIncident(role);
  const firstOpen = SECTIONS.find((a) => areaVisible(a, ctx))?.key;

  // À l'ouverture, le clavier arrive dans la fenêtre : sur la première section
  // ouverte, à défaut sur le bouton de fermeture.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const cible = panel.querySelector<HTMLElement>("[data-launcher-first]") ?? panel.querySelector<HTMLElement>("button");
    cible?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      closeLauncher();
    }
  };

  const shortcut =
    "flex min-h-[40px] items-center gap-2 rounded-lg border border-line px-3 text-[13px] font-medium text-fg-2 transition-colors hover:border-line-strong hover:bg-surface-3 hover:text-fg max-lg:min-h-[44px]";

  return (
    <section
      ref={panelRef}
      id={LAUNCHER_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby={TITRE_ID}
      onKeyDown={onKeyDown}
      // Sur téléphone, la feuille passe devant les boutons flottants de la
      // coquille (z-40), comme les feuilles de la carte ; sur grand écran elle
      // reste sous eux.
      className="absolute inset-x-0 bottom-0 z-[45] flex max-h-[min(78%,640px)] animate-fade-in flex-col rounded-t-2xl border-t border-line bg-surface/95 shadow-overlay backdrop-blur-md motion-reduce:animate-none lg:inset-x-auto lg:bottom-auto lg:start-4 lg:top-4 lg:z-30 lg:max-h-[calc(100%-2rem)] lg:w-[540px] lg:rounded-card lg:border"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pe-2 ps-4 lg:ps-5">
        <h2 id={TITRE_ID} className="text-[15px] font-semibold text-fg">
          {sh.launcher_title}
        </h2>
        <button
          type="button"
          onClick={closeLauncher}
          aria-label={sh.launcher_close}
          title={sh.launcher_close}
          className="cible-tactile flex h-10 w-10 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <Icon path={UI_ICONS.close} size={18} />
        </button>
      </header>

      <div className="min-h-0 overflow-y-auto p-3 lg:p-4">
        <ul className="grid grid-cols-2 gap-2.5 lg:gap-3">
          {SECTIONS.map((area) => (
            <li key={area.key}>
              <SectionTile area={area} figures={figures[area.key as SectionKey]} first={area.key === firstOpen} />
            </li>
          ))}
        </ul>
      </div>

      {(canDeclare || isResponsibleRole(role) || areaVisible(admin, ctx) || ticker) && (
        <footer className="flex shrink-0 flex-col gap-3 border-t border-line px-3 py-3 lg:px-4">
          <div className="flex flex-wrap items-center gap-2">
            {canDeclare && (
              <button type="button" onClick={() => openWizard()} className="btn-primaire flex items-center gap-2 text-[13px]">
                <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
                {sh.hub_declare}
              </button>
            )}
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
          </div>
          {ticker && (
            <p className="flex min-w-0 items-baseline gap-2 text-xs text-fg-3">
              <span className="shrink-0 font-mono tabular-nums">{ticker.time}</span>
              <span className="truncate text-fg-2">{ticker.txt}</span>
            </p>
          )}
        </footer>
      )}
    </section>
  );
}

/** Le bouton qui rouvre la fenêtre, en bas du globe. */
function LauncherButton({ focusOnMount }: { focusOnMount: boolean }) {
  const sh = useModules().shell;
  const openLauncher = useArgos((s) => s.openLauncher);
  const ref = useRef<HTMLButtonElement>(null);

  // Fenêtre refermée au clavier ou à la souris : le focus revient ici, pas
  // au début de la page.
  useEffect(() => {
    if (focusOnMount) ref.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={openLauncher}
      aria-controls={LAUNCHER_ID}
      aria-expanded={false}
      className="absolute bottom-4 start-1/2 z-30 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface/95 pe-4 ps-3.5 text-sm font-semibold text-fg shadow-overlay backdrop-blur-md transition-colors hover:border-line-strong hover:bg-surface-3 rtl:translate-x-1/2"
    >
      <Icon path={NAV_ICONS.dashboard} size={16} className="text-accent" />
      {sh.launcher_show}
    </button>
  );
}

export function SectionLauncher() {
  const open = useArgos((s) => s.launcherOpen);
  // Le bouton ne prend le focus que s'il apparaît parce qu'on vient de fermer
  // la fenêtre — pas à l'arrivée sur un accueil déjà refermé.
  const wasOpen = useRef(open);
  const justClosed = wasOpen.current && !open;
  useEffect(() => {
    wasOpen.current = open;
  }, [open]);

  return open ? <LauncherPanel /> : <LauncherButton focusOnMount={justClosed} />;
}
