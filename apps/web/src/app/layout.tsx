import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppFrame } from "@/components/shell/AppFrame";

// Pas de `title` ici : Next pose le titre des métadonnées APRÈS
// l'hydratation et écrasait le nom d'écran que `AppFrame` donne à l'onglet.
// Le `<title>` de départ est écrit dans le `<head>` ci-dessous ; `AppFrame`
// le remplace par le nom de l'écran.
export const metadata: Metadata = {
  description:
    "IRIS — Système Intégré de Gestion et de Coordination des Opérations de Secours. Plateforme de commandement pour la gestion de crise (vue nationale).",
};

export const viewport: Viewport = {
  themeColor: "#0B110F",
  width: "device-width",
  initialScale: 1,
};

// Applique le thème, la langue et le sens d'écriture persistés AVANT
// l'hydratation : un poste réglé en clair ou en arabe ne s'ouvre pas une
// fraction de seconde en sombre et de gauche à droite.
const themeBootstrap = `(function(){var r=document.documentElement;try{var t=localStorage.getItem('kanban_rdia_theme');r.classList.toggle('dark',(t||'dark')!=='light');var l=localStorage.getItem('argos_lang');if(l==='ar'||l==='en'){r.lang=l;}if(l==='ar'){r.dir='rtl';}}catch(e){r.classList.add('dark');}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="dark" suppressHydrationWarning>
      <head>
        <title>IRIS</title>
        <link rel="stylesheet" href="/fonts/fonts.css" />
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      {/* `suppressHydrationWarning` : des extensions de navigateur (ColorZilla,
          Grammarly, gestionnaires de mots de passe…) injectent leurs attributs
          sur <body> AVANT l'hydratation — React signalait alors un écart
          serveur/client qui n'est pas de notre fait. La suppression ne porte
          que sur les attributs de CET élément, jamais sur ses enfants. */}
      <body className="font-sans" suppressHydrationWarning>
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
