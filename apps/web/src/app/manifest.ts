import type { MetadataRoute } from "next";

/**
 * IRIS installé comme une application (Edge, Chrome : « Installer IRIS »)
 * s'ouvre en plein écran, sans barre d'adresse ni onglets — sans attendre le
 * premier geste que le navigateur exige d'une page ordinaire (lib/kiosque.ts).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "IRIS",
    short_name: "IRIS",
    description: "Poste de commandement pour la gestion de crise.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    background_color: "#0B110F",
    theme_color: "#0B110F",
    icons: [
      { src: "/iris-192.png", sizes: "192x192", type: "image/png" },
      { src: "/iris-logo.png", sizes: "512x512", type: "image/png" },
      { src: "/iris-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
