"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { warmAssistant } from "@/lib/ai/client";
import { AI_ENABLED } from "@/lib/ai/config";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useArgos, useDict, useModules } from "@/lib/store";
import Image from "next/image";
import Link from "next/link";
import { HOME_HREF, PROFILE_HREF, areaForPath, documentTitle, gateForPath, itemVisible, keptForReal, moduleEnabled } from "@/lib/nav";
import { useNavContext } from "@/lib/useNavContext";
import { api, getStoredToken, returnToReal } from "@/lib/api";
import { takeReturnNote } from "@/lib/exercise-seat";
import { tpl } from "@/lib/i18n/format";
import { hasPermission } from "@/lib/permissions";
import { useMyPermissions } from "@/lib/usePermissions";
import { Icon } from "@/components/ui/Icon";
import { UI_ICONS } from "@/lib/icons";
import { LoginScreen } from "@/components/shell/LoginScreen";
import { ChangePasswordScreen } from "@/components/shell/ChangePasswordScreen";
import { RoleChooserScreen } from "@/components/shell/RoleChooserScreen";
import { ExerciseBand } from "@/components/shell/ExerciseBand";
import { TopBar } from "@/components/shell/TopBar";
import { SectionRail } from "@/components/shell/SectionRail";
import { ContextBar } from "@/components/shell/ContextBar";
import { Toast } from "@/components/shell/Toast";
import { Copilot } from "@/components/shell/Copilot";
import { CallBar } from "@/components/voice/CallBar";
import { voiceCall } from "@/lib/voice-call";
import { FlashGate } from "@/components/comms/FlashGate";
import { ChatDock } from "@/components/shell/chat/ChatDock";
import { primeAudio } from "@/lib/sound";
import { installerKiosque } from "@/lib/kiosque";
import { useNavLabel } from "@/lib/responsibility";
import { QuakeAlert } from "@/components/flux/QuakeAlert";

// L'assistant de déclaration (formulaire en quatre étapes, brouillon rédigé par
// l'IA) n'est téléchargé qu'à sa première ouverture, puis monté le temps de
// la saisie : il n'alourdit pas chaque écran.
const IncidentWizard = dynamic(() => import("@/components/incidents/IncidentWizard").then((mod) => mod.IncidentWizard), {
  ssr: false,
});

// Les fenêtres du dispositif militaire (activer un PC FAR, signaler, clore…) : même règle.
const CommandWindows = dynamic(() => import("@/components/command/CommandWindows").then((mod) => mod.CommandWindows), {
  ssr: false,
});

// Le briefing flottant : on le garde sous les yeux d'un écran à l'autre.
const BriefingWindow = dynamic(() => import("@/components/briefing/BriefingWindow").then((mod) => mod.BriefingWindow), { ssr: false });

/**
 * Écran de blocage. Deux raisons, deux messages : le module est désactivé pour
 * toute la station (`station`), ou l'écran n'est pas ouvert au rôle actif.
 */
function DisabledNotice({ station }: { station: boolean }) {
  const m = useModules();
  return (
    <div className="flex flex-1 items-center justify-center p-4" style={{ minHeight: "60vh" }}>
      <div className="carte flex max-w-[420px] flex-col items-center gap-3 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-3 text-fg-3">
          <Icon path={UI_ICONS.stub} size={22} />
        </div>
        <h2 className="text-base font-semibold text-fg">{station ? m.shell.disabled_title : m.shell.locked_title}</h2>
        <p className="text-sm text-fg-2">{station ? m.shell.disabled_body : m.shell.locked_body}</p>
        <Link href={HOME_HREF} className="btn-secondaire mt-1 text-sm">
          {m.shell.locked_back}
        </Link>
      </div>
    </div>
  );
}

/** Dans un exercice : cet écran-là ne s'ouvre que dans le réel. */
function RealOnlyNotice() {
  const x = useModules().exercice;
  return (
    <div className="flex flex-1 items-center justify-center p-4" style={{ minHeight: "60vh" }}>
      <div className="carte flex max-w-[420px] flex-col items-center gap-3 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-3 text-fg-3">
          <Icon path={UI_ICONS.flag} size={22} />
        </div>
        <h2 className="text-base font-semibold text-fg">{x.real_only.title}</h2>
        <p className="text-sm text-fg-2">{x.real_only.body}</p>
        <button type="button" className="btn-secondaire mt-1 text-sm" onClick={() => returnToReal("left")}>
          {x.band.back}
        </button>
      </div>
    </div>
  );
}

/**
 * Coquille cliente de premier niveau. Gère l'hydratation des préférences, la
 * boucle de simulation en direct, la direction RTL/police et la porte d'auth.
 *
 * Une fois la session ouverte : la barre du haut (les quatre sections), le
 * menu de la section courante, le bandeau de contexte, puis l'écran — rendu
 * dans <main> par le routage de Next (`children`).
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const authed = useArgos((s) => s.authed);
  const prefsReady = useArgos((s) => s.prefsReady);
  const mustChangePassword = useArgos((s) => s.mustChangePassword);
  const mustChooseRole = useArgos((s) => s.mustChooseRole);
  const lang = useArgos((s) => s.lang);
  const role = useArgos((s) => s.role);
  const flags = useArgos((s) => s.flags);
  const exercise = useArgos((s) => s.exercise);
  const loadExercises = useArgos((s) => s.loadExercises);
  const showToast = useArgos((s) => s.showToast);
  const hydratePrefs = useArgos((s) => s.hydratePrefs);
  const setSession = useArgos((s) => s.setSession);
  const loadDomain = useArgos((s) => s.loadDomain);
  const rtConnect = useArgos((s) => s.rtConnect);
  const rtDisconnect = useArgos((s) => s.rtDisconnect);
  const toggleCopilot = useArgos((s) => s.toggleCopilot);
  const navOpen = useArgos((s) => s.navOpen);
  const wizOpen = useArgos((s) => s.wizOpen);
  const commandOpen = useArgos((s) => s.commandWindow !== null);
  const briefingOpen = useArgos((s) => s.briefingFor !== null);
  const closeNav = useArgos((s) => s.closeNav);
  const m = useModules();
  const t = useDict();
  const nameOf = useNavLabel();
  const navCtx = useNavContext();
  const permissions = useMyPermissions();
  // L'assistant et le dock des conversations suivent leur module : coupé
  // globalement ou fermé au rôle actif, ils disparaissent avec lui.
  const aiVisible = moduleEnabled("assistant", navCtx);
  const commsVisible = moduleEnabled("comms", navCtx);
  const ready = authed && !mustChangePassword && !mustChooseRole;
  const pathname = usePathname();
  const areaKey = areaForPath(pathname);
  const screen = gateForPath(pathname);
  // Écran verrouillé par la MÊME règle que le menu (`itemVisible`) : son module
  // (ou celui dont il dépend : un simulateur suit la carte) est coupé
  // globalement ou fermé au rôle actif, ou l'écran est réservé à d'autres
  // rôles. Une adresse tapée à la main n'ouvre pas ce que le menu ne montre pas.
  const moduleDisabled = screen !== null && !itemVisible(screen, navCtx);
  // Les comptes, le profil et les réglages sont ceux de la station.
  const realOnly = exercise !== null && ((screen !== null && keptForReal(screen.key, navCtx)) || pathname === PROFILE_HREF);
  // Un écran « plein cadre » (la carte) occupe toute la surface : ni marge ni
  // défilement. L'accueil en est un : c'est le globe.
  const home = pathname === HOME_HREF;
  // Sur la carte, le menu est un tiroir à toute largeur et le bandeau de contexte s'efface.
  const menuHidden = screen?.hidesMenu === true;
  const bleed = home || (screen?.bleed === true && !moduleDisabled);

  // Quitter l'accueil, par quelque lien que ce soit, vaut atterrissage : au
  // retour, le globe ne repart pas de l'espace (`homeLanded`).
  const etaitAccueil = useRef(home);
  useEffect(() => {
    if (etaitAccueil.current && !home) useArgos.getState().markHomeLanded();
    etaitAccueil.current = home;
  }, [home]);

  // Plein écran : pris au premier geste, dès l'écran de connexion.
  useEffect(() => installerKiosque(), []);

  useEffect(() => {
    hydratePrefs();
    // Restaure la session API (rôle résolu serveur + flags + fonctionnalités)
    // depuis le jeton si présent — survit au rafraîchissement et à la nav dure.
    const token = getStoredToken();
    if (!token) return;
    api.me()
      .then((r) => {
        const resolved = r.data?.role;
        if (resolved) setSession(token, resolved);
      })
      .catch(() => {});
  }, [hydratePrefs, setSession]);

  // Charge le domaine (incidents, unités, hôpitaux, fil) dès que la session est
  // prête — après le login comme après une restauration de session.
  useEffect(() => {
    if (!ready) return;
    void loadDomain();
  }, [ready, loadDomain]);

  // L'exercice en cours, s'il y en a un : le menu du compte propose d'y entrer.
  const permissionsKnown = permissions !== null;
  useEffect(() => {
    if (ready && permissionsKnown) void loadExercises();
  }, [ready, permissionsKnown, role, loadExercises]);

  // La vigilance des régions : l'accueil et la cloche s'en servent sur tous les écrans.
  const loadWatch = useArgos((s) => s.loadWatch);
  useEffect(() => {
    if (ready && permissionsKnown) void loadWatch();
  }, [ready, permissionsKnown, role, loadWatch]);

  // Dans un exercice, tout l'écran commence sous son bandeau.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-exercice", exercise !== null);
  }, [exercise]);

  // Revenu d'un exercice : on dit pourquoi, une fois.
  useEffect(() => {
    if (!ready || !prefsReady || exercise) return;
    const note = takeReturnNote();
    if (note) showToast(tpl(m.exercice.returned[note.why], { name: note.name }));
  }, [ready, prefsReady, exercise, showToast, m]);

  // PRÉCHAUFFAGE DU MODÈLE, dès la session ouverte : l'API charge le modèle de
  // la station et met la consigne en cache (premier appel à froid mesuré à
  // ~80 s). Seulement pour un compte qui a l'assistant ; rien n'attend la
  // réponse, et un échec ne casse rien.
  const canAssist = hasPermission(permissions, "assistant:view");
  useEffect(() => {
    if (ready && canAssist && AI_ENABLED) warmAssistant(useArgos.getState().lang);
  }, [ready, canAssist]);

  // Les signatures sonores s'amorcent au premier geste : sans cela le premier
  // message reçu après le chargement restait muet.
  useEffect(() => {
    if (ready) primeAudio();
  }, [ready]);

  // Flux temps réel : ouvert avec la session, fermé avec elle. Le brancher ici
  // plutôt que sur l'écran de communication est délibéré : la cloche doit
  // compter les messages même quand on regarde la carte, et un officier reste
  // joignable où qu'il soit dans l'application. Il appartient au centre de
  // communication : un rôle qui n'y a pas accès ne l'ouvre pas.
  const canConverse = hasPermission(permissions, "comms:view");
  useEffect(() => {
    if (!ready || !canConverse) return;
    rtConnect();
    return () => rtDisconnect();
  }, [ready, canConverse, rtConnect, rtDisconnect]);

  // Salle vocale : la page qui se ferme (ou se recharge) en sort aussitôt,
  // au lieu d'y laisser un fantôme jusqu'à la fin du sursis du serveur.
  useEffect(() => {
    const sortir = () => voiceCall.leaveOnUnload();
    window.addEventListener("pagehide", sortir);
    return () => window.removeEventListener("pagehide", sortir);
  }, []);

  // Boucles ouvertes : un ordre reçu doit apparaître sans qu'on recharge (ADR 0007, P1-b).
  // Pas de WebSocket ni de dépendance nouvelle ; EMQX prendra le relais en
  // production sans changer le contrat de `/missions/inbox`.
  useEffect(() => {
    if (!ready) return;
    void useArgos.getState().loadMissions();
    // Posture nationale + comptes rendus manquants (lot P3).
    void useArgos.getState().loadPosture();
    const missionsId = setInterval(() => {
      void useArgos.getState().loadMissions();
      void useArgos.getState().loadPosture();
    }, 15_000);
    return () => clearInterval(missionsId);
  }, [ready]);

  // Raccourci global ⌘K / Ctrl+K → ouvre/ferme le Copilot si le module est visible.
  useEffect(() => {
    if (!ready || !aiVisible) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;
      if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCopilot();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, aiVisible, toggleCopilot]);

  // Le tiroir n'existe que sous 1024 px. Revenu en grand écran, il se referme :
  // l'écran ne reste pas inerte derrière un tiroir qui n'est plus là.
  useEffect(() => {
    const large = window.matchMedia("(min-width: 1024px)");
    const refermer = () => {
      if (large.matches && !menuHidden) closeNav();
    };
    large.addEventListener("change", refermer);
    return () => large.removeEventListener("change", refermer);
  }, [closeNav, menuHidden]);

  const dir = lang === "ar" ? "rtl" : "ltr";

  // Langue et sens d'écriture se posent AUSSI sur <html> : une boîte de
  // dialogue est rendue dans <body>, hors de ce cadre, et resterait de gauche à
  // droite quand l'interface est en arabe ; un lecteur d'écran choisit sa voix
  // d'après `lang` à la racine.
  useEffect(() => {
    // Avant que la langue du poste soit relue, `lang` vaut encore le français
    // par défaut : on laisse ce que le script d'amorçage a posé.
    if (!prefsReady) return;
    const racine = document.documentElement;
    racine.lang = lang;
    racine.dir = dir;
  }, [prefsReady, lang, dir]);

  // L'onglet du navigateur porte le nom de l'écran : plusieurs onglets IRIS
  // ouverts se distinguent, et un lecteur d'écran annonce où l'on arrive.
  const titreOnglet = !ready ? t.app : home ? `${m.shell.launcher_globe} — ${t.app}` : `${documentTitle(pathname, t, nameOf)} — ${t.app}`;
  useEffect(() => {
    if (prefsReady) document.title = exercise ? `${m.exercice.word.toUpperCase()} · ${titreOnglet}` : titreOnglet;
  }, [prefsReady, titreOnglet, exercise, m]);

  // Tant que la session de l'onglet n'est pas relue, on ne sait pas qui est
  // là : montrer l'écran de connexion à quelqu'un de déjà connecté (à chaque
  // rechargement) ferait croire à une déconnexion. On attend sur un fond neutre.
  if (!prefsReady) {
    return (
      <div className="flex h-dvh w-full items-center justify-center bg-app" aria-busy="true">
        <Image src="/iris-logo.png" alt="" width={72} height={72} className="h-[72px] w-[72px] animate-pulse opacity-80 motion-reduce:animate-none" style={{ objectFit: "contain" }} priority />
      </div>
    );
  }

  if (!authed) {
    return (
      <div dir={dir}>
        <LoginScreen />
        <Toast />
      </div>
    );
  }

  // Étapes post-login : changement du mot de passe temporaire, puis sélection
  // du rôle pour les comptes multi-rôles, avant l'accès à la plateforme.
  if (mustChangePassword) {
    return (
      <div dir={dir}>
        <ChangePasswordScreen />
        <Toast />
      </div>
    );
  }
  if (mustChooseRole) {
    return (
      <div dir={dir}>
        <RoleChooserScreen />
        <Toast />
      </div>
    );
  }

  return (
    <div
      dir={dir}
      // `h-dvh` et non `h-screen` : sur mobile la barre d'adresse se rétracte et
      // `100vh` déborde alors de l'écran, coupant le bas de la page.
      // `data-section` pose la couleur de la section courante (--sec, globals.css).
      data-section={areaKey ?? undefined}
      className="flex h-dvh w-full flex-col overflow-hidden bg-app pt-[var(--bandeau)] font-sans text-fg"
    >
      {exercise && <ExerciseBand seat={exercise} />}
      {/* Tiroir de navigation ouvert (sous 1024 px) : tout le reste est inerte,
          la tabulation et le lecteur d'écran restent dans le tiroir. */}
      <a href="#contenu" className="lien-evitement" inert={navOpen}>
        {m.shell.top_skip}
      </a>
      <div className="contents" inert={navOpen}>
        <TopBar />
      </div>
      <div className="flex min-h-0 flex-1">
        <SectionRail />
        {/* Voile du tiroir mobile : assombrit le contenu et le referme au toucher.
            Absent au clavier de la navigation (aria-hidden) car le tiroir offre
            déjà sa propre fermeture. Il passe AU-DESSUS des boutons flottants
            (z-40) et de la carte plein écran (z-45), sous le tiroir (z-50) :
            menu ouvert, rien d'autre ne doit rester cliquable. */}
        {navOpen && (
          <div
            onClick={closeNav}
            aria-hidden
            className={`fixed inset-0 z-[46] bg-black/60 backdrop-blur-[1px] ${menuHidden ? "" : "lg:hidden"}`}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col" inert={navOpen}>
          {menuHidden && screen ? <h1 className="sr-only">{nameOf(screen.key)}</h1> : <ContextBar />}
          <CallBar />
          {/* Marges resserrées sur mobile : 24 px de gouttière sur un écran de
              375 px amputerait le contenu de 13 %. La marge basse laisse le
              dernier élément d'une page défiler AU-DESSUS des boutons flottants
              (assistant, conversations) au lieu de rester dessous. `relative` :
              un texte réservé aux lecteurs d'écran (`sr-only`, en position
              absolue) doit rester ancré ICI, sinon il allonge le document entier. */}
          <main
            id="contenu"
            // Une page qui défile s'atteint au clavier : sans cela, un écran de
            // lecture (Analytique, Prédiction) ne se parcourt qu'à la souris.
            tabIndex={bleed ? -1 : 0}
            className={`flex min-h-0 flex-1 flex-col ${bleed ? "outline-none" : "focus-visible:-outline-offset-2"} ${
              bleed ? "relative overflow-hidden" : `relative overflow-y-auto p-3 sm:p-4 lg:p-6 ${aiVisible || commsVisible ? "pb-24 sm:pb-24 lg:pb-24" : ""}`
            }`}
          >
            {realOnly ? <RealOnlyNotice /> : moduleDisabled ? <DisabledNotice station={screen !== null && flags[screen.gate ?? screen.key] === false} /> : children}
          </main>
        </div>
      </div>
      {wizOpen && <IncidentWizard />}
      {briefingOpen && <BriefingWindow />}
      {commandOpen && <CommandWindows />}
      <QuakeAlert />
      <Toast />
      {commsVisible && <ChatDock besideCopilot={aiVisible} />}
      {commsVisible && <FlashGate />}
      {aiVisible && <Copilot />}
    </div>
  );
}
