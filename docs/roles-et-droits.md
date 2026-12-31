# Rôles et droits

Qui fait quoi dans IRIS, selon le dispositif ORSEC (organigramme
`ORSEC_Cellules`, [ADR 0040](adr/0040-roles-selon-le-dispositif-orsec.md)).
La référence reste le code : `apps/api/src/shared/permissions.ts` (les droits)
et `apps/api/src/shared/orsec-organisation.ts` (les cellules et leurs attributions).

## Lire ce document en une minute

- **Le rôle porte les droits.** C'est une cellule ou une équipe de
  l'organigramme : « PC opérationnel · Cellule logistique ».
- **La sous-cellule est une attribution de la cellule.** « Soutien médical » dit
  ce dont la Cellule logistique a la charge. Un compte tient la cellule entière.
- **La portée dit sur quoi.** Le Wali, le PC opérationnel et le PC FAR
  travaillent sur une région, le PC tactique sur l'opération où il est déployé, un
  responsable sur son entité. Sans portée, le compte ne voit rien.

| Poste | Son travail dans la plateforme |
| --- | --- |
| **Wali / Gouverneur** | dirige lui-même le PC opérationnel : déclenche et lève le plan ORSEC, met un plan en vigueur, clôt un incident, donne un ordre, valide un rapport dans sa région |
| **État-major général et COIA** | suivent tout le pays en lecture ; ils peuvent déclencher et lever le plan ORSEC |
| **PC opérationnel**, à la préfecture | conduit la région : le Secrétariat tient la synthèse et déclenche au nom du Wali ; la Cellule opérations déclare et engage ; la Cellule logistique soutient ; la Cellule technique expertise les risques et rédige les plans ; la Cellule communication informe |
| **PC tactique**, sur place | conduit une opération : le chef décide, les opérations secourent, trient et accueillent, la logistique soutient, la sécurité tient la zone |
| **PC FAR** | conduit les moyens militaires engagés dans la région ; son chef déclare et clôt un incident et peut déclencher l'ORSEC, avec sa planification et sa logistique |
| **Responsables d'entité** | tiennent leur hôpital, hôpital de campagne, abri, morgue, morgue mobile, unité ou parc, et lui seul |

Trois règles qui surprennent parfois :

- **Mettre un plan en vigueur** demande le droit sur les plans ET sur ORSEC :
  la Cellule technique rédige, le Wali ou le Secrétariat Général met en vigueur
  et déclenche. L'état-major général et le chef du PC FAR peuvent aussi
  déclencher, pas écrire un plan.
- **Le Secrétariat modifie et archive un incident, il ne le déclare pas** : la
  déclaration vient de la Cellule opérations, du chef du PC tactique ou du
  chef du PC FAR.
- **Personne ne supprime**, sauf le Super Administrateur. Les autres archivent.

## Les droits, rôle par rôle

L : lire · A : ajouter · M : modifier · R : archiver · le point : aucun droit.
Le Super Administrateur a tous les droits et n'apparaît pas dans les tableaux.

<!-- tableaux écrits par `npm run docs:roles`, ne pas modifier à la main -->

### Qui tient quoi

| Rôle | Identifiant | Voit | Attributions |
| --- | --- | --- | --- |
| Super Administrateur | `superadmin` | tout le pays | — |
| Administrateur | `admin` | tout le pays | — |
| État-major général et COIA | `strategic` | tout le pays | — |
| Place d'Armes | `place_arme` | sa région | — |
| Wali / Gouverneur | `wali` | sa région | — |
| PC opérationnel · Secrétariat et synthèse | `pco_secretariat` | sa région | Secrétariat Général |
| PC opérationnel · Cellule opérations | `pco_operations` | sa région | Coordination, Secours et Interventions, Actions médicales, Ordre Public et Appui Opérationnel |
| PC opérationnel · Cellule logistique | `pco_logistique` | sa région | Ravitaillement et Infrastructures, Soutien logistique, Soutien médical |
| PC opérationnel · Cellule technique | `pco_technique` | sa région | Risques naturels, Risques technologiques, Risques de feux de forêts |
| PC opérationnel · Cellule communication et information | `pco_communication` | sa région | Communication et Relations Médias |
| PC tactique · Chef PC | `pct_chef` | l'opération où il est déployé | — |
| PC tactique · Équipe sécurité | `pct_securite` | l'opération où il est déployé | Sécurisation |
| PC tactique · Équipe opérations | `pct_operations` | l'opération où il est déployé | Secours et sauvetage, Médical, Actions sociales |
| PC tactique · Équipe logistique | `pct_logistique` | l'opération où il est déployé | Maintien en condition, Soutien intendance, Soutien médical |
| PC FAR · Chef PC | `far_chef` | sa région | — |
| PC FAR · Cellule planification et renseignement | `far_planification` | sa région | Planification, Sécurité et renseignement |
| PC FAR · Cellule opérations et synthèse | `far_operations` | sa région | Secours et sauvetage, 3D, 2D, Médical, Synthèse |
| PC FAR · Cellule logistique | `far_logistique` | sa région | Maintien en condition, Subsistance, Hébergement et Ravitaillement, Soutien médical |
| Responsable Hôpital | `resp_hospital` | son entité | — |
| Responsable Hôpital de campagne | `resp_field_hospital` | son entité | — |
| Responsable Abri | `resp_shelter` | son entité, et l'opération où il est déployé | — |
| Responsable Morgue | `resp_morgue` | son entité | — |
| Responsable Morgue mobile | `resp_mobile_morgue` | son entité | — |
| Responsable Unité | `resp_unit` | son entité | — |
| Responsable Équipement | `resp_equipment` | son entité, et l'opération où il est déployé | — |

### Station et autorités

| Fonctionnalité | Administrateur | État-major général et COIA | Place d'Armes | Wali / Gouverneur |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord général | L A M R | L | · | · |
| Tableau de bord Incident | L A M R | L | L | L |
| Tableau de bord Hôpital | L A M R | L | L | L |
| Tableau de bord Abri | L A M R | L | L | L |
| Tableau de bord Morgue | L A M R | L | L | L |
| Tableau de bord Unité | L A M R | L | L | L |
| Carte | L A M R | L | L | L |
| Incident | L A M R | L | L | L M R |
| Sous-incidents | L A M R | L | L | L |
| Bilan des victimes | L A M R | L | L | L |
| Hospinet | L A M R | L | L | L |
| Abri | L A M R | L | L | L |
| Morgue | L A M R | L | L | L |
| Unité | L A M R | L | L | L |
| Gestion Équipement | L A M R | · | L | L |
| Unités / Équipes | L A M R | L | L | L |
| Centre de communication | L A M R | L M | L M | L M |
| Rapports d'incidents | L A M R | L | L | L A M |
| Analytique | L A M R | L | L | L |
| Assistant IA | L A M R | L M | L M | L M |
| Gestion des utilisateurs | L A M R | · | · | · |
| Paramètres | L A M R | · | · | · |
| Répartiteur | L | · | · | L |
| Triage de masse | L | · | · | · |
| Formulaires ICS | L | · | · | L |
| Évaluation des dommages | L | · | · | L |
| Tableau ORSEC | L | L M | L | L A M |
| Plans | L | L | L | L M |
| Personnel | L A M R | · | · | L |
| Bons de travail | L | · | · | · |
| Sismologie & météo | L | L | L | L |
| Journal d'audit | L | L | · | · |
| Suivi aérien | L A M R | L | L | L |
| NRBC | L A M R | L | L | L |
| Missions (boucles opérationnelles) | L A M R | L | L | L A M |
| Traceurs GPS (FMC920) | L A M R | L | L | L |
| Administration des canaux | L A M R | · | · | · |

### PC opérationnel

| Fonctionnalité | Secrétariat et synthèse | Cellule opérations | Cellule logistique | Cellule technique | Cellule communication et information |
| --- | :---: | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L | L |
| Tableau de bord Abri | L | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L | L |
| Tableau de bord Unité | L | L | L | L | L |
| Carte | L | L | L | L | L |
| Incident | L M R | L A M R | L | L | L |
| Sous-incidents | L | L A M R | L | L | L |
| Bilan des victimes | L | L A M R | L | L | L |
| Hospinet | L | L | L A M | L | L |
| Abri | L | L | L A M | L | L |
| Morgue | L | L | L A M | L | L |
| Unité | L | L | L | L | L |
| Gestion Équipement | L | L | L A M | L | L |
| Unités / Équipes | L | L | L | L | L |
| Centre de communication | L M | L M | L M | L M | L M |
| Rapports d'incidents | L A M R | L A M R | L | L | L |
| Analytique | L | L | L | L | L |
| Assistant IA | L M | L M | L M | L M | L M |
| Répartiteur | L | L A M | L A M | · | · |
| Triage de masse | · | L | L | · | · |
| Formulaires ICS | L A M | L | · | · | · |
| Évaluation des dommages | L | L | L | L A M | · |
| Tableau ORSEC | L A M | L A | L A | L A | L A |
| Plans | L A M | L | L | L A M | L |
| Personnel | L | L | L A M | · | · |
| Bons de travail | · | · | L A M | · | · |
| Sismologie & météo | L | L | L | L | L |
| Suivi aérien | L | L A M | L | L A M | L |
| NRBC | L | L A M | L | L A M | L |
| Missions (boucles opérationnelles) | L | L A M | L A M | L | L |
| Traceurs GPS (FMC920) | L | L A M | L A M | L | L |
| Administration des canaux | A M | · | · | · | · |

### PC tactique

| Fonctionnalité | Chef PC | Équipe sécurité | Équipe opérations | Équipe logistique |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L |
| Tableau de bord Abri | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L |
| Tableau de bord Unité | L | L | L | L |
| Carte | L | L | L | L |
| Incident | L A M | L | L | L |
| Sous-incidents | L A M R | L | L A M | L |
| Bilan des victimes | L A M R | L | L A M | L A M |
| Hospinet | L | L | L | L A M |
| Abri | L | L | L A M | L A M |
| Morgue | L | L | L | L A M |
| Unité | L | L | L | L |
| Gestion Équipement | L | L | L | L A M |
| Unités / Équipes | L | L | L | L |
| Centre de communication | L M | L M | L M | L M |
| Rapports d'incidents | L A M | L | L | L |
| Analytique | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Répartiteur | L A M | L | L A M | L A M |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L A M | L | L A M | L |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A | L | L | L |
| Plans | L | L | L | L |
| Personnel | L | · | L | L A M |
| Bons de travail | · | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L A M | L | L | L |
| NRBC | L A M | L | L | L |
| Missions (boucles opérationnelles) | L A M | L A M | L A M | L A M |
| Traceurs GPS (FMC920) | L A M | L | L | L |

### PC FAR

| Fonctionnalité | Chef PC | Cellule planification et renseignement | Cellule opérations et synthèse | Cellule logistique |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L |
| Tableau de bord Abri | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L |
| Tableau de bord Unité | L | L | L | L |
| Carte | L | L | L | L |
| Incident | L A M R | L | L | L |
| Sous-incidents | L | L | L A M | L |
| Bilan des victimes | L | L | L A M | L |
| Hospinet | L | L | L | L A M |
| Abri | L | L | L | L A M |
| Morgue | L | L | L | L A M |
| Unité | L | L | L | L |
| Gestion Équipement | L | L | L | L A M |
| Unités / Équipes | L | L | L | L |
| Centre de communication | L M | L M | L M | L M |
| Rapports d'incidents | L A M | L | L A M | L |
| Analytique | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Répartiteur | L A M | · | L A M | L A M |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L | L A M | L | · |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A M | L | L | L |
| Plans | L | L A M | L | L |
| Personnel | L | · | L | L A M |
| Bons de travail | · | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L | L | L | L |
| NRBC | L | L | L | L |
| Missions (boucles opérationnelles) | L A M | L | L A M | L A M |
| Traceurs GPS (FMC920) | L | L | L | L |

### Responsables d'entité

| Fonctionnalité | Hôpital | Hôpital de campagne | Abri | Morgue | Morgue mobile | Unité | Équipement |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L | L | L | L |
| Tableau de bord Hôpital | L | L | · | · | · | · | · |
| Tableau de bord Abri | · | · | L | · | · | · | · |
| Tableau de bord Morgue | L | L | · | L | L | · | · |
| Tableau de bord Unité | · | · | · | · | · | L | L |
| Carte | L | L | L | L | L | L | L |
| Incident | L | L | L | L | L | L | L |
| Bilan des victimes | L A M | L A M | · | L | L | L A M | · |
| Hospinet | L A M | L M | · | · | · | · | · |
| Abri | · | · | L A M | · | · | · | · |
| Morgue | L | L | · | L A M | L A M | · | · |
| Unité | · | · | · | · | · | L A M | · |
| Gestion Équipement | · | · | · | · | · | L | L A M |
| Unités / Équipes | · | · | · | · | · | L | L |
| Centre de communication | L M | L M | L M | L M | L M | L M | L M |
| Analytique | · | · | · | · | · | L | · |
| Assistant IA | L M | L M | L M | L M | L M | L M | L M |
| Triage de masse | L | L A M | · | L | L | · | · |
| Évaluation des dommages | · | · | · | · | · | L A M | · |
| Personnel | · | · | · | · | · | L A M | · |
| Bons de travail | · | · | · | · | · | · | L A M |
| Missions (boucles opérationnelles) | L A M | L A M | L A M | L A M | L A M | L A M | L A M |

<!-- fin des tableaux -->

## Changer un droit

1. Modifier la ligne de la fonctionnalité dans `MATRIX` ou `LEGACY`
   (`permissions.ts`).
2. Si le rôle gagne la lecture d'un module, ajouter une entrée à
   `FEATURE_GRANTS` : sans elle, une station déjà en service ne montrerait pas
   le module dans le menu.
3. `npm run docs:roles` réécrit les tableaux ci-dessus.
4. Rien à faire côté écran : les boutons lisent les permissions rendues par le
   serveur (`useCan`).
