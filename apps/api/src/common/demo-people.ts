// ============================================================================
// IRIS — ceux qui signent la démonstration
//
// Les tableaux de démonstration (ORSEC, plans, besoins, formulaires, convois)
// nomment les titulaires des comptes de démonstration : la personne qui a
// décidé sur le tableau ORSEC est celle qui commande sur la fiche de
// l'opération. `demo-people.spec.ts` tient l'accord avec les comptes.
// ============================================================================

export const DEMO_PEOPLE = {
  coia: "Colonel-major Adil Berrami",
  farChef: "Colonel Tarik Mansouri",
  farPlanification: "Commandant Driss Rami",
  farOperations: "Commandant Bilal Haddad",
  farLogistique: "Commandant Fouad Alaoui",
  pctChef: "Lt-Colonel Mehdi Kettani",
  pctSecurite: "Commandant Hassan Amrani",
  pctOperations: "Capitaine Zineb Lahlou",
  wali: "Farid Chafik",
  secretariat: "Administratrice générale Amina Naciri",
  pcoOperations: "Commissaire divisionnaire Nabil Chraibi",
  pcoCommunication: "Attachée de presse Imane Ouazzani",
  abri: "Capitaine Rachida Tahiri",
  hopitalCampagne: "Médecin-Cdt Nadia Zerouali",
} as const;
