// ============================================================================
// IRIS — l'heure d'arrivée de la première onde
//
// Le front d'un tsunami avance à √(g·h) : connaître le fond suffit à dire
// quand il arrive, quelle que soit sa hauteur. C'est le calcul des centres
// d'alerte pour leurs heures d'arrivée (principe de Huygens : chaque point
// atteint devient une source). On le fait ici sur la grille, par le plus
// court temps de parcours depuis la zone soulevée (Dijkstra, seize
// directions par cellule pour que le front reste rond).
//
// L'heure obtenue est celle du tout premier mouvement de la mer. La plus
// haute vague vient après, souvent la deuxième ou la troisième. Pur.
// ============================================================================

import { GRAVITY, type BathyGrid } from "@/lib/tsunami/bathy";

/** Seize directions : les huit voisines, puis les huit « sauts de cavalier ». `via` : les cellules traversées, qui doivent être en mer. */
const MOVES: readonly { dx: number; dy: number; via: readonly [number, number][] }[] = [
  { dx: 1, dy: 0, via: [] },
  { dx: -1, dy: 0, via: [] },
  { dx: 0, dy: 1, via: [] },
  { dx: 0, dy: -1, via: [] },
  { dx: 1, dy: 1, via: [] },
  { dx: 1, dy: -1, via: [] },
  { dx: -1, dy: 1, via: [] },
  { dx: -1, dy: -1, via: [] },
  { dx: 2, dy: 1, via: [[1, 0], [1, 1]] },
  { dx: 2, dy: -1, via: [[1, 0], [1, -1]] },
  { dx: -2, dy: 1, via: [[-1, 0], [-1, 1]] },
  { dx: -2, dy: -1, via: [[-1, 0], [-1, -1]] },
  { dx: 1, dy: 2, via: [[0, 1], [1, 1]] },
  { dx: -1, dy: 2, via: [[0, 1], [-1, 1]] },
  { dx: 1, dy: -2, via: [[0, -1], [1, -1]] },
  { dx: -1, dy: -2, via: [[0, -1], [-1, -1]] },
];

export class TravelField {
  /** Secondes depuis le séisme ; Infinity : la mer n'y mène pas. */
  readonly time: Float32Array;
  done = false;
  private readonly settled: Uint8Array;
  private readonly slow: Float32Array;
  private readonly heapT: number[] = [];
  private readonly heapK: number[] = [];

  constructor(
    private readonly grid: BathyGrid,
    /** Côté d'une cellule (m), ligne par ligne. */
    private readonly cell: Float64Array,
    seeds: Iterable<number>,
  ) {
    const n = grid.width * grid.height;
    this.time = new Float32Array(n).fill(Infinity);
    this.settled = new Uint8Array(n);
    // La lenteur (s/m) de chaque cellule de mer.
    this.slow = new Float32Array(n);
    for (let k = 0; k < n; k++) if (grid.depth[k] > 0) this.slow[k] = 1 / Math.sqrt(GRAVITY * grid.depth[k]);
    for (const k of seeds) {
      if (grid.depth[k] <= 0 || this.time[k] === 0) continue;
      this.time[k] = 0;
      this.push(0, k);
    }
    if (this.heapT.length === 0) this.done = true;
  }

  private push(t: number, k: number): void {
    const T = this.heapT;
    const K = this.heapK;
    T.push(t);
    K.push(k);
    let i = T.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (T[p] <= T[i]) break;
      [T[p], T[i]] = [T[i], T[p]];
      [K[p], K[i]] = [K[i], K[p]];
      i = p;
    }
  }

  private pop(): number {
    const T = this.heapT;
    const K = this.heapK;
    const top = K[0];
    const lastT = T.pop() as number;
    const lastK = K.pop() as number;
    if (T.length > 0) {
      T[0] = lastT;
      K[0] = lastK;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < T.length && T[l] < T[m]) m = l;
        if (r < T.length && T[r] < T[m]) m = r;
        if (m === i) break;
        [T[m], T[i]] = [T[i], T[m]];
        [K[m], K[i]] = [K[i], K[m]];
        i = m;
      }
    }
    return top;
  }

  /** Règle au plus `budget` cellules ; rend `true` quand toute la mer atteignable est réglée. */
  run(budget: number): boolean {
    if (this.done) return true;
    const { width: w, height: h, depth } = this.grid;
    const { time, settled, slow, cell } = this;
    let count = 0;
    while (this.heapT.length > 0 && count < budget) {
      const t = this.heapT[0];
      const k = this.pop();
      if (settled[k]) continue;
      settled[k] = 1;
      count++;
      const x = k % w;
      const y = (k - x) / w;
      const side = cell[y];
      for (const mv of MOVES) {
        const nx = x + mv.dx;
        const ny = y + mv.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nk = ny * w + nx;
        if (settled[nk] || depth[nk] <= 0) continue;
        let clear = true;
        for (const [vx, vy] of mv.via) if (depth[(y + vy) * w + x + vx] <= 0) clear = false;
        if (!clear) continue;
        // La cellule rétrécit vers le nord : on prend le côté moyen des deux lignes.
        const step = 0.5 * (side + cell[ny]) * Math.sqrt(mv.dx * mv.dx + mv.dy * mv.dy);
        const nt = t + step * 0.5 * (slow[k] + slow[nk]);
        if (nt < time[nk]) {
          time[nk] = nt;
          this.push(nt, nk);
        }
      }
    }
    if (this.heapT.length === 0) this.done = true;
    return this.done;
  }
}
