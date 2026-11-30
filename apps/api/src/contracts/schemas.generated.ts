// FICHIER GÉNÉRÉ — ne pas modifier à la main.
// Source : src/contracts/index.ts · régénérer : npm run contract:schemas

export const CONTRACT_SCHEMAS: Record<string, object> = {
  "Casualties": {
    "description": "Bilan humain chiffré. Les trois compteurs de base valent pour tout incident ;\nles deux autres disent la victime PRINCIPALE d'un incident qui ne fait pas\nde « blessés » au sens propre : infectés pour une épidémie, contaminés pour\nun incident NRBC ou industriel. L'assistant de déclaration les saisit.",
    "type": "object",
    "properties": {
      "dead": {
        "type": "number"
      },
      "injured": {
        "type": "number"
      },
      "missing": {
        "type": "number"
      },
      "infected": {
        "type": "number",
        "description": "Épidémie : personnes infectées."
      },
      "contaminated": {
        "type": "number",
        "description": "NRBC / industriel : personnes contaminées."
      }
    },
    "required": [
      "dead",
      "injured",
      "missing"
    ]
  },
  "FeedItem": {
    "type": "object",
    "properties": {
      "time": {
        "type": "string"
      },
      "c": {
        "type": "string"
      },
      "txt": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "Incident concerné, quand la ligne en concerne un.\n\nSans ce champ, reconstituer le fil d'une opération obligerait à chercher son\nidentifiant DANS le texte — une heuristique qui rate dès qu'une formulation\nchange, et qui rate en silence. Sur une plateforme de commandement, une\nligne de journal manquante ne se remarque pas."
      }
    },
    "required": [
      "time",
      "c",
      "txt"
    ]
  },
  "FieldHospital": {
    "type": "object",
    "properties": {
      "hid": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "cap": {
        "type": "number"
      },
      "occ": {
        "type": "number"
      },
      "statut": {
        "type": "string",
        "enum": [
          "op",
          "partial"
        ]
      },
      "depuis": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "civ_field",
          "mil_field"
        ],
        "description": "Réseau de rattachement : campagne militaire ou campagne civile."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Position [lng, lat] sur la carte. Absente sur les sites enregistrés avant qu'elle soit portée."
      }
    },
    "required": [
      "hid",
      "nom",
      "cap",
      "occ",
      "statut",
      "depuis"
    ]
  },
  "Hospital": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "region": {
        "type": "string",
        "description": "Région administrative de rattachement."
      },
      "province": {
        "type": "string",
        "description": "Province / préfecture de rattachement."
      },
      "kind": {
        "type": "string",
        "enum": [
          "civ",
          "civ_field",
          "civ_reg",
          "civ_univ",
          "mil",
          "mil_field"
        ],
        "description": "Réseau et échelon de l'établissement — pilote le symbole cartographique.\nAbsent sur les données créées avant l'introduction du champ : le frontend\nretombe alors sur « civil » (voir lib/hospitals.ts, hospKind)."
      },
      "reserved": {
        "type": "number",
        "description": "Lits RÉSERVÉS par une EVASAN acceptée mais pas encore arrivée (lot P2-b).\n\nSans ce compteur, deux transferts pouvaient viser le dernier lit libre :\nchacun le voyait disponible puisque l'occupation ne bouge qu'à l'arrivée.\nLibres = armés − occupés − réservés."
      },
      "type": {
        "type": "string",
        "description": "Nature de la structure (CHU militaire, hôpital général, régional…)."
      },
      "lits": {
        "type": "number"
      },
      "occ": {
        "type": "number"
      },
      "rea": {
        "type": "number"
      },
      "reaOcc": {
        "type": "number"
      },
      "staff": {
        "type": "number"
      },
      "amb": {
        "type": "number"
      },
      "heli": {
        "type": "number"
      },
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "lits",
      "occ",
      "rea",
      "reaOcc",
      "staff",
      "amb",
      "heli",
      "x",
      "y",
      "ll"
    ]
  },
  "Incident": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "type": {
        "type": "string",
        "description": "Type d'incident : identifiant du catalogue paramétrable (IncidentTypesService)."
      },
      "titre": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "adresse": {
        "type": "string",
        "description": "Adresse / lieu-dit saisi à la déclaration (optionnel)."
      },
      "desc": {
        "type": "string",
        "description": "Description libre de la situation, saisie (ou proposée par l'assistant) à la\ndéclaration.\n\nL'assistant de création la collectait depuis toujours et ne l'envoyait\nJAMAIS : le récit de ce qui se passait était perdu à l'enregistrement. C'est\npourtant la seule prose de la fiche — tout le reste est chiffré ou codé."
      },
      "sev": {
        "type": "string",
        "enum": [
          "high",
          "low",
          "medium"
        ]
      },
      "st": {
        "type": "string",
        "enum": [
          "closed",
          "open",
          "prog"
        ]
      },
      "time": {
        "type": "string"
      },
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "casualties": {
        "$ref": "#/components/schemas/Casualties"
      },
      "declaredCasualties": {
        "type": "object",
        "properties": {
          "dead": {
            "type": "number"
          },
          "injured": {
            "type": "number"
          },
          "missing": {
            "type": "number"
          }
        },
        "required": [
          "dead",
          "injured",
          "missing"
        ],
        "description": "Le bilan tel que l'opérateur l'a DÉCLARÉ ou corrigé. `casualties` en est\nla lecture : jamais moins que les victimes nommées de chaque nature,\nrecalculée à chaque changement — pas un cliquet qui ne redescend jamais."
      },
      "responders": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "hospitals": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "morgues": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "units",
          "hospitals"
        ],
        "description": "Premiers intervenants rattachés : unités, hôpitaux — et sites mortuaires dès qu'un décès est déclaré."
      },
      "subIncidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SubIncident"
        },
        "description": "Sous-incidents (aléas secondaires rattachés après la déclaration)."
      },
      "nrbc": {
        "$ref": "#/components/schemas/NrbcDetails"
      },
      "archived": {
        "type": "boolean",
        "description": "Incident archivé (masqué de la liste active)."
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne du jeu de DÉMONSTRATION (lot V-4).\n\nUne montée de version du seed reconstruit ces lignes et conserve ce qu'un\nutilisateur a créé. Sans ce marqueur, il aurait fallu choisir entre tout\nécraser — et perdre le travail d'une séance — ou ne rien écraser, auquel cas\nun nouveau jeu de données n'aurait aucun effet là où il en faut un."
      }
    },
    "required": [
      "id",
      "type",
      "titre",
      "region",
      "sev",
      "st",
      "time",
      "x",
      "y",
      "ll"
    ]
  },
  "IncidentPost": {
    "description": "Un poste posé sur la carte d'une opération : un PC (OPCOM, TACOM), une\ncellule, un abri ou un parc d'équipement, à un point précis.\n\nUn poste désigne une INSTANCE, jamais une nature : ce compte-ci (un OPCOM,\nun TACOM, une cellule — plusieurs par opération, déployés à la pose) ou\ncette entité-ci (un abri, un parc). Une instance n'est posée qu'une fois.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "bluecell",
          "equipment",
          "greencell",
          "opcom",
          "orangecell",
          "shelter",
          "tacom"
        ]
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "label": {
        "type": "string",
        "description": "Libellé libre — « PC avancé nord »."
      },
      "entityId": {
        "type": "string",
        "description": "Entité représentée : identifiant de l'abri (`shelter`) ou de l'unité détentrice du parc (`equipment`)."
      },
      "matricule": {
        "type": "string",
        "description": "Compte qui tient un PC ou une cellule — déployé sur l'opération à la pose du poste."
      },
      "createdBy": {
        "type": "string"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "incidentId",
      "kind",
      "ll",
      "createdBy",
      "createdAt",
      "updatedAt"
    ]
  },
  "MorgueSite": {
    "description": "Site mortuaire (permanent ou de circonstance), ou morgue MOBILE déployée sur le terrain.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "capacity": {
        "type": "number",
        "description": "Emplacements réfrigérés."
      },
      "staff": {
        "type": "number",
        "description": "Effectif affecté au site (médecins légistes, techniciens)."
      },
      "statut": {
        "$ref": "#/components/schemas/MorgueStatus"
      },
      "type": {
        "type": "string",
        "enum": [
          "field",
          "hospital",
          "temporary",
          "truck"
        ],
        "description": "Nature du site ; absente sur les données antérieures (déduite du rattachement et de la mobilité)."
      },
      "kind": {
        "type": "string",
        "enum": [
          "fixed",
          "mobile"
        ],
        "description": "Fixe (institut, chambre mortuaire) ou mobile (conteneur réfrigéré déployable) ; absent = fixe."
      },
      "level": {
        "type": "string",
        "enum": [
          "city",
          "regional"
        ],
        "description": "Échelon d'un site fixe — la morgue suit la logique des hôpitaux : une\nmorgue **de ville** (chambre mortuaire d'un établissement) ou une morgue\n**régionale** (institut médico-légal, plus grande et mieux équipée)."
      },
      "region": {
        "type": "string"
      },
      "province": {
        "type": "string"
      },
      "hospitalId": {
        "type": "string",
        "description": "L'établissement de santé auquel la morgue est rattachée."
      },
      "code": {
        "type": "string",
        "description": "Code court des références (« RBT-2026-012 »)."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "deployment": {
        "type": "object",
        "properties": {
          "site": {
            "type": "string"
          },
          "ll": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "minItems": 2,
            "maxItems": 2
          },
          "incidentId": {
            "type": "string"
          },
          "at": {
            "type": "string"
          },
          "by": {
            "type": "string"
          }
        },
        "required": [
          "site",
          "ll",
          "at",
          "by"
        ],
        "nullable": true,
        "description": "Morgue mobile : où elle est déployée, pour quel incident, depuis quand, par qui — `null` une fois repliée."
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "capacity",
      "staff",
      "statut"
    ]
  },
  "MorgueStatus": {
    "description": "Statut d'un site : opérationnel, partiel, non opérationnel (`closed`) — et\n`full`, DÉRIVÉ, quand la capacité est atteinte (jamais saisi, toujours lu).",
    "type": "string",
    "enum": [
      "closed",
      "full",
      "op",
      "partial"
    ]
  },
  "NrbcDetails": {
    "description": "Volet NRBC attaché à un incident (rempli par le wizard de déclaration).",
    "type": "object",
    "properties": {
      "family": {
        "type": "string",
        "enum": [
          "B",
          "C",
          "N",
          "R"
        ]
      },
      "substanceId": {
        "type": "string",
        "description": "Substance du catalogue — famille C uniquement (le panache en a besoin)."
      },
      "spill": {
        "type": "string",
        "enum": [
          "large",
          "small"
        ]
      },
      "release": {
        "type": "string",
        "enum": [
          "continuous",
          "instant"
        ]
      }
    },
    "required": [
      "family"
    ]
  },
  "QueueItem": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "evac",
          "logistics",
          "shelter"
        ]
      },
      "label": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "target": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "type": {
        "type": "string"
      },
      "urgency": {
        "type": "string",
        "enum": [
          "high",
          "medium",
          "urgent"
        ]
      }
    },
    "required": [
      "id",
      "kind",
      "label",
      "incidentId",
      "target",
      "type",
      "urgency"
    ]
  },
  "Shelter": {
    "description": "Abri d'hébergement, piloté par son responsable. Repris du catalogue statique\n(`catalog.data.ts`) mais désormais MUTABLE : c'est `DomainService` qui fait\nautorité, et `CatalogService` sert cette liste vivante à l'écran /abris.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "region": {
        "type": "string",
        "description": "Région et province d'implantation (référentiel), quand elles sont connues."
      },
      "province": {
        "type": "string"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Position [lng, lat] : celle de la ville du référentiel, sinon du chef-lieu. Sert à la carte."
      },
      "kind": {
        "type": "string",
        "enum": [
          "dur",
          "tentes"
        ],
        "description": "Typologie : camp de tentes ou bâtiment en dur. Absent sur les abris\nenregistrés avant la typologie — lus comme « en dur, nature inconnue »."
      },
      "building": {
        "type": "string",
        "enum": [
          "autre",
          "college",
          "dedie",
          "ecole",
          "lycee"
        ]
      },
      "tents": {
        "type": "number",
        "description": "Camp de tentes : la capacité en découle (tentes × personnes par tente)."
      },
      "perTent": {
        "type": "number"
      },
      "capacity": {
        "type": "number"
      },
      "occupants": {
        "type": "number"
      },
      "staff": {
        "type": "number"
      },
      "supplies": {
        "type": "string",
        "enum": [
          "critical",
          "low",
          "ok"
        ]
      },
      "needs": {
        "type": "string"
      },
      "adults": {
        "type": "number"
      },
      "children": {
        "type": "number"
      },
      "elderly": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "capacity",
      "occupants",
      "staff",
      "supplies",
      "needs",
      "adults",
      "children",
      "elderly"
    ]
  },
  "SubIncident": {
    "description": "Aléa secondaire rattaché à un incident principal (mêmes détails qu'un incident).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "type": {
        "type": "string",
        "description": "Identifiant d'un sous-type (SubIncidentTypesService)."
      },
      "sev": {
        "type": "string",
        "enum": [
          "high",
          "low",
          "medium"
        ]
      },
      "note": {
        "type": "string"
      },
      "time": {
        "type": "string"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Localisation propre du sous-incident [lng, lat] (optionnel)."
      },
      "casualties": {
        "$ref": "#/components/schemas/Casualties"
      },
      "responders": {
        "type": "object",
        "properties": {
          "units": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "hospitals": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        },
        "required": [
          "units",
          "hospitals"
        ],
        "description": "Intervenants rattachés au sous-incident (IDs d'unités / d'hôpitaux)."
      }
    },
    "required": [
      "id",
      "type",
      "sev",
      "time"
    ]
  },
  "TransportMovement": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "mission": {
        "type": "string"
      },
      "vehicles": {
        "type": "string"
      },
      "origin": {
        "type": "string"
      },
      "destination": {
        "type": "string"
      },
      "cargo": {
        "type": "string"
      },
      "progress": {
        "type": "number"
      },
      "etaMin": {
        "type": "number"
      },
      "delayMin": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "mission",
      "vehicles",
      "origin",
      "destination",
      "cargo",
      "progress",
      "etaMin",
      "delayMin"
    ]
  },
  "Unit": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne du jeu de démonstration — voir `Incident.seeded`."
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "cmdt": {
        "type": "string"
      },
      "eff": {
        "type": "number"
      },
      "dispo": {
        "type": "string",
        "enum": [
          "deployed",
          "ready",
          "standby"
        ]
      },
      "readiness": {
        "type": "number"
      },
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "cmdt",
      "eff",
      "dispo",
      "readiness",
      "x",
      "y",
      "ll"
    ]
  }
};
