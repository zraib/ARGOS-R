// ============================================================================
// IRIS — fabrique la grille de bathymétrie que le simulateur de tsunami lit
//
//   node scripts/bathymetrie.mjs
//
// Le calcul d'un tsunami demande la profondeur de la mer de Dakhla au golfe de
// Cadix. Cette grille est embarquée avec l'application : le simulateur ne
// demande rien à un tiers, et tourne sur une station sans fond de carte
// (ADR 0006, ADR 0101). Elle se refait ici, une fois, depuis les tuiles de
// relief publiques (« terrarium », zoom 6, environ 2,4 km par cellule à
// l'équateur) dont la mer vient d'ETOPO1 (NOAA, domaine public).
//
// Sortie : public/data/bathymetrie-z6.bin.gz — un en-tête de 16 octets, puis
// une profondeur par cellule (mètres, entier non signé sur 16 bits, 0 = terre),
// ligne par ligne du nord au sud, chaque ligne codée en écarts à la cellule
// précédente, le tout compressé (gzip).
// ============================================================================

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import sharp from "sharp";

const Z = 6;
/** Tuiles du coin nord-ouest, et leur nombre : de 22,5° O à 0°, de 41° N à 21,9° N. */
const X0 = 28;
const Y0 = 24;
const TX = 4;
const TY = 4;
const TILE = 256;
const SOURCE = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

const width = TX * TILE;
const height = TY * TILE;
const depth = new Uint16Array(width * height);

for (let ty = 0; ty < TY; ty++) {
  for (let tx = 0; tx < TX; tx++) {
    const res = await fetch(SOURCE(Z, X0 + tx, Y0 + ty));
    if (!res.ok) throw new Error(`tuile ${Z}/${X0 + tx}/${Y0 + ty} : ${res.status}`);
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== TILE || info.height !== TILE || info.channels !== 3) throw new Error("tuile de forme inattendue");
    for (let py = 0; py < TILE; py++) {
      for (let px = 0; px < TILE; px++) {
        const o = (py * TILE + px) * 3;
        const elev = data[o] * 256 + data[o + 1] + data[o + 2] / 256 - 32768;
        // La terre ne porte pas d'altitude ici : le calcul ne va pas à terre.
        depth[(ty * TILE + py) * width + tx * TILE + px] = elev < 0 ? Math.min(65535, Math.round(-elev)) : 0;
      }
    }
  }
}

const header = new Uint16Array([0x4942, 1, Z, X0, Y0, TX, TY, TILE]);
const deltas = new Uint16Array(depth.length);
for (let y = 0; y < height; y++) {
  let prev = 0;
  for (let x = 0; x < width; x++) {
    const v = depth[y * width + x];
    deltas[y * width + x] = (v - prev) & 0xffff;
    prev = v;
  }
}
const raw = Buffer.concat([Buffer.from(header.buffer), Buffer.from(deltas.buffer)]);
const out = join(dirname(fileURLToPath(import.meta.url)), "../public/data/bathymetrie-z6.bin.gz");
mkdirSync(dirname(out), { recursive: true });
const packed = gzipSync(raw, { level: 9 });
writeFileSync(out, packed);

let wet = 0;
let deepest = 0;
for (const v of depth) {
  if (v > 0) wet++;
  if (v > deepest) deepest = v;
}
console.log(`${out}\n${width} × ${height} cellules, ${Math.round((100 * wet) / depth.length)} % en mer, fond à ${deepest} m, ${(packed.length / 1024).toFixed(0)} Ko`);
