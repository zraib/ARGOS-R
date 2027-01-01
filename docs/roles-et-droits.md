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
| **COIA** | reçoit toute déclaration ; compose le PC FAR et installe le PC tactique pour un incident ou une mission ; affecte les unités militaires |
| **État-major général**, **Place d'Armes** | suivent, l'un le pays, l'autre sa région ; ils affectent des unités militaires, la Place d'Armes celles de sa région ; l'état-major déclenche l'ORSEC et valide une clôture |
| **PC FAR** | conduit l'opération pour laquelle il est activé et affecte les moyens ; la planification rédige les plans, la logistique soutient |
| **PC tactique**, sur le terrain | met en œuvre les unités qu'on lui a affectées, demande ce qui manque, secourt, trie, tient la zone |
| **Ministère de l'Intérieur** (civil) | déclare un incident, ce qui prévient le COIA ; suit le pays, propose ou valide une clôture |
| **Wali** (civil) | dirige le PC opérationnel ; déclenche et lève l'ORSEC dans sa région, valide les rapports |
| **PC opérationnel** (civil) | déclare, engage les unités civiles, demande un moyen militaire au PC FAR, tient le bilan de la population, les hôpitaux, abris, morgues et parcs civils, et l'expertise des bâtiments ; sa Cellule opérations propose la clôture |
| **Responsables d'entité** | tiennent leur hôpital, hôpital de campagne, abri, morgue, morgue mobile, unité ou parc, et lui seul |

Neuf règles qui surprennent parfois :

- **Affecter n'est pas mettre en œuvre.** Affecter une unité militaire à un incident
  revient au COIA, à l'état-major général, au chef et à la Cellule opérations du PC FAR,
  et à la Place d'Armes pour les unités de sa région. Le PC tactique, par ses quatre
  fonctions, lui donne ensuite sa zone et sa consigne ; il ne peut pas prendre une unité
  qu'on ne lui a pas affectée.
- **Chaque côté affecte ses unités.** La Protection civile, la Sûreté nationale et
  les Forces auxiliaires relèvent du PC opérationnel ; les unités militaires, du
  COIA et du PC FAR. L'un demande à l'autre, dans la même file. À la Gendarmerie
  Royale, on adresse une demande.
- **Chaque côté tient ses fiches.** Le PC FAR modifie les hôpitaux, abris, morgues et
  parcs militaires, le PC opérationnel les civils ; l'autre côté lit. Un responsable tient
  la sienne et n'en ouvre pas d'autre ([ADR 0044](adr/0044-droits-selon-les-reponses-du-commandement.md)).
- **La clôture se fait à deux.** Le terrain ou une cellule propose, une autorité valide,
  jamais la même personne.
- **Les noms des blessés et des morts** ne se lisent qu'au commandement, dans les cellules
  opérations et sur le site qui a la charge de la personne. Les autres lisent la fiche
  avec la mention « nom réservé ».
- **Un civil ne voit pas les moyens militaires**, sauf ceux que le PC FAR partage
  avec lui sur un incident ([ADR 0041](adr/0041-moyens-militaires-et-civils.md)).
- **Mettre un plan en vigueur** revient au COIA, à l'état-major général, à la Place
  d'Armes, aux chefs du PC FAR et du PC tactique, au Wali et au Secrétariat Général. La
  planification et les opérations du PC FAR, le Secrétariat Général et la Cellule
  technique rédigent.
- **Lire le centre de communication, c'est aussi y écrire.** Les canaux où l'on entre
  suivent la fonction, pas ce tableau ; un civil n'y voit aucun canal militaire
  ([ADR 0052](adr/0052-les-canaux-suivent-l-organisation.md)).
- **Personne ne supprime**, sauf le Super Administrateur. Les autres archivent. Une seule
  exception : chacun supprime ses propres messages.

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
| Tableau de bord général | L | L | L | · |
| Tableau de bord Incident | L | L | L | L |
| Tableau de bord Hôpital | L | L | L | L |
| Tableau de bord Abri | L | L | L | L |
| Tableau de bord Morgue | L | L | L | L |
| Tableau de bord Unité | L | L | L | L |
| Carte | L | L | L | L |
| Incident | L A M R | L A M R | L A M R | L |
| Sous-incidents | L A M R | L A M R | L | L |
| Bilan des victimes | L A M | L | L | L |
| Hospinet | L A M R | L | L | L |
| Abri | L A M R | L | L | L |
| Morgue | L A M R | L | L | L |
| Unité | L M R | L | L | L |
| Gestion Équipement | L A M R | L | · | L |
| Unités / Équipes | L A | L | L | L |
| Centre de communication | L | L | L | L |
| Rapports d'incidents | L A | L | L | L |
| Retour d'expérience | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Gestion des utilisateurs | L A M | · | · | · |
| Paramètres | L M | · | · | · |
| Répartiteur | L | L A M | L | L |
| Engagement de personnel, de véhicules et de matériel | L | L A M | L A M | L A M |
| Affectation des unités aux incidents | L | L A M | L A M | L A M |
| Déploiement d'un hôpital de campagne | L A | L A | · | · |
| Déploiement d'une morgue mobile | L A | · | · | · |
| Noms des blessés et des morts | L | L | L | L |
| Recherche d'un proche | L | · | · | · |
| Communiqués de presse | L | L M | L | L |
| Exercices | L A M | L A M | L A M | L |
| Scénarios | L A M | L A M | L A M | L |
| Périmètres, barrages et itinéraires | L | L | L | L |
| Croquis sur la carte | L | L A M | L A M | L A M |
| Main courante des opérations | L | L A M | L | L |
| Triage de masse | L | L | · | · |
| Formulaires ICS | L | L | · | · |
| Évaluation des dommages | L | L | · | · |
| Tableau ORSEC | L A M | L A M | L A M | L |
| Organigramme et permanence ORSEC | L M | L M | L M | L |
| Plans | L | L M R | L M R | L M R |
| Personnel | L A M R | L | · | · |
| Bons de travail | L | · | · | · |
| Sismologie & météo | L | L | L | L |
| Journal d'audit | L | · | · | · |
| Suivi aérien | L A M R | L A M | L | L |
| NRBC | L M | L M | L | L |
| Signalements | L | L M | L M | L A |
| Dispositif militaire (PC FAR, PC tactique) | L A M | L A M | L | L |
| Clôture des incidents | L M | L M | L M | L |
| Niveau d'alerte national | L M | L M | L M | L |
| Message Flash, à accuser | L A | L A | L A | L A |
| Missions (ordres, tâches et demandes) | L A M | L A M | L A M | L A M |
| Traceurs GPS (FMC920) | L A M | L A M | L | L |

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
| Centre de communication | L | L | L | L |
| Rapports d'incidents | L A | L | L A | L |
| Retour d'expérience | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Répartiteur | L A M | · | L A M | L A M |
| Engagement de personnel, de véhicules et de matériel | L A M | · | L A M | L A M |
| Affectation des unités aux incidents | L A M | L | L A M | L |
| Déploiement d'un hôpital de campagne | L A | · | · | L A |
| Déploiement d'une morgue mobile | L A | · | · | L A |
| Noms des blessés et des morts | L | · | L | · |
| Communiqués de presse | L M | L M | L M | · |
| Exercices | L | L | L | L |
| Scénarios | L A M | L A M | L A M | L |
| Périmètres, barrages et itinéraires | L A M | L A M | L A M | L |
| Croquis sur la carte | L A M | L A M | L A M | L A M |
| Main courante des opérations | L A M | L A M | L A M | L A M |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L M | L A M | L | · |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A | L | L | L |
| Organigramme et permanence ORSEC | L M | L | L | L |
| Plans | L M R | L A M | L A M | L |
| Personnel | L | · | L | L A M |
| Bons de travail | L | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L | L | L A M | L |
| NRBC | L M | L M | L M | L |
| Signalements | L M | · | L A M | · |
| Dispositif militaire (PC FAR, PC tactique) | L M | L | L | L |
| Clôture des incidents | L A | L | L A | L |
| Niveau d'alerte national | L | L | L | L |
| Message Flash, à accuser | L A | · | L A | · |
| Missions (ordres, tâches et demandes) | L A M | L | L A M | L A M |
| Traceurs GPS (FMC920) | L | L | L A M | L A M |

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
| Bilan des victimes | L A M | L | L A M | L A M |
| Hospinet | L | L | L | L A M |
| Abri | L | L | L A M | L A M |
| Morgue | L | L | L | L A M |
| Unité | L | L | L | L |
| Gestion Équipement | L | L | L | L A M |
| Unités / Équipes | L | L | L | L |
| Centre de communication | L | L | L | L |
| Rapports d'incidents | L | L | L | L |
| Retour d'expérience | L | L | L | L |
| Assistant IA | L M | L M | L M | L M |
| Répartiteur | L A M | L | L A M | L A M |
| Engagement de personnel, de véhicules et de matériel | L | L | L | L |
| Affectation des unités aux incidents | L | L | L | L |
| Noms des blessés et des morts | L | · | L | · |
| Recherche d'un proche | L | · | L A M | · |
| Communiqués de presse | L | · | · | · |
| Exercices | L | L | L | L |
| Scénarios | L A M | L | L | L |
| Périmètres, barrages et itinéraires | L A M | L A M | L A M | L |
| Croquis sur la carte | L A M | L A M | L A M | L A M |
| Main courante des opérations | L A M | L A M | L A M | L A M |
| Triage de masse | L | · | L A M | L |
| Formulaires ICS | L A M | L | L A M | L |
| Évaluation des dommages | L | L | L A M | L |
| Tableau ORSEC | L A | L | L | L |
| Organigramme et permanence ORSEC | L | L | L | L |
| Plans | L M R | L | L | L |
| Personnel | L | · | L | L A M |
| Bons de travail | L | · | · | L A M |
| Sismologie & météo | L | L | L | L |
| Suivi aérien | L A M | L | L | L |
| NRBC | L M | L M | L M | L |
| Signalements | L A | · | L A | · |
| Dispositif militaire (PC FAR, PC tactique) | L | L | L | L |
| Clôture des incidents | L A | L | L A | L |
| Niveau d'alerte national | L | L | L | L |
| Message Flash, à accuser | L A | · | · | · |
| Missions (ordres, tâches et demandes) | L A M | L A M | L A M | L A M |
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
| Hospinet | L | L | L | L | L M | L | L |
| Abri | L | L | L | L | L A M | L | L |
| Morgue | L | L | L | L | L M | L | L |
| Unité | L | L | L | L | L | L | L |
| Gestion Équipement | · | L | · | L | L A M | · | · |
| Unités / Équipes | L | L | L | L | L | L | L |
| Centre de communication | L | L | L | L | L | L | L |
| Rapports d'incidents | L | L | L A | L A | L | L | L |
| Retour d'expérience | L | L | L | L | L | L | L |
| Assistant IA | L M | L M | L M | L M | L M | L M | L M |
| Répartiteur | · | L A M | L | L A M | L A M | · | · |
| Engagement de personnel, de véhicules et de matériel | · | L | L | L A M | L A M | · | · |
| Affectation des unités aux incidents | L | L | L | L A M | L | L | L |
| Déploiement d'un hôpital de campagne | · | · | · | · | L A | · | · |
| Déploiement d'une morgue mobile | · | · | · | · | L A | · | · |
| Noms des blessés et des morts | L | L | L | L | · | · | · |
| Communiqués de presse | L | L M | L | L | · | · | L A |
| Exercices | L | L | L | L | L | L | L |
| Scénarios | L | L | L A M | L | L | L A M | L |
| Périmètres, barrages et itinéraires | L | L | L | L A M | L | L | L |
| Croquis sur la carte | L A M | L A M | L A M | L A M | L A M | L A M | L A M |
| Main courante des opérations | L | L | L A M | L A M | L A M | L | L |
| Triage de masse | · | · | · | L A M | · | · | · |
| Formulaires ICS | · | L | L | L | · | · | · |
| Évaluation des dommages | · | L | L | L | L | L A M | · |
| Tableau ORSEC | L A M | L A M | L A | L A | L A | L A | L A |
| Organigramme et permanence ORSEC | L M | L M | L M | L | L | L | L |
| Plans | L | L M R | L A M R | L | L | L A M | L |
| Personnel | · | L | · | L | · | · | · |
| Bons de travail | · | · | · | · | L A M | · | · |
| Sismologie & météo | L | L | L | L | L | L | L |
| Suivi aérien | L | L | L | L | L | L A M | L |
| NRBC | L | L | L | L M | L | L M | L |
| Signalements | L M | L A | L A | L A M | · | · | · |
| Dispositif militaire (PC FAR, PC tactique) | L A | L | L | L | L | L | L |
| Clôture des incidents | L A M | L | L | L A | L | L | L |
| Niveau d'alerte national | L M | L | L | L | L | L | L |
| Message Flash, à accuser | L A | L A | L A | · | · | · | · |
| Missions (ordres, tâches et demandes) | L | L A M | L A M | L A M | L A M | L | L |
| Traceurs GPS (FMC920) | L | L | L | L A M | L A M | · | · |

### Responsables d'entité

| Fonctionnalité | Hôpital | Hôpital de campagne | Abri | Morgue | Morgue mobile | Unité | Équipement |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Tableau de bord Incident | L | L | L | L | L | L | L |
| Tableau de bord Hôpital | L | L | · | · | · | · | · |
| Tableau de bord Abri | · | · | L | · | · | · | · |
| Tableau de bord Morgue | L | L | · | L | L | · | · |
| Tableau de bord Unité | · | · | · | · | · | L | L |
| Carte | L | L | L | L | L | L | · |
| Incident | L | L | L | L | L | L | L |
| Bilan des victimes | L A M | L A M | · | L | L | L A M | · |
| Hospinet | L A M | L M | · | · | · | · | · |
| Abri | · | · | L A M | · | · | · | · |
| Morgue | L | L | · | L A M | L A M | · | · |
| Unité | · | · | · | · | · | L M | · |
| Gestion Équipement | · | · | · | · | · | L | L A M |
| Unités / Équipes | · | · | · | · | · | L | L |
| Centre de communication | L | L | L | L | L | L | L |
| Retour d'expérience | · | · | · | · | · | L | · |
| Assistant IA | L M | L M | L M | L M | L M | L M | L M |
| Déploiement d'un hôpital de campagne | L A | · | · | · | · | · | · |
| Déploiement d'une morgue mobile | L A | · | · | · | · | · | · |
| Exercices | L | L | L | L | L | L | L |
| Périmètres, barrages et itinéraires | L | L | L | L | L | L | · |
| Croquis sur la carte | L A M | L A M | L A M | L A M | L A M | L A M | · |
| Triage de masse | L | L A M | · | L | L | · | · |
| Évaluation des dommages | · | · | · | · | · | L A M | · |
| Personnel | · | · | · | · | · | L A M | · |
| Bons de travail | · | · | · | · | · | L A M | L A M |
| Signalements | L A | L A | L A | L A | L A | L A | L A |
| Dispositif militaire (PC FAR, PC tactique) | L | L | L | L | L | L | L |
| Niveau d'alerte national | L | L | L | L | L | L | L |
| Message Flash, à accuser | L A | L A | L A | L A | L A | L A | L A |
| Missions (ordres, tâches et demandes) | L A M | L A M | L A M | L A M | L A M | L A M | L A M |
| Traceurs GPS (FMC920) | L | L | · | · | · | L | · |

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
