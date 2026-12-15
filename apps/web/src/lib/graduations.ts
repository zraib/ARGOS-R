/**
 * Graduations d'un axe de comptes : des entiers régulièrement espacés (pas de 1,
 * 2 ou 5, puis ×10), cinq au plus. Diviser le maximum en quatre donnait
 * « 3, 5, 8, 10 », une échelle qui semble inégale.
 */
export function graduations(max: number): number[] {
  if (!(max >= 1)) return [];
  let pas = 1;
  for (let dizaine = 1; ; dizaine *= 10) {
    const trouve = [1, 2, 5].map((n) => n * dizaine).find((n) => max / n <= 5);
    if (trouve) {
      pas = trouve;
      break;
    }
  }
  return Array.from({ length: Math.floor(max / pas) }, (_, i) => (i + 1) * pas);
}
