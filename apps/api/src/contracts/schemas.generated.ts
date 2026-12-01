// FICHIER GÉNÉRÉ — ne pas modifier à la main.
// Source : src/contracts/index.ts · régénérer : npm run contract:schemas

export const CONTRACT_SCHEMAS: Record<string, object> = {
  "AccessToken": {
    "description": "Jeton de session signé par l'API (comptes gérés, mode dev).",
    "type": "object",
    "properties": {
      "access_token": {
        "type": "string"
      },
      "token_type": {
        "type": "string",
        "enum": [
          "Bearer"
        ]
      },
      "expires_in": {
        "type": "number",
        "description": "Durée de validité du jeton, en secondes."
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
        ],
        "description": "Rôle actif porté par le jeton."
      }
    },
    "required": [
      "access_token",
      "token_type",
      "expires_in",
      "role"
    ]
  },
  "Assignments": {
    "description": "Entités affectées à un compte, une par nature au plus.\nExemple : `{ hospital: \"H4\", unit: \"U2\" }` pour un compte cumulant deux\nresponsabilités.\n\nDEUX RATTACHEMENTS NON-ENTITÉ (lot V-1) s'y ajoutent, parce que tous les\nrôles ne répondent pas d'une entité :\n\n • `region`   — le wali ET le commandant de place d'armes répondent d'un\n                TERRITOIRE, pas d'un établissement. La place d'armes était\n                rattachée à une ville avec un rayon de 40 km ; l'état-major a\n                tranché pour la région, comme le wali — un seul rattachement,\n                un seul titulaire par région, et une visibilité qui suit le\n                découpage administratif plutôt qu'un cercle sur la carte ;\n • `incident` — la conduite déployée (OPCOM, TACOM, cellules) répond d'UNE\n                OPÉRATION. Un seul incident à la fois : réaffecter remplace.\n\nIls vivent ici et non dans une table à part parce qu'ils répondent à la même\nquestion que les autres — « de quoi ce compte répond-il ? » — et qu'ils sont\nrésolus par le même chemin (`resolveScope`), à chaque requête.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "morgue": {
            "type": "string"
          },
          "equipment": {
            "type": "string"
          },
          "hospital": {
            "type": "string"
          },
          "unit": {
            "type": "string"
          },
          "shelter": {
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
  "AuditEntry": {
    "description": "Entrée du journal d'audit, chaînée à la précédente par son hash.",
    "type": "object",
    "properties": {
      "seq": {
        "type": "number",
        "description": "Rang dans la chaîne (à partir de 1)."
      },
      "ts": {
        "type": "string",
        "description": "Horodatage (ISO 8601)."
      },
      "actor": {
        "type": "string",
        "description": "Compte auteur du geste."
      },
      "role": {
        "type": "string",
        "description": "Rôle actif de l'auteur."
      },
      "method": {
        "type": "string",
        "description": "Méthode HTTP du geste."
      },
      "path": {
        "type": "string",
        "description": "Route appelée."
      },
      "status": {
        "type": "number",
        "description": "Code de statut HTTP de la réponse."
      },
      "prevHash": {
        "type": "string",
        "description": "Hash de l'entrée précédente (zéros pour la première)."
      },
      "hash": {
        "type": "string",
        "description": "Hash SHA-256 de cette entrée."
      },
      "meta": {
        "type": "object",
        "properties": {},
        "additionalProperties": {},
        "description": "Détails libres posés par la route (ce qui a été demandé, ce qui a changé)."
      }
    },
    "required": [
      "seq",
      "ts",
      "actor",
      "role",
      "method",
      "path",
      "prevHash",
      "hash"
    ]
  },
  "AuditVerification": {
    "description": "Résultat de la vérification de la chaîne d'audit.",
    "type": "object",
    "properties": {
      "valid": {
        "type": "boolean",
        "description": "La chaîne est intacte."
      },
      "count": {
        "type": "number",
        "description": "Nombre d'entrées vérifiées."
      },
      "brokenAt": {
        "type": "number",
        "description": "Rang (`seq`) de la première entrée dont le chaînage est rompu."
      }
    },
    "required": [
      "valid",
      "count"
    ]
  },
  "AuthUser": {
    "description": "Identité authentifiée résolue depuis le jeton (claims Keycloak ou dev).",
    "type": "object",
    "properties": {
      "sub": {
        "type": "string",
        "description": "Sujet du jeton."
      },
      "username": {
        "type": "string",
        "description": "Identifiant de connexion (matricule)."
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
        ],
        "description": "Rôle actif porté par le jeton."
      },
      "permissions": {
        "anyOf": [
          {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/PermissionName"
            }
          },
          {
            "type": "string",
            "enum": [
              "*"
            ]
          }
        ],
        "description": "Permissions effectives, résolues côté serveur depuis le rôle (RBAC)."
      },
      "scope": {
        "$ref": "#/components/schemas/Assignments"
      }
    },
    "required": [
      "sub",
      "username",
      "role",
      "permissions"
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
  "Channel": {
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
  "DbDriver": {
    "type": "string",
    "enum": [
      "memory",
      "postgres"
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
  "FeatureFlags": {
    "description": "Matrice des feature flags : module → activé globalement.",
    "type": "object",
    "properties": {},
    "additionalProperties": {
      "type": "boolean"
    }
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
  "HealthStatus": {
    "description": "Sonde de vivacité de l'API.",
    "type": "object",
    "properties": {
      "status": {
        "type": "string",
        "enum": [
          "ok"
        ]
      },
      "service": {
        "type": "string"
      },
      "ts": {
        "type": "string",
        "description": "Heure du serveur (ISO 8601)."
      },
      "uptime": {
        "type": "number",
        "description": "Temps écoulé depuis le démarrage, en secondes."
      },
      "persistence": {
        "$ref": "#/components/schemas/PersistenceReport"
      }
    },
    "required": [
      "status",
      "service",
      "ts",
      "uptime",
      "persistence"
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
  "LoginSession": {
    "description": "Connexion d'un compte géré : le jeton, l'identité et l'état du cycle de vie.",
    "type": "object",
    "properties": {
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
        },
        "description": "Tous les rôles du compte ; le rôle actif est le premier."
      },
      "assignments": {
        "$ref": "#/components/schemas/Assignments"
      },
      "nom": {
        "type": "string",
        "description": "Nom affiché (« Prénom Nom »)."
      },
      "matricule": {
        "type": "string"
      },
      "photo": {
        "type": "string"
      },
      "mustChangePassword": {
        "type": "boolean",
        "description": "1er login : le mot de passe reste à poser."
      },
      "mustChooseRole": {
        "type": "boolean",
        "description": "Compte multi-rôles : le rôle de la session reste à choisir."
      },
      "access_token": {
        "type": "string"
      },
      "token_type": {
        "type": "string",
        "enum": [
          "Bearer"
        ]
      },
      "expires_in": {
        "type": "number",
        "description": "Durée de validité du jeton, en secondes."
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
        ],
        "description": "Rôle actif porté par le jeton."
      }
    },
    "required": [
      "roles",
      "nom",
      "matricule",
      "mustChangePassword",
      "mustChooseRole",
      "access_token",
      "token_type",
      "expires_in",
      "role"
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
  "OwnProfile": {
    "description": "Profil du compte courant (identité + photo, pour la page profil).",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string",
        "description": "Nom affiché (« Prénom Nom »)."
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
      "photo": {
        "type": "string"
      }
    },
    "required": [
      "matricule",
      "nom",
      "roles"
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
  "PermissionName": {
    "description": "Une permission (`fonctionnalité:action`).",
    "type": "string",
    "enum": [
      "analytics:archive",
      "analytics:create",
      "analytics:delete",
      "analytics:update",
      "analytics:view",
      "assistant:archive",
      "assistant:create",
      "assistant:delete",
      "assistant:update",
      "assistant:view",
      "audit:archive",
      "audit:create",
      "audit:delete",
      "audit:update",
      "audit:view",
      "aviation:archive",
      "aviation:create",
      "aviation:delete",
      "aviation:update",
      "aviation:view",
      "comms:archive",
      "comms:create",
      "comms:delete",
      "comms:update",
      "comms:view",
      "comms_admin:archive",
      "comms_admin:create",
      "comms_admin:delete",
      "comms_admin:update",
      "comms_admin:view",
      "damage:archive",
      "damage:create",
      "damage:delete",
      "damage:update",
      "damage:view",
      "dash_hospital:archive",
      "dash_hospital:create",
      "dash_hospital:delete",
      "dash_hospital:update",
      "dash_hospital:view",
      "dash_incident:archive",
      "dash_incident:create",
      "dash_incident:delete",
      "dash_incident:update",
      "dash_incident:view",
      "dash_morgue:archive",
      "dash_morgue:create",
      "dash_morgue:delete",
      "dash_morgue:update",
      "dash_morgue:view",
      "dash_shelter:archive",
      "dash_shelter:create",
      "dash_shelter:delete",
      "dash_shelter:update",
      "dash_shelter:view",
      "dash_unit:archive",
      "dash_unit:create",
      "dash_unit:delete",
      "dash_unit:update",
      "dash_unit:view",
      "dashboard:archive",
      "dashboard:create",
      "dashboard:delete",
      "dashboard:update",
      "dashboard:view",
      "dispatch:archive",
      "dispatch:create",
      "dispatch:delete",
      "dispatch:update",
      "dispatch:view",
      "equipment:archive",
      "equipment:create",
      "equipment:delete",
      "equipment:update",
      "equipment:view",
      "hospinet:archive",
      "hospinet:create",
      "hospinet:delete",
      "hospinet:update",
      "hospinet:view",
      "ics:archive",
      "ics:create",
      "ics:delete",
      "ics:update",
      "ics:view",
      "incidents:archive",
      "incidents:create",
      "incidents:delete",
      "incidents:update",
      "incidents:view",
      "map:archive",
      "map:create",
      "map:delete",
      "map:update",
      "map:view",
      "map_edit:archive",
      "map_edit:create",
      "map_edit:delete",
      "map_edit:update",
      "map_edit:view",
      "missions:archive",
      "missions:create",
      "missions:delete",
      "missions:update",
      "missions:view",
      "morgue:archive",
      "morgue:create",
      "morgue:delete",
      "morgue:update",
      "morgue:view",
      "nrbc:archive",
      "nrbc:create",
      "nrbc:delete",
      "nrbc:update",
      "nrbc:view",
      "orsec:archive",
      "orsec:create",
      "orsec:delete",
      "orsec:update",
      "orsec:view",
      "personnel:archive",
      "personnel:create",
      "personnel:delete",
      "personnel:update",
      "personnel:view",
      "plans:archive",
      "plans:create",
      "plans:delete",
      "plans:update",
      "plans:view",
      "reports:archive",
      "reports:create",
      "reports:delete",
      "reports:update",
      "reports:view",
      "seismic:archive",
      "seismic:create",
      "seismic:delete",
      "seismic:update",
      "seismic:view",
      "settings:archive",
      "settings:create",
      "settings:delete",
      "settings:update",
      "settings:view",
      "shelters:archive",
      "shelters:create",
      "shelters:delete",
      "shelters:update",
      "shelters:view",
      "subincidents:archive",
      "subincidents:create",
      "subincidents:delete",
      "subincidents:update",
      "subincidents:view",
      "teams:archive",
      "teams:create",
      "teams:delete",
      "teams:update",
      "teams:view",
      "tracking:archive",
      "tracking:create",
      "tracking:delete",
      "tracking:update",
      "tracking:view",
      "triage:archive",
      "triage:create",
      "triage:delete",
      "triage:update",
      "triage:view",
      "units:archive",
      "units:create",
      "units:delete",
      "units:update",
      "units:view",
      "users:archive",
      "users:create",
      "users:delete",
      "users:update",
      "users:view",
      "victims:archive",
      "victims:create",
      "victims:delete",
      "victims:update",
      "victims:view",
      "workorders:archive",
      "workorders:create",
      "workorders:delete",
      "workorders:update",
      "workorders:view"
    ]
  },
  "PersistenceReport": {
    "description": "Ce qui persiste, et où : le pilote de base et le stockage effectif de chaque module.",
    "type": "object",
    "properties": {
      "driver": {
        "$ref": "#/components/schemas/DbDriver"
      },
      "modules": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string",
          "enum": [
            "memory",
            "postgres"
          ]
        },
        "description": "Module → stockage effectif."
      }
    },
    "required": [
      "driver",
      "modules"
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
  "RoleDef": {
    "description": "Un rôle du catalogue : son libellé et les permissions qu'il accorde.",
    "type": "object",
    "properties": {
      "id": {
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
      "label": {
        "type": "string",
        "description": "Libellé français du rôle."
      },
      "permissions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PermissionName"
        },
        "description": "Permissions effectives du rôle (le joker du Super Administrateur est déplié)."
      }
    },
    "required": [
      "id",
      "label",
      "permissions"
    ]
  },
  "RoleFeatureSet": {
    "description": "Fonctions activées pour UN rôle, par fonction.",
    "type": "object",
    "properties": {},
    "additionalProperties": {
      "type": "boolean"
    }
  },
  "RoleFeatures": {
    "description": "Fonctions activées, par rôle puis par fonction.",
    "type": "object",
    "properties": {
      "superadmin": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "admin": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "strategic": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "place_arme": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "wali": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "opcom": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "tacom": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "bluecell": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "greencell": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "orangecell": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_hospital": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_shelter": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_morgue": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_unit": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_equipment": {
        "$ref": "#/components/schemas/RoleFeatureSet"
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
  "UpdatedProfile": {
    "description": "Ce que rend la mise à jour de son propre profil : le nom enregistré et la photo.",
    "type": "object",
    "properties": {
      "nom": {
        "type": "string"
      },
      "photo": {
        "type": "string"
      }
    },
    "required": [
      "nom"
    ]
  },
  "UserDeleted": {
    "description": "Suppression d'un compte : un simple accusé, sans l'identifiant.",
    "type": "object",
    "properties": {
      "deleted": {
        "type": "boolean"
      }
    },
    "required": [
      "deleted"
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
  }
};
