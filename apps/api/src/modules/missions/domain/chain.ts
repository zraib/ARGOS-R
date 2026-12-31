// ============================================================================
// IRIS — qui tranche sur un ordre : la chaîne de commandement des ordres
//
// Règles pures (réponses 56 et 59 du commandement, 31 décembre 2026, ADR 0046) :
//
//   « Le COIA l'emporte ; le PC FAR est prévenu et l'unité change d'incident. »
//   « Celui qui l'a affectée tranche. »
//
// Un ordre appartient à la FONCTION qui l'a donné, pas à la personne : la relève
// d'un poste tranche comme celui qu'elle remplace, et un niveau au-dessus peut
// trancher à sa place. Un niveau en dessous, jamais.
// ============================================================================

/** La chaîne militaire. À rang égal, une autre fonction du même PC tranche aussi. */
const MILITARY: Readonly<Record<string, number>> = {
  pct_chef: 0,
  pct_securite: 0,
  pct_operations: 0,
  pct_logistique: 0,
  // La Place d'Armes met ses unités à la disposition du PC FAR (réponse 5) : il en dispose.
  place_arme: 1,
  far_operations: 2,
  far_chef: 2,
  coia: 3,
  strategic: 3,
};

/** L'Administration et le superadministrateur tranchent partout. */
const EVERYWHERE: readonly string[] = ["admin", "superadmin"];

/** Cette fonction tranche-t-elle sur un ordre donné par `issuer` ? */
export function commands(role: string, issuer: string): boolean {
  if (role === issuer || EVERYWHERE.includes(role)) return true;
  const mine = MILITARY[role];
  const theirs = MILITARY[issuer];
  return mine !== undefined && theirs !== undefined && mine >= theirs;
}
