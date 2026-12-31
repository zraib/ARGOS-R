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
- **La portée dit sur quoi.** Le COIA, l'état-major général et le Ministère de
  l'Intérieur voient tout le pays ; la Place d'Armes, le Wali et le PC
  opérationnel leur région ; le PC FAR et le PC tactique l'opération où ils sont
  déployés ; un responsable son entité. Sans portée, le compte ne voit rien.
- **IRIS est une plateforme militaire.** La chaîne va du COIA au PC FAR puis au PC
  tactique. Les civils y collaborent.

| Poste | Son travail dans la plateforme |
| --- | --- |
| **COIA** | reçoit toute déclaration ; compose le PC FAR et installe le PC tactique pour un incident ou une mission ; affecte les unités |
| **État-major général**, **Place d'Armes** | suivent, l'un le pays, l'autre sa région ; l'état-major peut déclencher l'ORSEC |
| **PC FAR** | conduit l'opération pour laquelle il est activé et affecte les moyens ; la planification rédige les plans, la logistique soutient |
| **PC tactique**, sur le terrain | met en œuvre les unités qu'on lui a affectées, demande ce qui manque, secourt, trie, tient la zone |
| **Ministère de l'Intérieur** (civil) | déclare un incident, ce qui prévient le COIA ; suit le pays |
| **Wali** (civil) | dirige le PC opérationnel ; déclenche et lève l'ORSEC dans sa région, valide les rapports |
| **PC opérationnel** (civil) | déclare, engage les unités civiles, demande un moyen militaire au PC FAR, tient le bilan de la population et l'expertise des bâtiments ; son Secrétariat valide la clôture |
| **Responsables d'entité** | tiennent leur hôpital, hôpital de campagne, abri, morgue, morgue mobile, unité ou parc, et lui seul |

Cinq règles qui surprennent parfois :

- **Affecter n'est pas mettre en œuvre.** Affecter une unité militaire à un incident
  revient au COIA et au PC FAR. Le PC tactique lui donne ensuite sa zone et sa consigne ;
  il ne peut pas prendre une unité qu'on ne lui a pas affectée.
- **Chaque côté affecte ses unités.** La Protection civile, la Sûreté nationale et
  les Forces auxiliaires relèvent du PC opérationnel ; les unités militaires, du
  COIA et du PC FAR. L'un demande à l'autre, dans la même file. À la Gendarmerie
  Royale, on adresse une demande.
- **Un civil ne voit pas les moyens militaires**, sauf ceux que le PC FAR partage
  avec lui sur un incident ([ADR 0041](adr/0041-moyens-militaires-et-civils.md)).
- **Mettre un plan en vigueur** revient au COIA et au chef du PC FAR. La
  planification du PC FAR et la Cellule technique rédigent.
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
| COIA · Centre opérationnel interarmées | `coia` | tout le pays | — |
| État-major général | `strategic` | tout le pays | — |
| Place d'Armes | `place_arme` | sa région | — |
| PC FAR · Chef PC | `far_chef` | l'opération où il est déployé | — |
| PC FAR · Cellule planification et renseignement | `far_planification` | l'opération où il est déployé | Planification, Sécurité et renseignement |
| PC FAR · Cellule opérations et synthèse | `far_operations` | l'opération où il est déployé | Secours et sauvetage, 3D, 2D, Médical, Synthèse |
| PC FAR · Cellule logistique | `far_logistique` | l'opération où il est déployé | Maintien en condition, Subsistance, Hébergement et Ravitaillement, Soutien médical |
| PC tactique · Chef PC | `pct_chef` | l'opération où il est déployé | — |
| PC tactique · Équipe sécurité | `pct_securite` | l'opération où il est déployé | Sécurisation |
| PC tactique · Équipe opérations | `pct_operations` | l'opération où il est déployé | Secours et sauvetage, Médical, Actions sociales |
| PC tactique · Équipe logistique | `pct_logistique` | l'opération où il est déployé | Maintien en condition, Soutien intendance, Soutien médical |
| Ministère de l'Intérieur | `interieur` | tout le pays | — |
| Wali | `wali` | sa région | — |
| PC opérationnel · Secrétariat et synthèse | `pco_secretariat` | sa région | Secrétariat Général |
| PC opérationnel · Cellule opérations | `pco_operations` | sa région | Coordination, Secours et Interventions, Actions médicales, Ordre Public et Appui Opérationnel |
| PC opérationnel · Cellule logistique | `pco_logistique` | sa région | Ravitaillement et Infrastructures, Soutien logistique, Soutien médical |
| PC opérationnel · Cellule technique | `pco_technique` | sa région | Risques naturels, Risques technologiques, Risques de feux de forêts |
| PC opérationnel · Cellule communication et information | `pco_communication` | sa région | Communication et Relations Médias |
| Responsable Hôpital | `resp_hospital` | son entité | — |
| Responsable Hôpital de campagne | `resp_field_hospital` | son entité | — |
| Responsable Abri | `resp_shelter` | son entité, et l'opération où il est déployé | — |
| Responsable Morgue | `resp_morgue` | son entité | — |
| Responsable Morgue mobile | `resp_mobile_morgue` | son entité | — |
| Responsable Unité | `resp_unit` | son entité | — |
| Responsable Équipement | `resp_equipment` | son entité, et l'opération où il est déployé | — |

### Administration et commandement militaire

| Fonctionnalité | Administrateur | Centre opérationnel interarmées | État-major général | Place d'Armes |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord général | L A M R | L | L | · |
| Tableau de bord Incident | L A M R | L | L | L |
| Tableau de bord Hôpital | L A M R | L | L | L |
| Tableau de bord Abri | L A M R | L | L | L |
| Tableau de bord Morgue | L A M R | L | L | L |
| Tableau de bord Unité | L A M R | L | L | L |
| Carte | L A M R | L | L | L |
| Incident | L A M R | L A M R | L A M R | L |
| Sous-incidents | L A M R | L A M R | L | L |
| Bilan des victimes | L A M R | L | L | L |
| Hospinet | L A M R | L | L | L |
| Abri | L A M R | L | L | L |
| Morgue | L A M R | L | L | L |
| Unité | L A M R | L | L | L |
| Gestion Équipement | L A M R | L | · | L |
| Unités / Équipes | L A M R | L | L | L |
| Centre de communication | L A M R | L M | L M | L M |
| Rapports d'incidents | L A M R | L A M | L | L |
| Analytique | L A M R | L | L | L |
| Assistant IA | L A M R | L M | L M | L M |
| Gestion des utilisateurs | L A M R | · | · | · |
| Paramètres | L A M R | · | · | · |
| Répartiteur | L | L A M | L | L |
| Affectation des moyens aux incidents | L | L A M | L | L |
| Triage de masse | L | L | · | · |
| Formulaires ICS | L | L | · | · |
| Évaluation des dommages | L | L | · | · |
| Tableau ORSEC | L A M | L A M | L A M | L |
| Organigramme et permanence ORSEC | L M | L M | L M | L |
| Plans | L | L M R | L | L |
| Personnel | L A M R | L | · | · |
| Bons de travail | L | · | · | · |
| Sismologie & météo | L | L | L | L |
| Journal d'audit | L | L | L | · |
| Suivi aérien | L A M R | L A M | L | L |
| NRBC | L A M R | L A M | L | L |
| Signalements | L | L M | L M | L A |
| Dispositif militaire (PC FAR, PC tactique) | L A M R | L A M | L | L |
| Clôture des incidents | L M | L M | L M | L |
| Niveau d'alerte national | L M | L M | L M | L |
| Missions (boucles opérationnelles) | L A M R | L A M | L | L |
| Traceurs GPS (FMC920) | L A M R | L A M | L | L |
| Administration des canaux | L A M R | A M | · | · |

### PC FAR

| Fonctionnalité | Chef PC | Cellule planification et renseignement | Cellule opérations et synthèse | Cellule logistique |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L |
| Tableau de bord Abri | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L |
| Tableau de bord Unité | L | L | L | L |
| Carte | L | L | L | L |
| Incident | L A M | L | L A M | L |
| Sous-incidents | L A M R | L | L A M | L |
| Bilan des victimes | L | L | L A M | L |
| Hospinet | L A M | L | L | L A M |
| Abri | L | L | L | L A M |
| Morgue | L A M | L | L | L A M |
| Unité | L | L | L | L |
| Gestion Équipement | L | L | L | L A M |
| Unités / Équipes | L | L | L | L |
| Centre de communication | L M | L M | L M | L M |
| Rapports d'incidents | L A M | L | L A M | L |
| Analytique | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Répartiteur | L A M | · | L A M | L A M |
| Affectation des moyens aux incidents | L A M | · | L A M | L A M |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L | L A M | L | · |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A | L | L | L |
| Organigramme et permanence ORSEC | L M | L | L | L |
| Plans | L M R | L A M | L A M | L |
| Personnel | L | · | L | L A M |
| Bons de travail | · | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L | L | L A M | L |
| NRBC | L | L | L A M | L |
| Signalements | L M | · | L A M | · |
| Dispositif militaire (PC FAR, PC tactique) | L M | L | L | L |
| Clôture des incidents | L | L | L | L |
| Niveau d'alerte national | L | L | L | L |
| Missions (boucles opérationnelles) | L A M | L | L A M | L A M |
| Traceurs GPS (FMC920) | L | L | L A M | L A M |
| Administration des canaux | A M | · | · | · |

### PC tactique

| Fonctionnalité | Chef PC | Équipe sécurité | Équipe opérations | Équipe logistique |
| --- | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L |
| Tableau de bord Abri | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L |
| Tableau de bord Unité | L | L | L | L |
| Carte | L | L | L | L |
| Incident | L M | L | L | L |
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
| Affectation des moyens aux incidents | L | L | L | L |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L A M | L | L A M | L |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A | L | L | L |
| Organigramme et permanence ORSEC | L | L | L | L |
| Plans | L | L | L | L |
| Personnel | L | · | L | L A M |
| Bons de travail | · | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L A M | L | L | L |
| NRBC | L A M | L | L | L |
| Signalements | L A | · | L A | · |
| Dispositif militaire (PC FAR, PC tactique) | L | L | L | L |
| Clôture des incidents | L A | L | L A | L |
| Niveau d'alerte national | L | L | L | L |
| Missions (boucles opérationnelles) | L A M | L A M | L A M | L A M |
| Traceurs GPS (FMC920) | L A M | L | L | L |

### Collaborateurs civils

| Fonctionnalité | Ministère de l'Intérieur | Wali | Secrétariat et synthèse | Cellule opérations | Cellule logistique | Cellule technique | Cellule communication et information |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L | L | L | L |
| Tableau de bord Abri | L | L | L | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L | L | L | L |
| Tableau de bord Unité | L | L | L | L | L | L | L |
| Carte | L | L | L | L | L | L | L |
| Incident | L A M R | L M | L M | L M | L | L | L |
| Sous-incidents | L | L A M | L A M | L A M | L | L | L |
| Bilan des victimes | L | L A M | L A M | L A M | L | L | L |
| Hospinet | L | L | L | L | L | L | L |
| Abri | L | L | L | L | L A M | L | L |
| Morgue | L | L | L | L | L | L | L |
| Unité | L | L | L | L | L | L | L |
| Gestion Équipement | · | L | · | L | L | · | · |
| Unités / Équipes | L | L | L | L | L | L | L |
| Centre de communication | L M | L M | L M | L M | L M | L M | L M |
| Rapports d'incidents | L | L A M | L A M R | L A M | L | L | L |
| Analytique | L | L | L | L | L | L | L |
| Assistant IA | L M | L M | L M | L M | L M | L M | L M |
| Répartiteur | · | L A M | L | L A M | L A M | · | · |
| Affectation des moyens aux incidents | · | L A M | L | L A M | L | · | · |
| Triage de masse | · | · | · | L | · | · | · |
| Formulaires ICS | · | L | L | L | · | · | · |
| Évaluation des dommages | · | L | L | L | L | L A M | · |
| Tableau ORSEC | L A M | L A M | L A | L A | L A | L A | L A |
| Organigramme et permanence ORSEC | L M | L M | L M | L | L | L | L |
| Plans | L | L | L A M | L | L | L A M | L |
| Personnel | · | L | · | L | · | · | · |
| Sismologie & météo | L | L | L | L | L | L | L |
| Suivi aérien | L | L | L | L | L | L A M | L |
| NRBC | L | L | L | L | L | L A M | L |
| Signalements | L M | L A | L A | L A M | · | · | · |
| Dispositif militaire (PC FAR, PC tactique) | L A | L | L | L | L | L | L |
| Clôture des incidents | L M | L | L | L | L | L | L |
| Niveau d'alerte national | L M | L | L | L | L | L | L |
| Missions (boucles opérationnelles) | L | L A M | L A M | L A M | L A M | L | L |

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
| Signalements | L A | L A | L A | L A | L A | L A | L A |
| Dispositif militaire (PC FAR, PC tactique) | L | L | L | L | L | L | L |
| Niveau d'alerte national | L | L | L | L | L | L | L |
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
