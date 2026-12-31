"use client";

// La fenêtre des quatre sections, posée sur le globe de l'accueil.
//
// Fenêtre NON modale : le globe reste visible et manipulable à côté d'elle,
// c'est tout l'intérêt d'arriver sur la carte. Sur grand écran elle est ancrée
// sur le bord de départ de la lecture (gauche, droite en arabe) ; sur
// téléphone c'est une feuille posée en bas. Refermée, il en reste un bouton
// « Sections » en bas de l'écran ; le logo de la barre du haut la rouvre aussi.
//
// Une ligne par section : son emblème, son nom, ses chiffres (libellé
// d'abord). La carte lit la place qu'occupe la fenêtre (`lib/launcher.ts`)
// pour garder le Maroc dans la partie visible.

import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useArgos, useDict, useModules } from "@/lib/store";
import { SignalButton } from "@/components/command/SignalButton";
import { Icon } from "@/components/ui/Icon";
import { NAV_ICONS, UI_ICONS } from "@/lib/icons";
import { SectionEmblem } from "@/components/emblems/SectionEmblem";
import { isResponsibleRole } from "@/lib/responsibility";
import { useCan } from "@/lib/usePermissions";
import { LAUNCHER_ID } from "@/lib/launcher";
import {
  HREF,
  SECTIONS,
  areaDef,
  areaEntryHref,
  areaLabel,
  areaVisible,
  moduleEnabled,
  type NavArea,
  type SectionKey,
} from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { useSectionFigures, type SectionFigure } from "@/components/home/useSectionFigures";
import { useNavLabel } from "@/lib/responsibility";

const TITRE_ID = "iris-launcher-titre";

/** Sortie de la fenêtre, en millisecondes : assez pour se voir, pas pour se faire attendre. */
const SORTIE_MS = 150;

/**
 * Écran bas (téléphone couché, fort zoom du navigateur) : la fenêtre défile
 * d'un seul tenant et les emblèmes s'effacent, pour que la ligne qui a le
 * focus reste lisible.
 */
const ECRAN_BAS = "[@media(max-height:560px)]";

function Figures({ figures }: { figures: SectionFigure[] }) {
  const sh = useModules().shell;
  const chiffres = figures.filter((f) => f.value !== null);
  const etats = figures.filter((f) => f.value === null);
  return (
    <>
      {chiffres.length > 0 && (
        <dl className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5">
          {chiffres.map((f) => (
            <div key={f.label} className="flex items-baseline gap-1.5">
              <dt className="text-xs text-fg-2">{f.label}</dt>
              <dd className={`text-sm font-semibold tabular-nums ${f.alert ? "text-red-700 dark:text-danger-400" : "text-fg"}`}>
                {f.unknown ? (
                  <>
                    <span aria-hidden>{f.value}</span>
                    <span className="sr-only">{sh.m_none_sr}</span>
                  </>
                ) : (
                  f.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {etats.map((f) => (
        <span key={f.label} className="mt-0.5 block text-xs text-fg-2">
          {f.label}
        </span>
      ))}
    </>
  );
}

function SectionRow({ area, figures }: { area: NavArea; figures: SectionFigure[] }) {
  const t = useDict();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const key = area.key as SectionKey;
  const open = areaVisible(area, ctx);
  const name = areaLabel(key, t);

  const ligne = "group flex items-center gap-3 rounded-xl px-2.5 py-2";
  const emblem = (
    <SectionEmblem section={key} size={44} live={open} className={`shrink-0 ${ECRAN_BAS}:hidden ${open ? "" : "opacity-50"}`} />
  );

  if (!open) {
    return (
      <div className={ligne}>
        {emblem}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-tight text-fg-2">{name}</span>
          <span className="mt-0.5 block text-xs text-fg-2">{sh.hub_locked}</span>
        </span>
        <Icon path={UI_ICONS.key} size={15} className="shrink-0 text-fg-3" />
      </div>
    );
  }
  return (
    <Link
      href={areaEntryHref(area, ctx)}
      className={`${ligne} outline-none transition-colors duration-150 hover:bg-surface-3 focus-visible:bg-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--focus))]`}
    >
      {emblem}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight text-fg">{name}</span>
        <Figures figures={figures} />
      </span>
      <Icon
        path={UI_ICONS.chevronRight}
        size={16}
        strokeWidth={2.2}
        className="shrink-0 text-fg-3 transition-colors duration-150 group-hover:text-sec rtl:rotate-180"
      />
    </Link>
  );
}

function LauncherPanel() {
  const t = useDict();
  const nameOf = useNavLabel();
  const sh = useModules().shell;
  const ctx = useNavContext();
  const role = useArgos((s) => s.role);
  const openWizard = useArgos((s) => s.openWizard);
  const closeLauncher = useArgos((s) => s.closeLauncher);
  const figures = useSectionFigures();
  const panelRef = useRef<HTMLElement>(null);
  const sortie = useRef<Animation | null>(null);

  const admin = areaDef("admin");
  const mayDeclare = useCan("incidents:create");
  const canDeclare = moduleEnabled("incidents", ctx) && mayDeclare;
  const maySignal = useCan("signals:create");

  // À l'ouverture, le clavier arrive sur la fenêtre elle-même : le lecteur
  // d'écran annonce « Sections, boîte de dialogue », et aucune ligne ne paraît
  // choisie d'avance. Tab mène ensuite à la première section. La fenêtre ne
  // porte pas d'anneau : elle n'est pas une commande, seules ses lignes en ont.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => () => sortie.current?.cancel(), []);

  // La fenêtre s'efface avant de se démonter ; la caméra descend aussitôt
  // après. Sans animation demandée, elle se ferme d'un coup.
  const fermer = () => {
    const panel = panelRef.current;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!panel || calme || typeof panel.animate !== "function") {
      closeLauncher();
      return;
    }
    if (sortie.current) return;
    const basse = !window.matchMedia("(min-width: 1024px)").matches;
    const sens = document.documentElement.dir === "rtl" ? 1 : -1;
    const depart = basse ? "translateY(12px)" : `translateX(${sens * 8}px)`;
    sortie.current = panel.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: depart }], {
      duration: SORTIE_MS,
      easing: "ease-in",
      fill: "forwards",
    });
    sortie.current.onfinish = () => closeLauncher();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      fermer();
    }
  };

  // Échap referme aussi la fenêtre quand le clavier est sur le globe (après
  // l'avoir tourné, par exemple) ou nulle part. Pas quand il est dans une
  // autre fenêtre ou un menu, qui ont leur propre Échap.
  const fermerRef = useRef(fermer);
  useEffect(() => {
    fermerRef.current = fermer;
  });
  useEffect(() => {
    const surLeGlobe = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const cible = e.target instanceof Element ? e.target : null;
      const libre = !cible || cible === document.body || cible.closest(".carte-page") !== null;
      if (!libre || cible?.closest(`#${LAUNCHER_ID}`)) return;
      const { wizOpen, copilotOpen } = useArgos.getState();
      if (wizOpen || copilotOpen) return;
      e.preventDefault();
      fermerRef.current();
    };
    document.addEventListener("keydown", surLeGlobe);
    return () => document.removeEventListener("keydown", surLeGlobe);
  }, []);

  const shortcut =
    "flex min-h-[40px] items-center gap-2 rounded-lg border border-line px-3 text-[13px] font-medium text-fg-2 transition-colors hover:border-line-strong hover:bg-surface-3 hover:text-fg max-lg:min-h-[44px]";

  return (
    <section
      ref={panelRef}
      id={LAUNCHER_ID}
      role="dialog"
      aria-modal="false"
      aria-labelledby={TITRE_ID}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      // Sur téléphone, la feuille passe devant les boutons flottants de la
      // coquille (z-40), qui se cachent tant qu'elle est ouverte
      // (`useHiddenUnderLauncher`) ; sur grand écran elle reste sous eux.
      // Toute la fenêtre défile d'un tenant, l'en-tête reste en haut.
      className={`absolute inset-x-0 bottom-0 z-[45] flex max-h-[min(78%,560px)] animate-fade-in flex-col overflow-y-auto overscroll-contain rounded-t-2xl border-t border-line bg-surface/95 shadow-overlay outline-none backdrop-blur-md focus-visible:outline-none motion-reduce:animate-none ${ECRAN_BAS}:max-h-[92%] lg:inset-x-auto lg:bottom-auto lg:start-4 lg:top-4 lg:z-30 lg:max-h-[calc(100%-2rem)] lg:w-[400px] lg:rounded-card lg:border`}
    >
      <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface/95 py-1.5 pe-1.5 ps-4">
        <h2 id={TITRE_ID} className="text-[15px] font-semibold text-fg">
          {sh.launcher_title}
        </h2>
        <button
          type="button"
          onClick={fermer}
          aria-label={sh.launcher_close}
          title={sh.launcher_close}
          className="cible-tactile flex h-10 w-10 items-center justify-center rounded-lg text-fg-2 transition-colors hover:bg-surface-3 hover:text-fg"
        >
          <Icon path={UI_ICONS.close} size={18} />
        </button>
      </header>

      <ul className="flex flex-col gap-0.5 p-1.5">
        {SECTIONS.map((area) => (
          <li key={area.key}>
            <SectionRow area={area} figures={figures[area.key as SectionKey]} />
          </li>
        ))}
      </ul>

      {(canDeclare || maySignal || isResponsibleRole(role) || areaVisible(admin, ctx)) && (
        <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line p-3">
          {canDeclare && (
            <button type="button" onClick={() => openWizard()} className="btn-primaire flex items-center gap-2 text-[13px]">
              <Icon path={UI_ICONS.plus} size={15} strokeWidth={2.4} />
              {sh.hub_declare}
            </button>
          )}
          <SignalButton className="text-[13px]" />
          {isResponsibleRole(role) && (
            <Link href={HREF.myresp} className={shortcut}>
              <Icon path={UI_ICONS.shield} size={15} className="text-fg-3" />
              {nameOf("myresp")}
            </Link>
          )}
          {areaVisible(admin, ctx) && (
            <Link href={admin.href} className={shortcut}>
              <Icon path={admin.icon} size={15} className="text-fg-3" />
              {areaLabel("admin", t)}
            </Link>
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
      // Centré en bas ; sur téléphone, centré dans la place que laissent les
      // boutons flottants (conversations, Copilot) au bout de la ligne.
      // L'anneau de focus a un liseré de surface : posé sur l'imagerie, il
      // resterait sinon invisible sur les terres claires comme sur l'espace.
      className="absolute bottom-4 start-1/2 z-30 flex h-11 -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface/95 pe-4 ps-3.5 text-sm font-semibold text-fg shadow-overlay backdrop-blur-md transition-colors hover:border-line-strong hover:bg-surface-3 focus-visible:shadow-[0_0_0_3px_rgb(var(--surface))] focus-visible:outline-offset-[3px] rtl:translate-x-1/2 max-sm:end-[8.5rem] max-sm:start-4 max-sm:mx-auto max-sm:w-fit max-sm:translate-x-0 max-sm:rtl:translate-x-0"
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
