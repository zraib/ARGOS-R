// Aides de présentation partagées par les blocs du Copilot (gravité, niveaux).
// Une couleur d'état accompagne toujours un libellé ou un nombre.

export const SEV_COLORS: Record<string, string> = {
  faible: "text-emerald-700 dark:text-emerald-400",
  moyenne: "text-amber-700 dark:text-amber-400",
  élevée: "text-orange-700 dark:text-orange-400",
  élevÉe: "text-orange-700 dark:text-orange-400",
  info: "text-blue-700 dark:text-blue-400",
  critique: "text-danger-600 dark:text-danger-400",
};

export function sevBadge(sev?: string) {
  if (!sev) return "text-fg-2";
  const key = sev.toLowerCase();
  return SEV_COLORS[key] ?? "text-fg-2";
}

export function toneForLevel(v: number) {
  if (v < 0.33) return "text-emerald-700 dark:text-emerald-400";
  if (v < 0.66) return "text-amber-700 dark:text-amber-400";
  return "text-danger-600 dark:text-danger-400";
}
