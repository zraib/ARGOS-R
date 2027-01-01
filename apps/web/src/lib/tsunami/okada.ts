// ============================================================================
// IRIS — la déformation du fond par une faille (Okada, 1985)
//
// Un séisme soulève et abaisse le fond de la mer en quelques secondes ; l'eau
// suit, et c'est ce bourrelet qui part en tsunami. Okada (1985, « Surface
// deformation due to shear and tensile faults in a half-space », BSSA 75)
// donne en formules fermées le déplacement de la surface d'un demi-espace
// élastique pour une faille rectangulaire qui glisse d'un bloc. C'est la
// source de tous les codes de tsunami opérationnels.
//
// Repère d'Okada : x le long de l'azimut de la faille, y vers le haut du plan
// (à gauche de l'azimut), z vers le haut. L'origine est au coin bas du plan,
// à la profondeur `d` ; le plan monte de `W` selon son pendage `dip`.
// Pur : se vérifie sur la table de contrôle de l'article.
// ============================================================================

const EPS = 1e-9;

/** Les cinq intégrales de l'article, pour un coin (ξ, η) du plan. */
function corner(xi: number, eta: number, q: number, sd: number, cd: number, alpha: number): { ss: [number, number, number]; ds: [number, number, number] } {
  const R = Math.sqrt(xi * xi + eta * eta + q * q);
  const yb = eta * cd + q * sd;
  const db = eta * sd - q * cd;
  const X = Math.sqrt(xi * xi + q * q);
  // Sur le prolongement du plan, deux termes ne sont pas définis : l'article les pose à zéro.
  const Re = R + eta;
  const lnRe = Re > EPS ? Math.log(Re) : -Math.log(Math.max(EPS, R - eta));
  const invRe = Re > EPS ? 1 / (R * Re) : 0;
  const invRx = R + xi > EPS ? 1 / (R * (R + xi)) : 0;
  const atq = Math.abs(q) > EPS ? Math.atan((xi * eta) / (q * R)) : 0;

  let I1: number;
  let I2: number;
  let I3: number;
  let I4: number;
  let I5: number;
  if (Math.abs(cd) > 1e-6) {
    I5 = Math.abs(xi) > EPS ? ((alpha * 2) / cd) * Math.atan((eta * (X + q * cd) + X * (R + X) * sd) / (xi * (R + X) * cd)) : 0;
    I4 = (alpha / cd) * (Math.log(Math.max(EPS, R + db)) - sd * lnRe);
    I3 = alpha * (yb / (cd * (R + db)) - lnRe) + (sd / cd) * I4;
    I1 = alpha * (-xi / (cd * (R + db))) - (sd / cd) * I5;
  } else {
    // Plan vertical : les formes limites de l'article.
    const Rd = R + db;
    I5 = (-alpha * xi * sd) / Rd;
    I4 = (-alpha * q) / Rd;
    I3 = (alpha / 2) * (eta / Rd + (yb * q) / (Rd * Rd) - lnRe);
    I1 = ((-alpha / 2) * xi * q) / (Rd * Rd);
  }
  I2 = alpha * -lnRe - I3;

  return {
    ss: [xi * q * invRe + atq + I1 * sd, yb * q * invRe + (Re > EPS ? (q * cd) / Re : 0) + I2 * sd, db * q * invRe + (Re > EPS ? (q * sd) / Re : 0) + I4 * sd],
    ds: [q / R - I3 * sd * cd, yb * q * invRx + cd * atq - I1 * sd * cd, db * q * invRx + sd * atq - I5 * sd * cd],
  };
}

/**
 * Le déplacement de la surface au point (x, y) du repère d'Okada, pour un plan
 * de longueur `L` et de largeur `W` dont le coin bas est à la profondeur `d`.
 * `strikeSlip` : glissement le long de l'azimut (senestre positif) ;
 * `dipSlip` : glissement selon le pendage (chevauchement positif).
 * Rend [ux, uy, uz] dans les unités du glissement. `alpha` vaut μ/(λ+μ) : ½
 * pour un solide de Poisson.
 */
export function okadaSurface(x: number, y: number, d: number, dipRad: number, L: number, W: number, strikeSlip: number, dipSlip: number, alpha = 0.5): [number, number, number] {
  const sd = Math.sin(dipRad);
  const cd = Math.cos(dipRad);
  const p = y * cd + d * sd;
  const q = y * sd - d * cd;
  // La notation de Chinnery : f(x, p) − f(x, p−W) − f(x−L, p) + f(x−L, p−W).
  const a = corner(x, p, q, sd, cd, alpha);
  const b = corner(x, p - W, q, sd, cd, alpha);
  const c = corner(x - L, p, q, sd, cd, alpha);
  const e = corner(x - L, p - W, q, sd, cd, alpha);
  const k = -1 / (2 * Math.PI);
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    out[i] = k * (strikeSlip * (a.ss[i] - b.ss[i] - c.ss[i] + e.ss[i]) + dipSlip * (a.ds[i] - b.ds[i] - c.ds[i] + e.ds[i]));
  }
  return out;
}

/** Une faille rectangulaire, telle que la sismologie la décrit. */
export interface FaultPlane {
  /** Azimut (degrés depuis le nord, le plan pend à droite), pendage et angle de glissement (degrés). */
  strikeDeg: number;
  dipDeg: number;
  rakeDeg: number;
  /** Longueur, largeur (m) et glissement (m). */
  length: number;
  width: number;
  slip: number;
  /** Profondeur du centre du plan (m). */
  depth: number;
}

/**
 * Le déplacement de la surface à `east`, `north` mètres du centre du plan.
 * Rend [vers l'est, vers le nord, vers le haut] en mètres.
 */
export function faultDisplacement(f: FaultPlane, east: number, north: number): [number, number, number] {
  const strike = (f.strikeDeg * Math.PI) / 180;
  const dip = (f.dipDeg * Math.PI) / 180;
  const rake = (f.rakeDeg * Math.PI) / 180;
  const ss = Math.sin(strike);
  const cs = Math.cos(strike);
  // Du centre du plan au coin bas d'Okada.
  const x = north * cs + east * ss + f.length / 2;
  const y = north * ss - east * cs + (Math.cos(dip) * f.width) / 2;
  const d = f.depth + (Math.sin(dip) * f.width) / 2;
  const [ux, uy, uz] = okadaSurface(x, y, d, dip, f.length, f.width, Math.cos(rake) * f.slip, Math.sin(rake) * f.slip);
  return [ss * ux - cs * uy, cs * ux + ss * uy, uz];
}
