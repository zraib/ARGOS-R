import type { SectionKey } from "@/lib/nav";
import { EmblemArt } from "./EmblemArt";
import { LiveEmblem } from "./LiveEmblem";

/**
 * Emblème d'une section : une petite maquette posée sur son socle — un radar
 * (Anticipation), un camp de base (Capacité), une mosaïque d'incidents
 * (Opérations), un bac à sable de scénario (Simulation).
 *
 * Contrat : un carré de `size` pixels, coloré par `--sec` (l'emblème pose son
 * propre `data-section`). Par défaut c'est un dessin fixe, sans script.
 * `live` demande la maquette animée en 3D, réservée à l'accueil : le dessin
 * s'affiche d'abord, la scène prend sa place quand elle est prête — et le
 * dessin reste si le navigateur n'a pas WebGL ou si l'utilisateur a demandé
 * moins de mouvement.
 *
 * Ce fichier ne touche à rien du navigateur : il se rend aussi côté serveur.
 */
export function SectionEmblem({
  section,
  size = 96,
  live = false,
  className = "",
}: {
  section: SectionKey;
  size?: number;
  live?: boolean;
  className?: string;
}) {
  const art = <EmblemArt section={section} />;
  return (
    <span
      data-section={section}
      data-live={live || undefined}
      aria-hidden
      // `--em-hi` / `--em-ink` : le neutre le plus clair et l'encre la plus
      // sombre du thème courant. Le dessin en tire ses volumes et ses ombres.
      className={`relative block shrink-0 [--em-hi:var(--surface)] [--em-ink:var(--fg)] dark:[--em-hi:var(--fg)] dark:[--em-ink:var(--bg)] ${className}`}
      style={{ width: size, height: size }}
    >
      {live ? <LiveEmblem section={section}>{art}</LiveEmblem> : art}
    </span>
  );
}
