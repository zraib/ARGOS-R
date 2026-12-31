// ============================================================================
// IRIS — copier un texte
//
// Le presse-papiers du navigateur n'existe qu'en HTTPS : une station jointe par
// son adresse sur le réseau local ne l'a pas. La copie passe alors par un champ
// sélectionné, que tous les navigateurs acceptent au moment d'un clic.
// ============================================================================

function copyBySelection(text: string): boolean {
  const before = document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;top:0;opacity:0";
  // Dans la fenêtre ouverte s'il y en a une : dehors, elle reprendrait le curseur.
  const host = before?.closest('[role="dialog"]') ?? document.body;
  host.appendChild(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    if (before instanceof HTMLElement) before.focus();
  }
}

/** Copie le texte ; faux si ce navigateur ne le permet pas, et l'écran le dit. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      return copyBySelection(text);
    } catch {
      return false;
    }
  }
}
