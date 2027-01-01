// ============================================================================
// IRIS — anciennes adresses des écrans
//
// Avant le rangement en quatre sections, chaque écran vivait à la racine
// (`/hospinet`, `/map`…). Ces adresses restent valables : un favori, un lien
// collé dans un message ou une notification ancienne mènent à l'écran, à sa
// nouvelle place. `next.config.mjs` en fait des redirections ; `nav.test.ts`
// vérifie que chacune aboutit à un écran qui existe.
//
// Un paramètre d'URL (`/morgue?site=…`) suit la redirection sans rien écrire.
// ============================================================================

/** Ancien chemin → nouveau chemin (les sous-chemins suivent). */
export const LEGACY_ROUTES = {
  "/dashboard": "/operations",
  // La situation nationale est un onglet de l'accueil d'Opérations (ADR 0089).
  "/operations/situation": "/operations",
  "/incidents": "/operations/incidents",
  "/map": "/operations/carte",
  "/repartition": "/operations/repartition",
  "/triage": "/operations/triage",
  "/bons-de-travail": "/operations/bons-de-travail",
  "/ics": "/operations/ics",
  "/dommages": "/operations/dommages",
  "/communication": "/operations/communication",
  "/rapports": "/operations/rapports",
  "/seismologie": "/anticipation/sismologie",
  "/analytique": "/anticipation/analytique",
  "/orsec": "/anticipation/orsec",
  "/plans": "/anticipation/plans",
  "/equipes": "/capacite/opsnet",
  // Les unités se gèrent dans OPSnet depuis les registres de Capacité (ADR 0032).
  "/capacite/unites": "/capacite/opsnet",
  "/personnel": "/capacite/personnel",
  "/opsnet": "/capacite/opsnet",
  "/traceurs": "/capacite/traceurs",
  "/hospinet": "/capacite/hospinet",
  "/morgue": "/capacite/morgue",
  "/inventaire": "/capacite/moyens",
  "/abris": "/capacite/abris",
  "/ma-responsabilite": "/capacite/ma-responsabilite",
  // La gestion est dans la fiche même de l'entité depuis l'ADR 0043.
  "/capacite/ma-responsabilite/gestion": "/capacite/ma-responsabilite",
  "/responsabilites": "/capacite/supervision",
  "/substances": "/simulation/substances",
  // L'écran « Et si » a laissé la place à l'épreuve des moyens (ADR 0107).
  "/simulation/what-if": "/simulation/epreuve",
  "/utilisateurs": "/administration/utilisateurs",
  "/parametres": "/administration/parametres",
};

/**
 * Les redirections au format de Next. La fiche d'un incident perd son suffixe
 * `/dashboard` : elle passe donc AVANT la règle générale des incidents.
 * `permanent: false` : un navigateur ne doit pas les retenir pour toujours,
 * l'organisation des écrans peut encore bouger.
 */
export function legacyRedirects() {
  const rules = [{ source: "/incidents/:id/dashboard", destination: "/operations/incidents/:id", permanent: false }];
  for (const [from, to] of Object.entries(LEGACY_ROUTES)) {
    rules.push({ source: from, destination: to, permanent: false });
    rules.push({ source: `${from}/:path*`, destination: `${to}/:path*`, permanent: false });
  }
  return rules;
}
