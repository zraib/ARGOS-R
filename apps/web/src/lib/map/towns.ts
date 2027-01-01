import type { LngLat } from "@/lib/charts/project";

/** Villes repères, de la plus utile à la moins utile ; écrites seulement si elles tombent dans le cadre et trouvent une place (`placeLabels`). Au bord de l'Atlantique, le nom s'écrit d'abord côté océan. */
export const TOWNS: readonly { name: string; ll: LngLat; major: boolean; sea?: boolean }[] = [
  { name: "Rabat", ll: [-6.84, 34.02], major: true, sea: true },
  { name: "Marrakech", ll: [-7.99, 31.63], major: true },
  { name: "Tanger", ll: [-5.81, 35.77], major: true, sea: true },
  { name: "Agadir", ll: [-9.6, 30.42], major: true, sea: true },
  { name: "Oujda", ll: [-1.91, 34.68], major: true },
  { name: "Laâyoune", ll: [-13.2, 27.15], major: true, sea: true },
  { name: "Dakhla", ll: [-15.93, 23.68], major: true },
  { name: "Fès", ll: [-5.0, 34.03], major: true },
  { name: "Errachidia", ll: [-4.43, 31.93], major: true },
  { name: "Casablanca", ll: [-7.59, 33.57], major: false, sea: true },
  { name: "Amizmiz", ll: [-8.24, 31.21], major: false },
  { name: "Asni", ll: [-7.98, 31.25], major: false },
  { name: "Taroudant", ll: [-8.88, 30.47], major: false },
];
