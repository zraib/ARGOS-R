// FICHIER GÉNÉRÉ — ne pas modifier à la main.
// Source : src/contracts/index.ts · régénérer : npm run contract:schemas

export const CONTRACT_SCHEMAS: Record<string, object> = {
  "AlertLevel": {
    "description": "Niveau d'alerte national : 1 routine, 2 vigilance, 3 vigilance renforcée, 4 urgence nationale.",
    "type": "object",
    "properties": {
      "level": {
        "type": "number",
        "enum": [
          1,
          2,
          3,
          4
        ]
      }
    },
    "required": [
      "level"
    ]
  },
  "Analytics": {
    "description": "Analytique du catalogue (`GET /catalog`) : indicateurs clés et séries des graphiques.",
    "type": "object",
    "properties": {
      "kpis": {
        "type": "object",
        "properties": {
          "avgResponse": {
            "type": "number"
          },
          "evacAdmit": {
            "type": "number"
          },
          "closedRate": {
            "type": "number"
          },
          "util": {
            "type": "number"
          }
        },
        "required": [
          "avgResponse",
          "evacAdmit",
          "closedRate",
          "util"
        ]
      },
      "responseTimes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnalyticsBar"
        }
      },
      "incidentTrend": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnalyticsBar"
        }
      },
      "resourceUtil": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnalyticsBar"
        }
      },
      "hospitalSat": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnalyticsBar"
        }
      },
      "triageOutcomes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnalyticsBar"
        }
      }
    },
    "required": [
      "kpis",
      "responseTimes",
      "incidentTrend",
      "resourceUtil",
      "hospitalSat",
      "triageOutcomes"
    ]
  },
  "AnalyticsBar": {
    "description": "Une barre d'histogramme de l'analytique : libellé, valeur, couleur.",
    "type": "object",
    "properties": {
      "label": {
        "type": "string"
      },
      "value": {
        "type": "number"
      },
      "couleur": {
        "type": "string"
      }
    },
    "required": [
      "label",
      "value",
      "couleur"
    ]
  },
  "Assignments": {
    "description": "Entités affectées à un compte, une par nature au plus.\nExemple : `{ hospital: \"H4\", unit: \"U2\" }` pour un compte cumulant deux\nresponsabilités.\n\nDEUX RATTACHEMENTS NON-ENTITÉ (lot V-1) s'y ajoutent, parce que tous les\nrôles ne répondent pas d'une entité :\n\n • `region`   — le wali ET le commandant de place d'armes répondent d'un\n                TERRITOIRE, pas d'un établissement. La place d'armes était\n                rattachée à une ville avec un rayon de 40 km ; l'état-major a\n                tranché pour la région, comme le wali — un seul rattachement,\n                un seul titulaire par région, et une visibilité qui suit le\n                découpage administratif plutôt qu'un cercle sur la carte ;\n • `incident` — la conduite déployée (OPCOM, TACOM, cellules) répond d'UNE\n                OPÉRATION. Un seul incident à la fois : réaffecter remplace.\n\nIls vivent ici et non dans une table à part parce qu'ils répondent à la même\nquestion que les autres — « de quoi ce compte répond-il ? » — et qu'ils sont\nrésolus par le même chemin (`resolveScope`), à chaque requête.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "hospital": {
            "type": "string"
          },
          "unit": {
            "type": "string"
          },
          "shelter": {
            "type": "string"
          },
          "morgue": {
            "type": "string"
          },
          "equipment": {
            "type": "string"
          }
        }
      },
      {
        "type": "object",
        "properties": {
          "region": {
            "type": "string",
            "description": "Région administrative (wali, place d'armes) — valeur canonique de `REGIONS_MA`."
          },
          "incident": {
            "type": "string",
            "description": "Incident sur lequel le compte est déployé (conduite). Un seul."
          }
        }
      }
    ]
  },
  "Attachment": {
    "description": "Ce qu'une pièce jointe est, une fois versée.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string",
        "description": "Nom SAISI par l'expéditeur — affiché, jamais utilisé comme chemin."
      },
      "mime": {
        "type": "string"
      },
      "bytes": {
        "type": "number"
      },
      "sha256": {
        "type": "string",
        "description": "Empreinte du contenu : permet de reconnaître un doublon sans le relire."
      },
      "by": {
        "type": "string"
      },
      "at": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "name",
      "mime",
      "bytes",
      "sha256",
      "by",
      "at"
    ]
  },
  "AuthorityContact": {
    "description": "Autorité notifiée (SMS + e-mail) lors d'un séisme national au-delà du seuil.",
    "type": "object",
    "properties": {
      "name": {
        "type": "string"
      },
      "phone": {
        "type": "string"
      },
      "email": {
        "type": "string"
      }
    },
    "required": [
      "name",
      "phone",
      "email"
    ]
  },
  "Availability": {
    "type": "string",
    "enum": [
      "available",
      "deployed",
      "rest",
      "unavailable"
    ]
  },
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
  "Catalog": {
    "description": "Catalogue complet des modules opérationnels (`GET /catalog`).",
    "type": "object",
    "properties": {
      "equipment": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EquipItem"
        },
        "description": "Parc d'équipement de toutes les unités."
      },
      "movements": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Movement"
        }
      },
      "roster": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PersonRecord"
        }
      },
      "workOrders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/WorkOrder"
        }
      },
      "triageZones": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriageZone"
        }
      },
      "triageFlow": {
        "$ref": "#/components/schemas/TriageFlow"
      },
      "victims": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Victim"
        }
      },
      "shelters": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Shelter"
        },
        "description": "Les abris vivants (pilotés par leur responsable), pas le tableau figé du catalogue."
      },
      "damage": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/DamageRecord"
        }
      },
      "orsec": {
        "$ref": "#/components/schemas/OrsecBoard"
      },
      "plans": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanRecord"
        }
      },
      "ics": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IcsForm"
        }
      },
      "reports": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Report"
        }
      },
      "analytics": {
        "$ref": "#/components/schemas/Analytics"
      }
    },
    "required": [
      "equipment",
      "movements",
      "roster",
      "workOrders",
      "triageZones",
      "triageFlow",
      "victims",
      "shelters",
      "damage",
      "orsec",
      "plans",
      "ics",
      "reports",
      "analytics"
    ]
  },
  "Channel": {
    "description": "Canal du centre de communication : thématique, d'incident ou conversation directe.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "text",
          "voice"
        ]
      },
      "topic": {
        "type": "string"
      },
      "members": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Membres autorisés (matricules).\n\nABSENT = canal OUVERT — c'est le cas des canaux thématiques historiques\n(état-major, logistique…), qui ne changent donc pas de comportement.\nDÉFINI = canal restreint : seuls les membres le voient et y écrivent.\n\nLes canaux d'incident naissent restreints et se peuplent au fil des\nengagements (lot G1)."
      },
      "incidentId": {
        "type": "string",
        "description": "Incident porteur, pour les canaux créés à la déclaration."
      },
      "archived": {
        "type": "boolean",
        "description": "Canal archivé avec son incident — conservé, masqué de la liste active."
      },
      "direct": {
        "type": "boolean",
        "description": "Conversation directe entre deux comptes : ne sort du serveur que pour\nses deux membres, et sa composition ne se modifie pas."
      },
      "correspondents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Correspondent"
        },
        "description": "Les deux correspondants d'une conversation directe — pour la nommer du nom de l'AUTRE, chez chacun."
      }
    },
    "required": [
      "id",
      "name",
      "kind"
    ]
  },
  "CityDef": {
    "type": "object",
    "properties": {
      "v": {
        "type": "string"
      },
      "province": {
        "type": "string",
        "description": "Province ou préfecture de rattachement — nom EXACT d'une entrée de\n`PROVINCES_MA`. C'est ce lien qui permet de ne proposer, une province\nchoisie, que ses villes : la région seule mettait Marrakech et Essaouira\ndans la même liste alors que 170 km les séparent."
      },
      "region": {
        "type": "string"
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
      "v",
      "province",
      "region",
      "ll"
    ]
  },
  "CommAttachment": {
    "description": "Pièce jointe d'un message — le contenu vit sur disque, ceci en est la fiche.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "mime": {
        "type": "string"
      },
      "bytes": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "name",
      "mime",
      "bytes"
    ]
  },
  "CommCategory": {
    "description": "Groupe de canaux.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "chans": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Channel"
        }
      }
    },
    "required": [
      "id",
      "name",
      "chans"
    ]
  },
  "CommMessage": {
    "description": "Message d'un canal, tel qu'il est gardé et poussé à tous les postes.",
    "type": "object",
    "properties": {
      "id": {
        "type": "number"
      },
      "who": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "av": {
        "type": "string"
      },
      "time": {
        "type": "string"
      },
      "txt": {
        "type": "string"
      },
      "author": {
        "type": "string",
        "description": "MATRICULE de l'auteur — l'identité, par opposition à `who` qui en est\nl'affichage. C'est le seul champ sur lequel un client peut décider si un\nmessage est le sien : le nom affiché ne suffit pas (deux homonymes, un\ngrade qui change), et `mine` ne peut pas être décidé côté serveur puisque\nle même message part vers tous les postes."
      },
      "mine": {
        "type": "boolean",
        "description": "NE VIENT PLUS DU SERVEUR pour les messages d'opérateur : chaque poste le\ncalcule depuis `author`. Reste posé à `false` pour les messages système."
      },
      "attachment": {
        "$ref": "#/components/schemas/CommAttachment"
      },
      "deliveredBy": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Accusés d'une conversation DIRECTE : qui a reçu, qui a lu — des matricules,\njamais celui de l'auteur. Les deux coches de l'écran en découlent."
      },
      "readBy": {
        "type": "array",
        "items": {
          "type": "string"
        }
      }
    },
    "required": [
      "id",
      "who",
      "initials",
      "av",
      "time",
      "txt"
    ]
  },
  "CommsView": {
    "description": "Ce que `GET /comms` sert : canaux visibles par le compte, leurs messages, la présence.",
    "type": "object",
    "properties": {
      "categories": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CommCategory"
        }
      },
      "messages": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "array",
          "items": {
            "$ref": "#/components/schemas/CommMessage"
          }
        }
      },
      "members": {
        "type": "object",
        "properties": {
          "online": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Member"
            }
          },
          "offline": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/Member"
            }
          },
          "voice": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/VoiceMember"
            }
          }
        },
        "required": [
          "online",
          "offline",
          "voice"
        ]
      }
    },
    "required": [
      "categories",
      "messages",
      "members"
    ]
  },
  "Correspondent": {
    "description": "Un correspondant d'une conversation directe : son matricule, son nom affiché.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "matricule",
      "nom"
    ]
  },
  "CreatedAccount": {
    "description": "Un compte créé, et son code provisoire — montré UNE fois à l'administrateur.",
    "type": "object",
    "properties": {
      "user": {
        "$ref": "#/components/schemas/ManagedUserPublic"
      },
      "tempPassword": {
        "type": "string"
      }
    },
    "required": [
      "user",
      "tempPassword"
    ]
  },
  "CustodyEvent": {
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "step": {
        "type": "string",
        "enum": [
          "hospital",
          "received",
          "recovered",
          "released",
          "transferred"
        ]
      },
      "from": {
        "type": "string"
      },
      "to": {
        "type": "string"
      },
      "by": {
        "type": "string",
        "description": "Qui a acté l'étape (matricule)."
      },
      "note": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "step",
      "by"
    ]
  },
  "DamageRecord": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "building": {
        "type": "string"
      },
      "zone": {
        "type": "string"
      },
      "grade": {
        "type": "number",
        "enum": [
          1,
          2,
          3,
          4,
          5
        ]
      },
      "habitability": {
        "$ref": "#/components/schemas/Habitability"
      },
      "assessor": {
        "type": "string"
      },
      "date": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "building",
      "zone",
      "grade",
      "habitability",
      "assessor",
      "date"
    ]
  },
  "DashStats": {
    "description": "Statistiques de commandement (`GET /dashboard/stats`).",
    "type": "object",
    "properties": {
      "evolution": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "d": {
              "type": "string"
            },
            "opened": {
              "type": "number"
            },
            "closed": {
              "type": "number"
            }
          },
          "required": [
            "d",
            "opened",
            "closed"
          ]
        },
        "description": "Déclarations et clôtures par jour sur 30 jours. ATTENTION : série encore\nSIMULÉE (pseudo-aléatoire seedé) — un incident ne porte pas sa date, seulement\nson heure. À remplacer quand les incidents seront datés (étape « données réelles »)."
      },
      "severity": {
        "type": "object",
        "properties": {
          "high": {
            "type": "number"
          },
          "medium": {
            "type": "number"
          },
          "low": {
            "type": "number"
          }
        },
        "required": [
          "high",
          "medium",
          "low"
        ]
      },
      "status": {
        "type": "object",
        "properties": {
          "open": {
            "type": "number"
          },
          "prog": {
            "type": "number"
          },
          "closed": {
            "type": "number"
          }
        },
        "required": [
          "open",
          "prog",
          "closed"
        ]
      },
      "casualties": {
        "$ref": "#/components/schemas/Casualties"
      },
      "hospitals": {
        "type": "array",
        "items": {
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
            "kind": {
              "$ref": "#/components/schemas/HospitalKind"
            },
            "occPct": {
              "type": "number"
            },
            "icuPct": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "nom",
            "ville",
            "kind",
            "occPct",
            "icuPct"
          ]
        }
      },
      "units": {
        "type": "object",
        "properties": {
          "total": {
            "type": "number"
          },
          "deployed": {
            "type": "number"
          },
          "ready": {
            "type": "number"
          },
          "avgReadiness": {
            "type": "number"
          }
        },
        "required": [
          "total",
          "deployed",
          "ready",
          "avgReadiness"
        ]
      }
    },
    "required": [
      "evolution",
      "severity",
      "status",
      "casualties",
      "hospitals",
      "units"
    ]
  },
  "Deleted": {
    "description": "Une suppression : l'identifiant de ce qui a été supprimé.",
    "type": "object",
    "properties": {
      "deleted": {
        "type": "string"
      }
    },
    "required": [
      "deleted"
    ]
  },
  "DeployablePost": {
    "description": "Un compte déployable, avec l'opération qu'il sert déjà (`null` s'il n'en sert aucune).",
    "type": "object",
    "properties": {
      "currentIncidentId": {
        "type": "string",
        "nullable": true
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "online": {
        "type": "boolean"
      }
    },
    "required": [
      "currentIncidentId",
      "matricule",
      "nom",
      "roles",
      "online"
    ]
  },
  "DeployedPost": {
    "description": "Un poste occupé sur une opération.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "online": {
        "type": "boolean"
      }
    },
    "required": [
      "matricule",
      "nom",
      "roles",
      "online"
    ]
  },
  "DeploymentChange": {
    "description": "Ce qu'un déploiement a effectivement changé.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "previousIncidentId": {
        "type": "string",
        "nullable": true,
        "description": "Opération quittée, si le compte en servait déjà une."
      },
      "changed": {
        "type": "boolean",
        "description": "`false` quand le compte était déjà sur cette opération (geste sans effet)."
      }
    },
    "required": [
      "matricule",
      "incidentId",
      "previousIncidentId",
      "changed"
    ]
  },
  "DirectoryEntry": {
    "description": "Compte joignable de l'annuaire : le strict nécessaire pour le convoquer dans un canal.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string",
        "description": "« Nom Prénom »."
      },
      "grade": {
        "type": "string"
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "bluecell",
            "greencell",
            "opcom",
            "orangecell",
            "place_arme",
            "resp_equipment",
            "resp_hospital",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
            "tacom",
            "wali"
          ]
        }
      }
    },
    "required": [
      "matricule",
      "nom",
      "roles"
    ]
  },
  "EquipCondition": {
    "type": "string",
    "enum": [
      "ok",
      "oos",
      "repair"
    ]
  },
  "EquipItem": {
    "description": "Article du parc d'équipement d'une unité.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "desig": {
        "type": "string"
      },
      "cat": {
        "type": "string"
      },
      "unit": {
        "type": "string",
        "description": "Libellé court de l'unité détentrice (affichage)."
      },
      "unitId": {
        "type": "string",
        "description": "Unité détentrice — identifiant du référentiel (U1…U6). C'est LUI qui porte\nle cantonnement ABAC du parc ; `unit` reste un libellé d'affichage."
      },
      "stock": {
        "type": "number"
      },
      "threshold": {
        "type": "number"
      },
      "cond": {
        "$ref": "#/components/schemas/EquipCondition"
      }
    },
    "required": [
      "id",
      "desig",
      "cat",
      "unit",
      "unitId",
      "stock",
      "threshold",
      "cond"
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
  "FloodFeedStatus": {
    "description": "État du flux des crues : fournisseur en service, dernière relecture, dégradation, attribution.",
    "type": "object",
    "properties": {
      "configured": {
        "type": "boolean",
        "description": "Toujours vrai : Open-Meteo ne demande rien ; Google prend le relais sur clé."
      },
      "provider": {
        "$ref": "#/components/schemas/FloodProvider"
      },
      "source": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "fetchedAt": {
        "type": "string",
        "nullable": true
      },
      "degraded": {
        "type": "boolean",
        "description": "La dernière relecture a échoué : ce qui est servi est le dernier cache connu."
      },
      "error": {
        "type": "string",
        "nullable": true
      },
      "attribution": {
        "type": "string"
      }
    },
    "required": [
      "configured",
      "provider",
      "source",
      "region",
      "fetchedAt",
      "degraded",
      "error",
      "attribution"
    ]
  },
  "FloodForecast": {
    "description": "La dernière prévision émise pour une jauge, avec ses seuils d'alerte.",
    "type": "object",
    "properties": {
      "gaugeId": {
        "type": "string"
      },
      "issuedTime": {
        "type": "string"
      },
      "unit": {
        "$ref": "#/components/schemas/FloodUnit"
      },
      "thresholds": {
        "allOf": [
          {
            "$ref": "#/components/schemas/FloodThresholds"
          }
        ],
        "nullable": true
      },
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FloodForecastPoint"
        }
      }
    },
    "required": [
      "gaugeId",
      "issuedTime",
      "unit",
      "thresholds",
      "points"
    ]
  },
  "FloodForecastPoint": {
    "type": "object",
    "properties": {
      "start": {
        "type": "string"
      },
      "end": {
        "type": "string"
      },
      "value": {
        "type": "number"
      }
    },
    "required": [
      "start",
      "end",
      "value"
    ]
  },
  "FloodGauge": {
    "description": "Une jauge et son dernier statut — ce que la carte pose comme marqueur.",
    "type": "object",
    "properties": {
      "gaugeId": {
        "type": "string"
      },
      "siteName": {
        "type": "string"
      },
      "river": {
        "type": "string"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "[lng, lat] — cohérent avec le reste du domaine."
      },
      "source": {
        "type": "string"
      },
      "qualityVerified": {
        "type": "boolean"
      },
      "hasModel": {
        "type": "boolean"
      },
      "severity": {
        "$ref": "#/components/schemas/FloodSeverity"
      },
      "trend": {
        "$ref": "#/components/schemas/FloodTrend"
      },
      "issuedTime": {
        "type": "string",
        "nullable": true
      },
      "forecastStart": {
        "type": "string",
        "nullable": true
      },
      "forecastEnd": {
        "type": "string",
        "nullable": true
      },
      "thresholds": {
        "allOf": [
          {
            "$ref": "#/components/schemas/FloodThresholds"
          }
        ],
        "nullable": true
      },
      "peak": {
        "type": "number",
        "nullable": true,
        "description": "Le pic prévu sur la fenêtre de prévision, dans l'unité des seuils — ce qu'on lit même sans seuil."
      },
      "inundationMaps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FloodInundationMap"
        }
      }
    },
    "required": [
      "gaugeId",
      "siteName",
      "ll",
      "source",
      "qualityVerified",
      "hasModel",
      "severity",
      "trend",
      "issuedTime",
      "forecastStart",
      "forecastEnd",
      "thresholds",
      "peak",
      "inundationMaps"
    ]
  },
  "FloodInundationMap": {
    "type": "object",
    "properties": {
      "level": {
        "type": "string",
        "enum": [
          "high",
          "low",
          "medium"
        ]
      },
      "polygonId": {
        "type": "string"
      },
      "type": {
        "type": "string",
        "enum": [
          "depth",
          "probability",
          "unknown"
        ]
      }
    },
    "required": [
      "level",
      "polygonId",
      "type"
    ]
  },
  "FloodPolygon": {
    "description": "Un polygone d'inondation de Flood Hub, en GeoJSON.",
    "type": "object",
    "properties": {
      "type": {
        "type": "string",
        "enum": [
          "Feature"
        ]
      },
      "properties": {
        "type": "object",
        "properties": {
          "polygonId": {
            "type": "string"
          }
        },
        "required": [
          "polygonId"
        ]
      },
      "geometry": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "MultiPolygon"
            ]
          },
          "coordinates": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "array",
                "items": {
                  "type": "array",
                  "items": {
                    "type": "number"
                  }
                }
              }
            }
          }
        },
        "required": [
          "type",
          "coordinates"
        ]
      }
    },
    "required": [
      "type",
      "properties",
      "geometry"
    ]
  },
  "FloodProvider": {
    "type": "string",
    "enum": [
      "google-flood-hub",
      "open-meteo-glofas"
    ]
  },
  "FloodSeverity": {
    "type": "string",
    "enum": [
      "above_normal",
      "extreme",
      "no_flooding",
      "severe",
      "unknown"
    ]
  },
  "FloodThresholds": {
    "type": "object",
    "properties": {
      "warning": {
        "type": "number"
      },
      "danger": {
        "type": "number"
      },
      "extreme": {
        "type": "number"
      },
      "unit": {
        "$ref": "#/components/schemas/FloodUnit"
      }
    },
    "required": [
      "warning",
      "danger",
      "unit"
    ]
  },
  "FloodTrend": {
    "type": "string",
    "enum": [
      "fall",
      "no_change",
      "rise",
      "unknown"
    ]
  },
  "FloodUnit": {
    "type": "string",
    "enum": [
      "m",
      "m3/s",
      "unknown"
    ]
  },
  "Habitability": {
    "type": "string",
    "enum": [
      "no",
      "ok",
      "restricted"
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
  "HospitalKind": {
    "description": "Nature d'un établissement de santé — pilote le symbole cartographique.\n`mil_field` / `civ_field` sont portés par les hôpitaux de campagne\n(structures déployées, voir FieldHospital).",
    "type": "string",
    "enum": [
      "civ",
      "civ_field",
      "civ_reg",
      "civ_univ",
      "mil",
      "mil_field"
    ]
  },
  "HospitalWard": {
    "description": "Service de soins d'un établissement (réanimation, chirurgie, urgences…).\nPiloté par le responsable de SON hôpital — le cantonnement est appliqué par\nle `ScopeGuard`, ce service ne connaît pas la notion de responsable.\nIdentifiant anglais `Ward` pour ne pas confondre avec les « services » NestJS.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "hid": {
        "type": "string",
        "description": "Hôpital de rattachement."
      },
      "nom": {
        "type": "string"
      },
      "lits": {
        "type": "number"
      },
      "occ": {
        "type": "number"
      },
      "statut": {
        "type": "string",
        "enum": [
          "closed",
          "open",
          "saturated"
        ]
      },
      "chef": {
        "type": "string",
        "description": "Médecin-chef du service."
      }
    },
    "required": [
      "id",
      "hid",
      "nom",
      "lits",
      "occ",
      "statut"
    ]
  },
  "IcsForm": {
    "type": "object",
    "properties": {
      "code": {
        "type": "string"
      },
      "titleKey": {
        "type": "string",
        "enum": [
          "f201",
          "f202",
          "f203",
          "f204",
          "f205",
          "f206",
          "f209",
          "f214"
        ]
      },
      "incident": {
        "type": "string"
      },
      "status": {
        "$ref": "#/components/schemas/IcsStatus"
      },
      "updated": {
        "type": "string"
      },
      "author": {
        "type": "string"
      }
    },
    "required": [
      "code",
      "titleKey",
      "incident",
      "status",
      "updated",
      "author"
    ]
  },
  "IcsStatus": {
    "type": "string",
    "enum": [
      "approved",
      "draft",
      "review"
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
  "IncidentDeleted": {
    "description": "Suppression définitive d'un incident : son identifiant, et le nombre de cascades jouées.",
    "type": "object",
    "properties": {
      "deleted": {
        "type": "string"
      },
      "cascades": {
        "type": "number"
      }
    },
    "required": [
      "deleted",
      "cascades"
    ]
  },
  "IncidentNotice": {
    "description": "L'incident déclaré dans la région d'un wali, d'une place d'armes ou d'un\nresponsable d'établissement. Elle porte de quoi l'afficher ET de quoi\ncentrer la carte sans rien recharger.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "incident_declared"
        ]
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "region": {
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
      "sev": {
        "type": "string"
      },
      "type": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      }
    },
    "required": [
      "kind",
      "incidentId",
      "titre",
      "region",
      "ll",
      "sev",
      "type",
      "id",
      "at"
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
  "IncidentTypeDef": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "labels": {
        "type": "object",
        "properties": {
          "fr": {
            "type": "string"
          },
          "ar": {
            "type": "string"
          },
          "en": {
            "type": "string"
          }
        },
        "required": [
          "fr",
          "ar",
          "en"
        ]
      },
      "icon": {
        "type": "string",
        "description": "Tracé SVG (icône en trait, viewBox 24×24)"
      },
      "builtin": {
        "type": "boolean",
        "description": "Type fourni d'origine (non supprimable)"
      }
    },
    "required": [
      "id",
      "labels",
      "icon"
    ]
  },
  "IncidentVictim": {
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
          "dead",
          "injured",
          "missing"
        ]
      },
      "note": {
        "type": "string"
      },
      "deathAt": {
        "type": "string",
        "description": "Décédé : heure du décès si connue."
      },
      "morgueId": {
        "type": "string",
        "description": "Décédé : morgue d'affectation et dossier ouvert là-bas."
      },
      "recordId": {
        "type": "string"
      },
      "hospitalId": {
        "type": "string",
        "description": "Blessé : établissement d'évacuation."
      },
      "lastSeen": {
        "type": "string",
        "description": "Disparu : dernier lieu où la personne a été vue."
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "by": {
        "type": "string",
        "description": "Qui a saisi / corrigé (matricule)."
      },
      "lastName": {
        "type": "string"
      },
      "firstName": {
        "type": "string"
      },
      "cni": {
        "type": "string",
        "description": "Carte nationale d'identité, si elle existe."
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m",
          "unknown"
        ]
      },
      "age": {
        "type": "number",
        "description": "Âge (années), si connu."
      }
    },
    "required": [
      "id",
      "incidentId",
      "kind",
      "createdAt",
      "updatedAt",
      "by"
    ]
  },
  "ManagedUserPublic": {
    "description": "Projection publique : jamais de mot de passe ; code temporaire masqué.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "prenom": {
        "type": "string"
      },
      "phone": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "bluecell",
            "greencell",
            "opcom",
            "orangecell",
            "place_arme",
            "resp_equipment",
            "resp_hospital",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
            "tacom",
            "wali"
          ]
        }
      },
      "assignments": {
        "$ref": "#/components/schemas/Assignments"
      },
      "status": {
        "type": "string",
        "enum": [
          "active",
          "inactive"
        ]
      },
      "activatedByAdmin": {
        "type": "boolean"
      },
      "hasTempCode": {
        "type": "boolean"
      },
      "online": {
        "type": "boolean"
      },
      "photo": {
        "type": "string"
      },
      "builtin": {
        "type": "boolean"
      },
      "createdBy": {
        "type": "string"
      },
      "createdAt": {
        "type": "string"
      },
      "lastLogin": {
        "type": "string",
        "nullable": true
      },
      "resetRequestedAt": {
        "type": "string",
        "nullable": true,
        "description": "Demande de réinitialisation en attente — l'écran d'administration la signale."
      }
    },
    "required": [
      "id",
      "matricule",
      "nom",
      "roles",
      "status",
      "activatedByAdmin",
      "hasTempCode",
      "online",
      "builtin",
      "createdBy",
      "createdAt",
      "lastLogin",
      "resetRequestedAt"
    ]
  },
  "Member": {
    "type": "object",
    "properties": {
      "n": {
        "type": "string"
      },
      "g": {
        "type": "string"
      },
      "av": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      }
    },
    "required": [
      "n",
      "g",
      "av",
      "initials"
    ]
  },
  "MissingSitrep": {
    "description": "Entité en retard de compte rendu.",
    "type": "object",
    "properties": {
      "entityKind": {
        "type": "string",
        "enum": [
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "entityId": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "lastAt": {
        "type": "string",
        "nullable": true,
        "description": "Dernier compte rendu publié (ISO 8601), `null` s'il n'y en a jamais eu."
      },
      "overdueMin": {
        "type": "number",
        "description": "Retard en minutes au-delà de la cadence ; `-1` pour une entité qui n'a jamais rendu compte."
      }
    },
    "required": [
      "entityKind",
      "entityId",
      "nom",
      "lastAt",
      "overdueMin"
    ]
  },
  "MissingSitreps": {
    "description": "Entités en retard de compte rendu, et la cadence attendue.",
    "type": "object",
    "properties": {
      "missing": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MissingSitrep"
        }
      },
      "cadenceMin": {
        "type": "number",
        "description": "Cadence attendue en minutes, dérivée du niveau d'alerte national."
      }
    },
    "required": [
      "missing",
      "cadenceMin"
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
  "MortuaryRecord": {
    "description": "Enregistrement d'un corps admis dans un site mortuaire.\n`reference` est la référence PROVISOIRE attribuée à l'admission : elle reste\nl'identifiant opérationnel tant que l'identité n'est pas confirmée.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "mid": {
        "type": "string",
        "description": "Site mortuaire de rattachement."
      },
      "reference": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "Incident d'origine, s'il est connu."
      },
      "foundAt": {
        "type": "string",
        "description": "Lieu de découverte."
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m",
          "unknown"
        ]
      },
      "ageRange": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "identified",
          "in_progress",
          "released",
          "unidentified"
        ]
      },
      "samples": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "dental",
            "dna",
            "fingerprint"
          ]
        }
      },
      "identifiedAs": {
        "type": "string",
        "description": "Identité confirmée — exigée dès le statut « identifié »."
      },
      "releasedTo": {
        "type": "string",
        "description": "Personne à qui le corps a été restitué — exigée au statut « restitué »."
      },
      "lastName": {
        "type": "string"
      },
      "firstName": {
        "type": "string"
      },
      "cni": {
        "type": "string"
      },
      "age": {
        "type": "number"
      },
      "deathAt": {
        "type": "string",
        "description": "Heure du décès (ISO 8601), corrigée à la morgue ; absente = non connue."
      },
      "idMethod": {
        "type": "string",
        "enum": [
          "body_mark",
          "dental",
          "dna",
          "fingerprint"
        ],
        "description": "Mode d'identification retenu, quand et par qui, note."
      },
      "identifiedAt": {
        "type": "string"
      },
      "identifiedBy": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "victimId": {
        "type": "string",
        "description": "La victime de l'incident dont ce dossier est issu, s'il vient du terrain."
      },
      "origin": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "field",
              "hospital"
            ]
          },
          "id": {
            "type": "string"
          },
          "label": {
            "type": "string"
          }
        },
        "required": [
          "kind",
          "label"
        ],
        "description": "D'où vient le corps : un hôpital (décès en établissement) ou le terrain."
      },
      "custody": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CustodyEvent"
        },
        "description": "La chaîne de garde, dans l'ordre ; absente sur les dossiers antérieurs."
      },
      "pendingReceipt": {
        "type": "boolean",
        "description": "Transfert annoncé par l'expéditeur, réception à confirmer par le site : le corps n'est pas encore « chez lui »."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RecordChange"
        },
        "description": "Les modifications du dossier, dans l'ordre : qui, quand, quels champs,\navant → après. C'est la traçabilité que l'identification progressive\nexige — chaque détail ajouté ou corrigé se retrouve ici, signé."
      },
      "admittedAt": {
        "type": "string",
        "description": "Horodatages ISO 8601 : admission et dernière évolution."
      },
      "updatedAt": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "mid",
      "reference",
      "status",
      "samples",
      "admittedAt",
      "updatedAt"
    ]
  },
  "Movement": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "date": {
        "type": "string"
      },
      "type": {
        "$ref": "#/components/schemas/MovementType"
      },
      "item": {
        "type": "string"
      },
      "qty": {
        "type": "number"
      },
      "from": {
        "type": "string"
      },
      "to": {
        "type": "string"
      },
      "by": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "date",
      "type",
      "item",
      "qty",
      "from",
      "to",
      "by"
    ]
  },
  "MovementType": {
    "type": "string",
    "enum": [
      "in",
      "out",
      "transfer"
    ]
  },
  "Notice": {
    "description": "Une alerte adressée — discriminée par `kind`, pour que l'écran sache quoi en faire.",
    "anyOf": [
      {
        "$ref": "#/components/schemas/IncidentNotice"
      },
      {
        "$ref": "#/components/schemas/PasswordResetNotice"
      }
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
  "Ok": {
    "description": "Geste accompli, sans rien d'autre à rendre.",
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean"
      }
    },
    "required": [
      "ok"
    ]
  },
  "OrsecBoard": {
    "description": "Tableau de bord du plan ORSEC : niveau, bilan, moyens engagés, organisation, décisions, permanence.",
    "type": "object",
    "properties": {
      "planLevel": {
        "type": "number"
      },
      "activatedAt": {
        "type": "string"
      },
      "casualties": {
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
          "rescued": {
            "type": "number"
          }
        },
        "required": [
          "dead",
          "injured",
          "missing",
          "rescued"
        ]
      },
      "units": {
        "type": "object",
        "properties": {
          "engaged": {
            "type": "number"
          },
          "available": {
            "type": "number"
          }
        },
        "required": [
          "engaged",
          "available"
        ]
      },
      "personnel": {
        "type": "object",
        "properties": {
          "engaged": {
            "type": "number"
          },
          "available": {
            "type": "number"
          }
        },
        "required": [
          "engaged",
          "available"
        ]
      },
      "vehicles": {
        "type": "object",
        "properties": {
          "engaged": {
            "type": "number"
          },
          "available": {
            "type": "number"
          }
        },
        "required": [
          "engaged",
          "available"
        ]
      },
      "hospitalLoad": {
        "type": "number",
        "description": "Charge hospitalière, en pourcentage."
      },
      "sheltersActive": {
        "type": "number"
      },
      "org": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "role": {
              "type": "string"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "role",
            "name"
          ]
        }
      },
      "decisions": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "time": {
              "type": "string"
            },
            "author": {
              "type": "string"
            },
            "decision": {
              "type": "string"
            }
          },
          "required": [
            "time",
            "author",
            "decision"
          ]
        }
      },
      "duty": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "role": {
              "type": "string"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "role",
            "name"
          ]
        }
      }
    },
    "required": [
      "planLevel",
      "activatedAt",
      "casualties",
      "units",
      "personnel",
      "vehicles",
      "hospitalLoad",
      "sheltersActive",
      "org",
      "decisions",
      "duty"
    ]
  },
  "PasswordResetNotice": {
    "description": "Un compte a oublié son mot de passe : l'administration doit lui régénérer un\ncode provisoire et le lui remettre. Adressée aux seuls administrateurs qui\npeuvent gérer ce compte.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "password_reset_requested"
        ]
      },
      "userId": {
        "type": "string"
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      }
    },
    "required": [
      "kind",
      "userId",
      "matricule",
      "nom",
      "id",
      "at"
    ]
  },
  "PersonRecord": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "unit": {
        "type": "string"
      },
      "fonction": {
        "type": "string"
      },
      "spec": {
        "type": "string"
      },
      "av": {
        "$ref": "#/components/schemas/Availability"
      }
    },
    "required": [
      "id",
      "grade",
      "nom",
      "unit",
      "fonction",
      "spec",
      "av"
    ]
  },
  "PlanRecord": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "type": {
        "type": "string"
      },
      "zone": {
        "type": "string"
      },
      "version": {
        "type": "string"
      },
      "updated": {
        "type": "string"
      },
      "status": {
        "$ref": "#/components/schemas/PlanStatus"
      }
    },
    "required": [
      "id",
      "name",
      "type",
      "zone",
      "version",
      "updated",
      "status"
    ]
  },
  "PlanStatus": {
    "type": "string",
    "enum": [
      "active",
      "draft",
      "expired",
      "review"
    ]
  },
  "Presence": {
    "description": "Les comptes actuellement connectés, un par compte quel que soit le nombre d'onglets.",
    "type": "object",
    "properties": {
      "online": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PresenceUser"
        }
      }
    },
    "required": [
      "online"
    ]
  },
  "PresenceUser": {
    "description": "Un compte en ligne : son flux temps réel est ouvert.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "sessions": {
        "type": "number",
        "description": "Nombre de flux ouverts — un même compte peut avoir deux onglets."
      },
      "since": {
        "type": "string"
      }
    },
    "required": [
      "matricule",
      "role",
      "sessions",
      "since"
    ]
  },
  "Province": {
    "description": "Province du référentiel, avec sa position sur la silhouette du tableau de bord.",
    "type": "object",
    "properties": {
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "v": {
        "type": "string"
      },
      "region": {
        "type": "string"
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
      "x",
      "y",
      "v",
      "region",
      "ll"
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
  "RecordChange": {
    "description": "Une modification d'un dossier mortuaire : signée, datée, champ par champ.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les champs touchés, dans l'ordre de la saisie."
      },
      "before": {
        "type": "object",
        "properties": {},
        "additionalProperties": {},
        "description": "Valeurs avant et après, pour ces seuls champs (absent = non renseigné)."
      },
      "after": {
        "type": "object",
        "properties": {},
        "additionalProperties": {}
      }
    },
    "required": [
      "at",
      "by",
      "fields",
      "before",
      "after"
    ]
  },
  "Reference": {
    "description": "Données de référence (`GET /reference`) : provinces, villes, itinéraires animés.",
    "type": "object",
    "properties": {
      "provinces": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Province"
        }
      },
      "cities": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CityDef"
        }
      },
      "vehRoutes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VehRoute"
        }
      }
    },
    "required": [
      "provinces",
      "cities",
      "vehRoutes"
    ]
  },
  "Report": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "title": {
        "type": "string"
      },
      "incident": {
        "type": "string"
      },
      "period": {
        "type": "string"
      },
      "author": {
        "type": "string"
      },
      "status": {
        "$ref": "#/components/schemas/ReportStatus"
      },
      "published": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "title",
      "incident",
      "period",
      "author",
      "status",
      "published"
    ]
  },
  "ReportStatus": {
    "type": "string",
    "enum": [
      "draft",
      "published"
    ]
  },
  "Responsible": {
    "description": "Qui tient quoi : le titulaire d'une entité affectée (hôpital, unité, abri,\nmorgue, parc) ou d'un poste déployé sur un incident (`kind: \"incident\"`,\n`entityId` = identifiant de l'incident). Sert la fiche d'une entité et la\ncarte, qui montrent le titulaire et son état de connexion — l'état, lui,\nvient du flux de présence, jamais d'ici.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "equipment",
          "hospital",
          "incident",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "entityId": {
        "type": "string"
      },
      "role": {
        "type": "string",
        "enum": [
          "admin",
          "bluecell",
          "greencell",
          "opcom",
          "orangecell",
          "place_arme",
          "resp_equipment",
          "resp_hospital",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
          "tacom",
          "wali"
        ]
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "entityId",
      "role",
      "matricule",
      "nom"
    ]
  },
  "RiskDataSource": {
    "description": "Source de données utilisée (auditabilité / non-invention).",
    "type": "string",
    "enum": [
      "dashstats.casualties",
      "dashstats.evolution",
      "dashstats.severity",
      "dashstats.status",
      "geo.concentration",
      "geo.corridor",
      "hospitals.rea",
      "hospitals.saturation",
      "incidents.actifs",
      "incidents.historiques.24h",
      "movements.flux",
      "seismic.events",
      "units.deploiement",
      "units.readiness",
      "weather.current",
      "weather.forecast"
    ]
  },
  "RiskEnvelope": {
    "description": "Enveloppe de réponse : les métriques rendent le gain VISIBLE (démo F-04).",
    "type": "object",
    "properties": {
      "computedAt": {
        "type": "string",
        "description": "Horodatage du calcul (ISO 8601)."
      },
      "computeMs": {
        "type": "number",
        "description": "Durée du calcul serveur, en millisecondes."
      },
      "cached": {
        "type": "boolean",
        "description": "true si la réponse vient du mémo (aucun recalcul)."
      },
      "predictions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RiskPrediction"
        }
      }
    },
    "required": [
      "computedAt",
      "computeMs",
      "cached",
      "predictions"
    ]
  },
  "RiskFactor": {
    "description": "Facteur explicatif associé à un score (toujours fondé sur des données ARGOS).",
    "type": "object",
    "properties": {
      "label": {
        "type": "string",
        "description": "Libellé factuel affiché à l'utilisateur."
      },
      "weight": {
        "type": "number",
        "description": "Contribution relative 0..1 au score final."
      },
      "sources": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RiskDataSource"
        },
        "description": "Sources utilisées pour ce facteur."
      },
      "rawValue": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "number"
          }
        ],
        "description": "Valeur brute observée (ex: occPct=0.96) pour traçabilité."
      }
    },
    "required": [
      "label",
      "weight",
      "sources"
    ]
  },
  "RiskHorizon": {
    "description": "Fenêtre temporelle associée à la prédiction.",
    "type": "string",
    "enum": [
      "24h",
      "2h",
      "48h",
      "6h"
    ]
  },
  "RiskLevel": {
    "type": "string",
    "enum": [
      "critique",
      "eleve",
      "faible",
      "modere"
    ]
  },
  "RiskPrediction": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "ID déterministe (ex: `zone:rabat:24h`) pour déduplication."
      },
      "label": {
        "type": "string",
        "description": "Nom affiché (zone, établissement, corridor opérationnel)."
      },
      "kind": {
        "type": "string",
        "enum": [
          "corridor",
          "hopital",
          "incident.courant",
          "zone"
        ],
        "description": "Type d'entité prédite (catégorie technique d'objet lié)."
      },
      "riskType": {
        "type": "string",
        "description": "Type de risque opérationnel HUMAN-READABLE : Inondation, Incendie,\nSaturation hospitalière, Aggravation séisme, Glissement de terrain,\nÉvacuation massives, Affaissement, Tempête, Accident routier massif, etc."
      },
      "zoneLabel": {
        "type": "string",
        "description": "Libellé ZONE CONCERNÉE affiché en clair (ville, province, région,\ncorridor géographique, établissement)."
      },
      "locationLabel": {
        "type": "string",
        "description": "Localisation géographique en clair (si plus détaillé que zoneLabel,\nex: \"Al Haouz · Commune d'Asni · route RN9\"). Peut être identique à zoneLabel."
      },
      "trend": {
        "$ref": "#/components/schemas/RiskTrend"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Coordonnées [lng, lat] optionnelles pour flyTo carte."
      },
      "level": {
        "$ref": "#/components/schemas/RiskLevel"
      },
      "score": {
        "type": "number",
        "description": "Score ARGOS 0..100, 100 = dégradation certaine."
      },
      "probability": {
        "type": "number",
        "description": "Probabilité estimée 0..1 (toujours factuelle, jamais inventée)."
      },
      "horizon": {
        "$ref": "#/components/schemas/RiskHorizon"
      },
      "factors": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RiskFactor"
        },
        "description": "Facteurs qui ont construit le score (transparence)."
      },
      "linkedIncidentIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Incidents liés (dégradation possible)."
      },
      "linkedHospitalIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Établissements liés (saturation)."
      },
      "linkedUnitIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Unités liées (readiness insuffisante)."
      },
      "computedAt": {
        "type": "number",
        "description": "Timestamp calcul (nouveau calcul = nouvel id suffixé)."
      },
      "validatedByHuman": {
        "type": "boolean",
        "description": "Validation humaine (obligatoire)."
      },
      "validatedBy": {
        "type": "string",
        "description": "Validateur (optionnel : nom ou ID)."
      },
      "dismissed": {
        "type": "boolean",
        "description": "Ignoré / écarté par un opérateur (n'apparait plus en vue principale)."
      },
      "origin": {
        "type": "string",
        "enum": [
          "ai_model",
          "deterministic"
        ],
        "description": "Origine du calcul : moteur déterministe pondéré OU inférence modèle IA LLM local."
      },
      "aiModelName": {
        "type": "string",
        "description": "Modèle IA ayant généré la prédiction (si origin=ai_model)."
      },
      "aiGeneratedAt": {
        "type": "number",
        "description": "Timestamp de l'inférence IA (différent de computedAt si fallback)."
      }
    },
    "required": [
      "id",
      "label",
      "kind",
      "riskType",
      "zoneLabel",
      "trend",
      "level",
      "score",
      "probability",
      "horizon",
      "factors",
      "computedAt"
    ]
  },
  "RiskTrend": {
    "description": "Une prédiction de risque (résultat du moteur déterministe ou IA LLM).",
    "type": "string",
    "enum": [
      "aggravation",
      "amelioration",
      "stable"
    ]
  },
  "RoleFeatures": {
    "description": "Fonctions activées, par rôle puis par fonction.",
    "type": "object",
    "properties": {
      "superadmin": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "admin": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "strategic": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "place_arme": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "wali": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "opcom": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "tacom": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "bluecell": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "greencell": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "orangecell": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "resp_hospital": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "resp_shelter": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "resp_morgue": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "resp_unit": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      },
      "resp_equipment": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "boolean"
        }
      }
    },
    "required": [
      "superadmin",
      "admin",
      "strategic",
      "place_arme",
      "wali",
      "opcom",
      "tacom",
      "bluecell",
      "greencell",
      "orangecell",
      "resp_hospital",
      "resp_shelter",
      "resp_morgue",
      "resp_unit",
      "resp_equipment"
    ]
  },
  "SeismicAlertConfig": {
    "description": "Configuration des alertes sismiques : seuils national et mondial, autorités notifiées.",
    "type": "object",
    "properties": {
      "maMinMag": {
        "type": "number",
        "description": "Magnitude minimale d'un séisme NATIONAL déclenchant SMS + e-mail."
      },
      "globalMinMag": {
        "type": "number",
        "description": "Magnitude minimale d'un séisme MONDIAL pour la notification dans l'app."
      },
      "contacts": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AuthorityContact"
        },
        "description": "Autorités notifiées (SMS + e-mail) pour les séismes nationaux."
      }
    },
    "required": [
      "maMinMag",
      "globalMinMag",
      "contacts"
    ]
  },
  "SeismicEvent": {
    "description": "Séisme normalisé (indépendant du format EMSC).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "time": {
        "type": "string",
        "description": "ISO 8601 (heure d'origine du séisme)."
      },
      "mag": {
        "type": "number",
        "description": "Magnitude."
      },
      "magType": {
        "type": "string",
        "description": "Type de magnitude (mb, ml, mw…)."
      },
      "depth": {
        "type": "number",
        "description": "Profondeur en km."
      },
      "region": {
        "type": "string",
        "description": "Région / lieu (Flynn region EMSC)."
      },
      "lat": {
        "type": "number"
      },
      "lon": {
        "type": "number"
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "[lng, lat] — cohérent avec le reste du domaine."
      },
      "evtype": {
        "type": "string",
        "description": "Type d'événement (earthquake, quarry blast…)."
      },
      "agency": {
        "type": "string",
        "description": "Agence / réseau d'origine (auth EMSC)."
      },
      "lastUpdate": {
        "type": "string",
        "description": "Dernière mise à jour de la solution (ISO 8601)."
      },
      "sourceId": {
        "type": "string",
        "description": "Identifiant source (source_id EMSC), pour le lien de détail."
      }
    },
    "required": [
      "id",
      "time",
      "mag",
      "magType",
      "depth",
      "region",
      "lat",
      "lon",
      "ll",
      "evtype",
      "agency",
      "lastUpdate",
      "sourceId"
    ]
  },
  "SeismicNotification": {
    "description": "Trace d'un envoi aux autorités (historique consultable dans les Paramètres).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "quakeId": {
        "type": "string"
      },
      "mag": {
        "type": "number"
      },
      "region": {
        "type": "string"
      },
      "quakeTime": {
        "type": "string",
        "description": "Heure d'origine du séisme (ISO)."
      },
      "sentAt": {
        "type": "string",
        "description": "Heure de l'envoi (ISO)."
      },
      "contacts": {
        "type": "number",
        "description": "Nombre d'autorités notifiées."
      },
      "channels": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "email",
            "sms"
          ]
        }
      },
      "deliveries": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "channel": {
              "type": "string",
              "enum": [
                "email",
                "sms"
              ]
            },
            "to": {
              "type": "string"
            },
            "via": {
              "type": "string"
            },
            "ok": {
              "type": "boolean"
            },
            "detail": {
              "type": "string"
            }
          },
          "required": [
            "channel",
            "to",
            "via",
            "ok"
          ]
        },
        "description": "Ce qui est RÉELLEMENT parti, par destinataire et par canal. `via: \"log\"`\nsignifie « simulé, rien n'est parti » : l'historique ne laisse jamais croire\nà un envoi qui n'a pas eu lieu."
      }
    },
    "required": [
      "id",
      "quakeId",
      "mag",
      "region",
      "quakeTime",
      "sentAt",
      "contacts",
      "channels"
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
  "SignalApplied": {
    "description": "Effet d'un signal de conversation directe (accusé, frappe) : `false` quand\nle canal n'est pas une conversation directe, ou que rien n'a changé.",
    "type": "object",
    "properties": {
      "applied": {
        "type": "boolean"
      }
    },
    "required": [
      "applied"
    ]
  },
  "Sitrep": {
    "description": "Compte rendu de situation d'une entité. Trois champs saisis, le reste\nphotographié : un compte rendu long n'est pas rendu.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "number": {
        "type": "number",
        "description": "Numéro d'ordre — un compte rendu publié est immuable et numéroté."
      },
      "entityKind": {
        "type": "string",
        "enum": [
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "entityId": {
        "type": "string"
      },
      "state": {
        "type": "string",
        "enum": [
          "nominal",
          "overwhelmed",
          "strained"
        ],
        "description": "État général en un mot : nominal, tendu, débordé."
      },
      "needs": {
        "type": "string",
        "description": "Besoins exprimés en clair."
      },
      "nextPoint": {
        "type": "string",
        "description": "Prochain point attendu / action en cours."
      },
      "snapshot": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        },
        "description": "Photographie automatique des chiffres de l'entité au moment du rendu."
      },
      "author": {
        "type": "string"
      },
      "publishedAt": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "number",
      "entityKind",
      "entityId",
      "state",
      "author",
      "publishedAt"
    ]
  },
  "SitrepList": {
    "description": "Comptes rendus, du plus récent au plus ancien, et la cadence attendue.",
    "type": "object",
    "properties": {
      "sitreps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Sitrep"
        }
      },
      "cadenceMin": {
        "type": "number",
        "description": "Cadence attendue en minutes, dérivée du niveau d'alerte national."
      }
    },
    "required": [
      "sitreps",
      "cadenceMin"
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
  "SubIncidentCatalog": {
    "description": "Catalogue des sous-types et, pour chaque type principal, ceux qu'il propose.",
    "type": "object",
    "properties": {
      "types": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SubIncidentTypeDef"
        }
      },
      "byParent": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      }
    },
    "required": [
      "types",
      "byParent"
    ]
  },
  "SubIncidentTypeDef": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "labels": {
        "type": "object",
        "properties": {
          "fr": {
            "type": "string"
          },
          "ar": {
            "type": "string"
          },
          "en": {
            "type": "string"
          }
        },
        "required": [
          "fr",
          "ar",
          "en"
        ]
      }
    },
    "required": [
      "id",
      "labels"
    ]
  },
  "TempCode": {
    "description": "Code provisoire d'un compte : `null` une fois le mot de passe choisi.",
    "type": "object",
    "properties": {
      "tempPassword": {
        "type": "string",
        "nullable": true
      }
    },
    "required": [
      "tempPassword"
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
  "TriageColor": {
    "type": "string",
    "enum": [
      "black",
      "green",
      "red",
      "yellow"
    ]
  },
  "TriageFlow": {
    "description": "Flux de victimes du triage : sur site, en évacuation, admises à l'hôpital.",
    "type": "object",
    "properties": {
      "site": {
        "type": "number"
      },
      "evac": {
        "type": "number"
      },
      "hospital": {
        "type": "number"
      }
    },
    "required": [
      "site",
      "evac",
      "hospital"
    ]
  },
  "TriageZone": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "red": {
        "type": "number"
      },
      "yellow": {
        "type": "number"
      },
      "green": {
        "type": "number"
      },
      "black": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "name",
      "red",
      "yellow",
      "green",
      "black"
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
  },
  "VehRoute": {
    "description": "Itinéraire animé sur la carte (convoi, rotation d'hélicoptère).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "kind": {
        "type": "string"
      },
      "speed": {
        "type": "number",
        "description": "Unités de progression par seconde."
      },
      "route": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "minItems": 2,
          "maxItems": 2
        }
      }
    },
    "required": [
      "id",
      "label",
      "kind",
      "speed",
      "route"
    ]
  },
  "Victim": {
    "type": "object",
    "properties": {
      "tag": {
        "type": "string"
      },
      "color": {
        "$ref": "#/components/schemas/TriageColor"
      },
      "zone": {
        "type": "string"
      },
      "time": {
        "type": "string"
      },
      "destination": {
        "type": "string"
      }
    },
    "required": [
      "tag",
      "color",
      "zone",
      "time",
      "destination"
    ]
  },
  "VoiceMember": {
    "description": "Participant d'un salon vocal.",
    "type": "object",
    "properties": {
      "n": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "av": {
        "type": "string"
      },
      "speaking": {
        "type": "boolean"
      }
    },
    "required": [
      "n",
      "initials",
      "av",
      "speaking"
    ]
  },
  "WeatherCity": {
    "description": "Ville de référence proposée pour la météo (préfectures, grandes villes).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "lat": {
        "type": "number"
      },
      "lon": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "nom",
      "lat",
      "lon"
    ]
  },
  "WeatherDay": {
    "type": "object",
    "properties": {
      "date": {
        "type": "string"
      },
      "code": {
        "type": "number"
      },
      "tmax": {
        "type": "number"
      },
      "tmin": {
        "type": "number"
      },
      "precip": {
        "type": "number"
      },
      "precipProb": {
        "type": "number",
        "description": "Probabilité de précipitations max (%)."
      },
      "feelMax": {
        "type": "number",
        "description": "Ressenti max / min."
      },
      "feelMin": {
        "type": "number"
      },
      "windMax": {
        "type": "number",
        "description": "Vent max & rafales max (km/h)."
      },
      "gustMax": {
        "type": "number"
      },
      "uvMax": {
        "type": "number",
        "description": "Indice UV max."
      },
      "sunrise": {
        "type": "string",
        "description": "Lever / coucher du soleil (ISO 8601 local)."
      },
      "sunset": {
        "type": "string"
      }
    },
    "required": [
      "date",
      "code",
      "tmax",
      "tmin",
      "precip",
      "precipProb",
      "feelMax",
      "feelMin",
      "windMax",
      "gustMax",
      "uvMax",
      "sunrise",
      "sunset"
    ]
  },
  "WeatherForecast": {
    "description": "Prévisions d'un point : conditions actuelles et 7 jours.",
    "type": "object",
    "properties": {
      "lat": {
        "type": "number"
      },
      "lon": {
        "type": "number"
      },
      "current": {
        "$ref": "#/components/schemas/WeatherNow"
      },
      "daily": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/WeatherDay"
        }
      }
    },
    "required": [
      "lat",
      "lon",
      "current",
      "daily"
    ]
  },
  "WeatherForecastAnswer": {
    "description": "Réponse de `GET /weather/forecast` : les prévisions, ou rien quand\nOpen-Meteo est injoignable et qu'aucun cache n'existe pour ce point (le\ncorps de la réponse est alors vide).",
    "allOf": [
      {
        "$ref": "#/components/schemas/WeatherForecast"
      }
    ],
    "nullable": true
  },
  "WeatherGridPointSeries": {
    "description": "Série horaire d'un point de la grille météo (carte animée).",
    "type": "object",
    "properties": {
      "lat": {
        "type": "number"
      },
      "lon": {
        "type": "number"
      },
      "temp": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "wind": {
        "type": "array",
        "items": {
          "type": "number"
        }
      },
      "windDir": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "description": "Direction d'où vient le vent (degrés), par heure."
      },
      "precipProb": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "description": "Probabilité de précipitations (%), par heure."
      }
    },
    "required": [
      "lat",
      "lon",
      "temp",
      "wind",
      "windDir",
      "precipProb"
    ]
  },
  "WeatherGridSeries": {
    "description": "Grille météo animée : heures de prévision partagées + points (row-major).",
    "type": "object",
    "properties": {
      "times": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/WeatherGridPointSeries"
        }
      }
    },
    "required": [
      "times",
      "points"
    ]
  },
  "WeatherNow": {
    "type": "object",
    "properties": {
      "temp": {
        "type": "number"
      },
      "feels": {
        "type": "number",
        "description": "Température ressentie."
      },
      "humidity": {
        "type": "number"
      },
      "wind": {
        "type": "number"
      },
      "gust": {
        "type": "number",
        "description": "Rafales de vent (km/h)."
      },
      "windDir": {
        "type": "number",
        "description": "Direction du vent (degrés)."
      },
      "precip": {
        "type": "number"
      },
      "pressure": {
        "type": "number",
        "description": "Pression de surface (hPa)."
      },
      "cloud": {
        "type": "number",
        "description": "Couverture nuageuse (%)."
      },
      "code": {
        "type": "number"
      }
    },
    "required": [
      "temp",
      "feels",
      "humidity",
      "wind",
      "gust",
      "windDir",
      "precip",
      "pressure",
      "cloud",
      "code"
    ]
  },
  "WoPriority": {
    "type": "string",
    "enum": [
      "high",
      "low",
      "medium",
      "urgent"
    ]
  },
  "WoStatus": {
    "type": "string",
    "enum": [
      "approved",
      "assigned",
      "done",
      "inprogress",
      "requested",
      "verified"
    ]
  },
  "WorkOrder": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "subject": {
        "type": "string"
      },
      "unit": {
        "type": "string"
      },
      "assignee": {
        "type": "string"
      },
      "priority": {
        "$ref": "#/components/schemas/WoPriority"
      },
      "status": {
        "$ref": "#/components/schemas/WoStatus"
      },
      "sla": {
        "type": "string"
      },
      "created": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "subject",
      "unit",
      "assignee",
      "priority",
      "status",
      "sla",
      "created"
    ]
  }
};
