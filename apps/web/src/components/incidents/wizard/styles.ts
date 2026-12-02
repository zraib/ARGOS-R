// Classes partagées par les étapes de l'assistant. 16 px sur mobile : sous ce
// seuil iOS zoome automatiquement au focus et décale toute la modale ; la
// densité d'origine (14 px) revient à partir de md.
export const labelCls = "mb-1 block text-xs font-semibold text-fg-2";
export const fieldCls = "input-champ text-base md:text-sm";
export const sectionCls = "surtitre mb-2";
export const hintCls = "text-xs text-fg-3";
// Un choix exclusif ou une case : le bord et le fond disent « retenu », le
// texte reste à pleine encre pour garder son contraste dans les deux thèmes.
export const choiceCls = (selected: boolean) =>
  `rounded-lg border px-2 py-2 text-xs font-semibold transition-colors max-lg:min-h-[44px] ${
    selected ? "border-accent bg-accent-fill/15 text-fg" : "border-line-strong text-fg-2 hover:border-accent/60 hover:text-fg"
  }`;
// Barre d'actions d'un assistant, collée au bas du corps de la modale. Les
// marges et le décalage négatifs reprennent le rembourrage de ce corps : la
// barre couvre toute sa largeur, descend jusqu'à son bord et masque ce qui
// défile dessous.
export const footerCls =
  "sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line bg-surface px-4 pb-4 pt-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6 sm:pt-4";
