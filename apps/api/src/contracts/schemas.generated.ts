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
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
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
  "AftershockOdds": {
    "description": "La probabilité d'au moins une réplique de cette magnitude, à partir de maintenant.",
    "type": "object",
    "properties": {
      "mag": {
        "type": "number",
        "description": "Magnitude atteinte ou dépassée."
      },
      "day": {
        "type": "number",
        "description": "Probabilités de 0 à 1, sur un jour, sept jours et trente jours."
      },
      "week": {
        "type": "number"
      },
      "month": {
        "type": "number"
      }
    },
    "required": [
      "mag",
      "day",
      "week",
      "month"
    ]
  },
  "AiAnswerStats": {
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
      },
      "high": {
        "type": "number"
      },
      "medium": {
        "type": "number"
      },
      "low": {
        "type": "number"
      },
      "dead": {
        "type": "number"
      },
      "injured": {
        "type": "number"
      },
      "infected": {
        "type": "number"
      },
      "contaminated": {
        "type": "number"
      },
      "missing": {
        "type": "number"
      },
      "unitsReady": {
        "type": "number"
      },
      "unitsDeployed": {
        "type": "number"
      },
      "avgReadiness": {
        "type": "number"
      },
      "totalHospitals": {
        "type": "number"
      },
      "totalLits": {
        "type": "number"
      },
      "litsDisponibles": {
        "type": "number"
      },
      "occMoyennePct": {
        "type": "number"
      },
      "totalRea": {
        "type": "number"
      },
      "reaDisponibles": {
        "type": "number"
      },
      "etablissementsSousTension": {
        "type": "number"
      },
      "etablissementsNonRenseignes": {
        "type": "number",
        "description": "Établissements qui n'ont pas déclaré leur occupation (hors des lits disponibles et des moyennes)."
      },
      "items": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiAnswerStatsItem"
        }
      }
    }
  },
  "AiAnswerStatsItem": {
    "type": "object",
    "properties": {
      "label": {
        "type": "string"
      },
      "value": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "number"
          }
        ]
      },
      "level": {
        "type": "number"
      },
      "key": {
        "type": "string"
      }
    },
    "required": [
      "label",
      "value",
      "level"
    ]
  },
  "AiCrossBlock": {
    "type": "object",
    "properties": {
      "incident": {
        "allOf": [
          {
            "$ref": "#/components/schemas/AiIncidentRow"
          },
          {
            "type": "object",
            "properties": {
              "lieu": {
                "type": "string"
              },
              "coords": {
                "type": "array",
                "items": {
                  "type": "number"
                },
                "minItems": 2,
                "maxItems": 2
              }
            }
          }
        ]
      },
      "recommendedUnits": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiCrossUnitRec"
        }
      },
      "hospitals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiHospitalRow"
        }
      },
      "unitEquipment": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiCrossUnitEquip"
        }
      },
      "quakes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SeismicEvent"
        }
      },
      "mapFocus": {
        "type": "object",
        "properties": {
          "ll": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "minItems": 2,
            "maxItems": 2
          },
          "zoom": {
            "type": "number"
          },
          "label": {
            "type": "string"
          },
          "incidentId": {
            "type": "string",
            "description": "si c'est un incident précis : son ID (on appelle focusIncident)"
          }
        },
        "required": [
          "ll",
          "zoom"
        ]
      },
      "temporal": {
        "type": "object",
        "properties": {
          "today": {
            "type": "object",
            "properties": {
              "count": {
                "type": "number"
              },
              "severity": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "number"
                }
              },
              "ids": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "count",
              "severity",
              "ids"
            ]
          },
          "last24h": {
            "type": "object",
            "properties": {
              "count": {
                "type": "number"
              },
              "severity": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "number"
                }
              },
              "ids": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "count",
              "severity",
              "ids"
            ]
          },
          "yesterday": {
            "type": "object",
            "properties": {
              "count": {
                "type": "number"
              },
              "severity": {
                "type": "object",
                "properties": {},
                "additionalProperties": {
                  "type": "number"
                }
              },
              "ids": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            "required": [
              "count",
              "severity",
              "ids"
            ]
          },
          "trend": {
            "type": "string",
            "enum": [
              "decreasing",
              "increasing",
              "stable"
            ]
          },
          "deltaPct": {
            "type": "number"
          },
          "peakHour": {
            "type": "string"
          },
          "unusual": {
            "type": "boolean"
          }
        },
        "required": [
          "today",
          "last24h"
        ]
      },
      "zones": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "nom": {
              "type": "string"
            },
            "count": {
              "type": "number"
            },
            "severity": {
              "type": "string",
              "enum": [
                "critique",
                "faible",
                "moyen",
                "élevé"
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
            "ids": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "nom",
            "count",
            "severity",
            "ids"
          ]
        }
      }
    }
  },
  "AiCrossUnitEquip": {
    "type": "object",
    "properties": {
      "unitName": {
        "type": "string"
      },
      "equipment": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "desig": {
              "type": "string"
            },
            "stock": {
              "type": "number"
            },
            "cond": {
              "type": "string"
            }
          },
          "required": [
            "desig",
            "stock",
            "cond"
          ]
        }
      }
    },
    "required": [
      "unitName",
      "equipment"
    ]
  },
  "AiCrossUnitRec": {
    "type": "object",
    "properties": {
      "unit": {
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
          "type": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "nom",
          "ville"
        ]
      },
      "score": {
        "type": "number"
      },
      "timeScore": {
        "type": "number"
      },
      "capScore": {
        "type": "number"
      },
      "regionScore": {
        "type": "number"
      },
      "dispoScore": {
        "type": "number"
      }
    },
    "required": [
      "unit",
      "score",
      "timeScore",
      "capScore",
      "regionScore",
      "dispoScore"
    ]
  },
  "AiHospitalRow": {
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
        "type": "string"
      },
      "occPct": {
        "type": "number",
        "nullable": true,
        "description": "Taux d'occupation déclaré (%) ; `null` tant que l'établissement n'a rien déclaré."
      },
      "icuPct": {
        "type": "number",
        "nullable": true,
        "description": "Taux d'occupation déclaré de la réanimation (%) ; `null` sans déclaration."
      },
      "lits": {
        "type": "number"
      },
      "rea": {
        "type": "number"
      },
      "litsLibres": {
        "type": "number",
        "nullable": true,
        "description": "Lits libres déclarés (armés − occupés − réservés) ; `null` sans déclaration."
      },
      "reaLibres": {
        "type": "number",
        "nullable": true,
        "description": "Lits de réanimation libres déclarés ; `null` sans déclaration."
      },
      "distKm": {
        "type": "number"
      },
      "distanceKm": {
        "type": "number"
      },
      "etaMin": {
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
      "name": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "occPct",
      "icuPct",
      "lits",
      "rea",
      "litsLibres",
      "reaLibres"
    ]
  },
  "AiIncidentRow": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "type": {
        "type": "string"
      },
      "sev": {
        "type": "string"
      },
      "st": {
        "type": "string"
      },
      "time": {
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
          "infected": {
            "type": "number"
          },
          "contaminated": {
            "type": "number"
          }
        },
        "required": [
          "dead",
          "injured",
          "missing"
        ]
      },
      "lieu": {
        "type": "string"
      },
      "coords": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "declared": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "titre",
      "region",
      "type",
      "sev",
      "st",
      "time"
    ]
  },
  "AiIntent": {
    "type": "string",
    "enum": [
      "activity_peaks",
      "anomaly",
      "casualties_summary",
      "critical_concentration",
      "cross_analysis",
      "equipment_critical_status",
      "equipment_search",
      "global_overview",
      "greeting",
      "help",
      "hospitals_by_city",
      "hospitals_nearest",
      "hospitals_status",
      "incident_details",
      "incidents_list",
      "incidents_near_city",
      "last24h_summary",
      "mobilizable_potential",
      "orsec_summary",
      "outlook",
      "outlook_region",
      "reachability",
      "riskiest_zone",
      "seismic_status",
      "sitrep",
      "social",
      "today_incidents",
      "today_vs_yesterday",
      "touched_zones",
      "trend_incidents",
      "trends",
      "units_status",
      "unknown",
      "unusual_evolution"
    ]
  },
  "AiSuggestion": {
    "type": "object",
    "properties": {
      "label": {
        "type": "string"
      },
      "query": {
        "type": "string"
      },
      "priority": {
        "type": "string",
        "enum": [
          "primary",
          "secondary"
        ]
      }
    },
    "required": [
      "label",
      "query"
    ]
  },
  "AiTopEquip": {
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
      "stock": {
        "type": "number"
      },
      "cond": {
        "type": "string"
      },
      "unit": {
        "type": "string"
      },
      "seuil": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "desig",
      "cat",
      "stock",
      "cond",
      "unit"
    ]
  },
  "AiUnitResult": {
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
      "etaMin": {
        "type": "number"
      },
      "caps": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "dispo": {
        "type": "string"
      },
      "within": {
        "type": "boolean"
      },
      "type": {
        "type": "string",
        "description": "Champs enrichis Copilot (optionnels pour rétro-compat)"
      },
      "readiness": {
        "type": "number"
      },
      "score": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "nom",
      "ville",
      "etaMin",
      "caps",
      "dispo",
      "within"
    ]
  },
  "AircraftCodeKind": {
    "description": "Nature du code saisi par l'opérateur, déduite de sa forme.",
    "type": "string",
    "enum": [
      "callsign",
      "icao24",
      "registration",
      "squawk"
    ]
  },
  "AircraftPosition": {
    "description": "Position instantanée telle que rapportée par un flux ADS-B.",
    "type": "object",
    "properties": {
      "icao24": {
        "type": "string",
        "description": "Adresse OACI 24 bits, minuscules."
      },
      "callsign": {
        "type": "string",
        "nullable": true,
        "description": "Indicatif d'appel émis, sans espaces de bourrage."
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
        "description": "[lng, lat] — cohérent avec le reste du domaine ARGOS."
      },
      "altitude": {
        "type": "number",
        "nullable": true,
        "description": "Altitude barométrique en mètres."
      },
      "heading": {
        "type": "number",
        "nullable": true,
        "description": "Cap vrai en degrés (0 = nord)."
      },
      "velocity": {
        "type": "number",
        "nullable": true,
        "description": "Vitesse sol en m/s."
      },
      "verticalRate": {
        "type": "number",
        "nullable": true,
        "description": "Vitesse verticale en m/s (positif = montée)."
      },
      "onGround": {
        "type": "boolean"
      },
      "squawk": {
        "type": "string",
        "nullable": true,
        "description": "Code transpondeur Mode 3A / IFF."
      },
      "lastContact": {
        "type": "string",
        "description": "Dernier contact radio, ISO 8601."
      },
      "originCountry": {
        "type": "string",
        "nullable": true,
        "description": "Pays d'immatriculation déclaré par le flux."
      }
    },
    "required": [
      "icao24",
      "callsign",
      "lat",
      "lon",
      "ll",
      "altitude",
      "heading",
      "velocity",
      "verticalRate",
      "onGround",
      "squawk",
      "lastContact",
      "originCountry"
    ]
  },
  "AircraftRole": {
    "description": "Rôle opérationnel de l'appareil dans la lutte contre le feu.",
    "type": "string",
    "enum": [
      "helicopter",
      "medevac",
      "observation",
      "transport",
      "waterbomber"
    ]
  },
  "AircraftStates": {
    "description": "Positions courantes des appareils inscrits, avec le fournisseur qui les a données.",
    "type": "object",
    "properties": {
      "feed": {
        "type": "string",
        "description": "Fournisseur en service — un opérateur doit savoir si le flux est réel ou d'exercice."
      },
      "feedHealth": {
        "allOf": [
          {
            "$ref": "#/components/schemas/FlightFeedHealth"
          }
        ],
        "nullable": true,
        "description": "Santé du fournisseur : distingue « aucun appareil » de « flux indisponible »."
      },
      "at": {
        "type": "string",
        "description": "Instant de la réponse, ISO 8601."
      },
      "aircraft": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TrackedAircraftState"
        }
      }
    },
    "required": [
      "feed",
      "feedHealth",
      "at",
      "aircraft"
    ]
  },
  "AlertLevel": {
    "description": "Niveau d'alerte national : 1 routine, 2 vigilance, 3 vigilance renforcée, 4 urgence nationale.",
    "type": "object",
    "properties": {
      "level": {
        "type": "number",
        "enum": [
          2,
          1,
          3,
          4
        ]
      },
      "change": {
        "$ref": "#/components/schemas/AlertLevelChange"
      }
    },
    "required": [
      "level"
    ]
  },
  "AlertLevelChange": {
    "type": "object",
    "properties": {
      "from": {
        "type": "number",
        "enum": [
          2,
          1,
          3,
          4
        ]
      },
      "by": {
        "type": "string",
        "description": "Matricule."
      },
      "byName": {
        "type": "string",
        "description": "Grade et nom, tels qu'ils se lisent au moment du geste."
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "note": {
        "type": "string"
      }
    },
    "required": [
      "from",
      "by",
      "byName",
      "at"
    ]
  },
  "AlertLevelNotice": {
    "description": "Le niveau d'alerte national a changé.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "alert_level"
        ]
      },
      "level": {
        "type": "number"
      },
      "from": {
        "type": "number"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "level",
      "from",
      "byName",
      "id",
      "at"
    ]
  },
  "AnalyticsView": {
    "type": "object",
    "properties": {
      "since": {
        "type": "string",
        "description": "Premier jour compté (ISO 8601)."
      },
      "operations": {
        "type": "number",
        "description": "Opérations déclarées sur la période, dans toute la station."
      },
      "recurring": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RecurringFact"
        }
      },
      "months": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MonthFact"
        },
        "description": "Treize mois, du plus ancien au mois en cours ; un mois calme y est, vide."
      },
      "hours": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HourFact"
        }
      },
      "steps": {
        "type": "array",
        "items": {
          "allOf": [
            {
              "type": "object",
              "properties": {
                "key": {
                  "type": "string",
                  "enum": [
                    "accept_depart",
                    "alert_accept",
                    "depart_onsite",
                    "evac_admit",
                    "triage_evac"
                  ]
                }
              },
              "required": [
                "key"
              ]
            },
            {
              "$ref": "#/components/schemas/Spread"
            }
          ]
        },
        "description": "Les étapes mesurées, dans l'ordre du parcours."
      },
      "arrival": {
        "allOf": [
          {
            "$ref": "#/components/schemas/Spread"
          }
        ],
        "nullable": true,
        "description": "De l'ordre donné à l'arrivée sur zone."
      },
      "arrivalByRegion": {
        "type": "array",
        "items": {
          "allOf": [
            {
              "type": "object",
              "properties": {
                "region": {
                  "type": "string"
                }
              },
              "required": [
                "region"
              ]
            },
            {
              "$ref": "#/components/schemas/Spread"
            }
          ]
        },
        "description": "Le même délai, région par région, de la plus lente à la plus rapide."
      },
      "lastedByType": {
        "type": "array",
        "items": {
          "allOf": [
            {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string"
                }
              },
              "required": [
                "type"
              ]
            },
            {
              "$ref": "#/components/schemas/Spread"
            }
          ]
        },
        "description": "Durée d'une opération close, par nature."
      },
      "reviews": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/OperationReview"
        },
        "description": "Les opérations que le lecteur voit, la plus récente d'abord."
      }
    },
    "required": [
      "since",
      "operations",
      "recurring",
      "months",
      "hours",
      "steps",
      "arrival",
      "arrivalByRegion",
      "lastedByType",
      "reviews"
    ]
  },
  "AnnouncedView": {
    "type": "object",
    "properties": {
      "from": {
        "type": "string",
        "description": "L'abri qu'elle a quitté."
      },
      "head": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "left": {
        "allOf": [
          {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              },
              "to": {
                "type": "string",
                "enum": [
                  "home",
                  "hospital",
                  "other",
                  "relatives",
                  "shelter"
                ]
              },
              "shelterId": {
                "type": "string",
                "description": "L'abri de destination, si c'en est un."
              },
              "place": {
                "type": "string",
                "description": "En clair : une adresse, un hôpital, un lieu."
              },
              "receivedAs": {
                "type": "string",
                "description": "La fiche ouverte à l'arrivée dans l'abri de destination."
              },
              "by": {
                "type": "string"
              },
              "byName": {
                "type": "string"
              }
            },
            "required": [
              "at",
              "to",
              "by",
              "byName"
            ]
          },
          {
            "type": "object",
            "properties": {
              "shelterName": {
                "type": "string"
              }
            }
          }
        ]
      },
      "namesHidden": {
        "type": "boolean"
      },
      "people": {
        "type": "number"
      },
      "id": {
        "type": "string",
        "description": "« FA-<n> », attribué par le serveur."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "needs": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "elderly",
            "infant",
            "minor_alone",
            "pregnancy",
            "psychological",
            "reduced_mobility",
            "treatment"
          ]
        }
      },
      "arrivedAt": {
        "type": "string",
        "description": "ISO 8601."
      },
      "shelterId": {
        "type": "string"
      },
      "fromId": {
        "type": "string",
        "description": "L'abri d'où elle vient, si elle y était inscrite."
      }
    },
    "required": [
      "from",
      "people",
      "id",
      "by",
      "byName",
      "updatedAt",
      "needs",
      "arrivedAt",
      "shelterId"
    ]
  },
  "Arrival": {
    "description": "L'arrivée d'une unité sur zone, confirmée par le PC tactique (réponse 58).",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "by"
    ]
  },
  "ArrivalNotice": {
    "description": "Le terrain envoie des familles à un abri : ceux qui le tiennent les attendent (ADR 0092).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "arrival"
        ]
      },
      "arrivalId": {
        "type": "string"
      },
      "shelterId": {
        "type": "string"
      },
      "shelter": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "description": "D'où elles viennent."
      },
      "people": {
        "type": "number"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "arrivalId",
      "shelterId",
      "shelter",
      "incidentId",
      "from",
      "people",
      "byName",
      "id",
      "at"
    ]
  },
  "ArrivalView": {
    "description": "Une annonce telle que l'écran la reçoit.",
    "type": "object",
    "properties": {
      "shelterName": {
        "type": "string"
      },
      "awaited": {
        "type": "number",
        "description": "Ceux qu'on attend encore."
      },
      "mayClose": {
        "type": "boolean",
        "description": "Ce compte peut dire qu'ils ne viennent plus."
      },
      "people": {
        "type": "number"
      },
      "id": {
        "type": "string",
        "description": "« AR-<n> », attribué par le serveur."
      },
      "closed": {
        "allOf": [
          {
            "$ref": "#/components/schemas/FamilyAuthor"
          },
          {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              }
            },
            "required": [
              "at"
            ]
          }
        ],
        "description": "Ceux qui manquent ne viendront plus : l'annonce est close, par l'abri ou par qui l'avait faite."
      },
      "incidentId": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "damageId": {
        "type": "string",
        "description": "La fiche de dommages du bâtiment qu'ils quittent."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "description": "D'où ils viennent, en clair : ce que l'abri lit."
      },
      "received": {
        "type": "number",
        "description": "Ceux que l'abri a inscrits."
      },
      "shelterId": {
        "type": "string"
      }
    },
    "required": [
      "shelterName",
      "awaited",
      "mayClose",
      "people",
      "id",
      "incidentId",
      "at",
      "by",
      "byName",
      "from",
      "received",
      "shelterId"
    ]
  },
  "ArrivalsView": {
    "type": "object",
    "properties": {
      "arrivals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ArrivalView"
        },
        "description": "Les annonces des opérations que ce compte voit, la plus récente d'abord."
      },
      "mayAnnounce": {
        "type": "boolean",
        "description": "Ce compte peut orienter des familles vers un abri."
      }
    },
    "required": [
      "arrivals",
      "mayAnnounce"
    ]
  },
  "Assignments": {
    "description": "Entités affectées à un compte, une par nature, et `second` s'il en tient deux de la même.\nExemple : `{ hospital: \"H4\", unit: \"U2\" }` pour un compte cumulant deux\nresponsabilités.\n\nDEUX RATTACHEMENTS NON-ENTITÉ (lot V-1) s'y ajoutent, parce que tous les\nrôles ne répondent pas d'une entité :\n\n • `region`   — le commandant de place d'armes, le wali et les cellules du\n                PC opérationnel répondent d'un TERRITOIRE, pas d'un\n                établissement. La place d'armes était\n                rattachée à une ville avec un rayon de 40 km ; l'état-major a\n                tranché pour la région, comme le wali — un seul rattachement,\n                un seul titulaire par région, et une visibilité qui suit le\n                découpage administratif plutôt qu'un cercle sur la carte ;\n • `incident` — le PC FAR et le PC tactique répondent d'UNE\n                OPÉRATION : le COIA active un PC FAR pour un incident ou une\n                mission. Un seul incident à la fois : réaffecter remplace.\n\nIls vivent ici et non dans une table à part parce qu'ils répondent à la même\nquestion que les autres — « de quoi ce compte répond-il ? » — et qu'ils sont\nrésolus par le même chemin (`resolveScope`), à chaque requête.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "equipment": {
            "type": "string"
          },
          "hospital": {
            "type": "string"
          },
          "field_hospital": {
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
          }
        }
      },
      {
        "type": "object",
        "properties": {
          "region": {
            "type": "string",
            "description": "Région administrative (wali, place d'armes, PC opérationnel) — valeur canonique de `REGIONS_MA`."
          },
          "incident": {
            "type": "string",
            "description": "Incident sur lequel le compte est déployé (PC tactique, PC FAR). Un seul."
          },
          "second": {
            "type": "object",
            "properties": {
              "role": {
                "type": "string",
                "enum": [
                  "admin",
                  "coia",
                  "far_chef",
                  "far_logistique",
                  "far_operations",
                  "far_planification",
                  "interieur",
                  "pco_communication",
                  "pco_logistique",
                  "pco_operations",
                  "pco_secretariat",
                  "pco_technique",
                  "pct_chef",
                  "pct_logistique",
                  "pct_operations",
                  "pct_securite",
                  "place_arme",
                  "resp_equipment",
                  "resp_field_hospital",
                  "resp_hospital",
                  "resp_mobile_morgue",
                  "resp_morgue",
                  "resp_shelter",
                  "resp_unit",
                  "strategic",
                  "superadmin",
                  "wali"
                ]
              },
              "id": {
                "type": "string"
              }
            },
            "required": [
              "role",
              "id"
            ],
            "description": "Une deuxième entité de la MÊME nature : un second abri, ou la morgue mobile\nd'un responsable de morgue fixe (ADR 0058). De natures différentes, chacune\na déjà sa clé ci-dessus."
          }
        }
      }
    ]
  },
  "AssistantAnswer": {
    "description": "Réponse complète à une tâche (brouillon, synthèse, justification).",
    "type": "object",
    "properties": {
      "ok": {
        "type": "boolean"
      },
      "text": {
        "type": "string",
        "description": "Texte du modèle ; vide quand `ok` est faux."
      },
      "model": {
        "type": "string"
      },
      "error": {
        "type": "string",
        "description": "Motif de l'échec (runtime injoignable, délai, réponse vide…)."
      },
      "stats": {
        "$ref": "#/components/schemas/AssistantStats"
      },
      "durationMs": {
        "type": "number"
      }
    },
    "required": [
      "ok",
      "text",
      "model",
      "durationMs"
    ]
  },
  "AssistantModel": {
    "description": "Un modèle installé sur le runtime.",
    "type": "object",
    "properties": {
      "name": {
        "type": "string"
      },
      "sizeBytes": {
        "type": "number",
        "description": "Taille sur disque, en octets, quand le runtime la donne."
      }
    },
    "required": [
      "name"
    ]
  },
  "AssistantModelList": {
    "type": "object",
    "properties": {
      "online": {
        "type": "boolean",
        "description": "Le runtime a répondu ; sinon la liste est vide faute de pouvoir la lire."
      },
      "models": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AssistantModel"
        }
      }
    },
    "required": [
      "online",
      "models"
    ]
  },
  "AssistantProvider": {
    "description": "Famille du runtime de langage de la station.",
    "type": "string",
    "enum": [
      "off",
      "ollama",
      "openai"
    ]
  },
  "AssistantSettingsView": {
    "description": "Réglages de la station, vus par l'administrateur.",
    "type": "object",
    "properties": {
      "provider": {
        "$ref": "#/components/schemas/AssistantProvider"
      },
      "providerLabel": {
        "type": "string"
      },
      "endpoint": {
        "type": "string",
        "description": "Adresse du runtime vue depuis l'API (`LLM_URL`), fixée sur la station."
      },
      "model": {
        "type": "string",
        "description": "Modèle choisi ; vide = `defaultModel`."
      },
      "defaultModel": {
        "type": "string",
        "description": "Modèle par défaut de la station (`LLM_MODEL`)."
      },
      "temperature": {
        "type": "number"
      },
      "systemPrompt": {
        "type": "string",
        "description": "Consigne du Copilot choisie par l'administrateur ; vide = celle d'IRIS."
      },
      "defaultSystemPrompt": {
        "type": "string",
        "description": "La consigne d'IRIS, pour la montrer ou repartir d'elle."
      },
      "timeoutMs": {
        "type": "number",
        "description": "Délai maximal d'une réponse, en millisecondes (`LLM_TIMEOUT_MS`)."
      },
      "updatedAt": {
        "type": "string"
      },
      "updatedBy": {
        "type": "string"
      }
    },
    "required": [
      "provider",
      "providerLabel",
      "endpoint",
      "model",
      "defaultModel",
      "temperature",
      "systemPrompt",
      "defaultSystemPrompt",
      "timeoutMs"
    ]
  },
  "AssistantStats": {
    "description": "Mesures du runtime pour une réponse.",
    "type": "object",
    "properties": {
      "promptTokens": {
        "type": "number",
        "description": "Jetons du prompt réellement évalués (0 si le préfixe était en cache)."
      },
      "promptSec": {
        "type": "number"
      },
      "outputTokens": {
        "type": "number"
      },
      "outputSec": {
        "type": "number"
      }
    },
    "required": [
      "promptTokens",
      "promptSec",
      "outputTokens",
      "outputSec"
    ]
  },
  "AssistantStatus": {
    "description": "État de l'assistant, tel qu'un poste a besoin de le connaître.",
    "type": "object",
    "properties": {
      "enabled": {
        "type": "boolean",
        "description": "L'assistant est configuré sur la station (`LLM_URL` n'est pas `off`)."
      },
      "provider": {
        "$ref": "#/components/schemas/AssistantProvider"
      },
      "providerLabel": {
        "type": "string",
        "description": "Nom lisible du runtime."
      },
      "online": {
        "type": "boolean",
        "description": "Le runtime répond."
      },
      "model": {
        "type": "string",
        "description": "Modèle employé pour les réponses."
      },
      "configuredModel": {
        "type": "string",
        "description": "Modèle choisi par l'administrateur (ou `LLM_MODEL`) ; diffère de `model` s'il n'est pas installé."
      },
      "modelFallback": {
        "type": "boolean",
        "description": "Le modèle choisi n'est pas installé : un autre le remplace."
      },
      "canChooseModel": {
        "type": "boolean",
        "description": "Le compte peut choisir son propre modèle parmi ceux installés."
      },
      "canConfigure": {
        "type": "boolean",
        "description": "Le compte peut changer les réglages de la station."
      },
      "checkedAt": {
        "type": "string",
        "description": "Horodatage de la vérification (ISO 8601)."
      }
    },
    "required": [
      "enabled",
      "provider",
      "providerLabel",
      "online",
      "model",
      "configuredModel",
      "modelFallback",
      "canChooseModel",
      "canConfigure",
      "checkedAt"
    ]
  },
  "AssistantStreamEvent": {
    "description": "Un événement du flux du Copilot (une ligne NDJSON de `POST /assistant/copilot`).\n\n - `start`   : le modèle employé ; le texte suit ;\n - `token`   : un fragment du texte, à ajouter aux précédents ;\n - `refused` : la question a été refusée par la garde, sans appel au modèle ;\n - `done`    : fin normale, avec les mesures ;\n - `error`   : fin sur un échec (le texte déjà reçu n'est pas une réponse complète).",
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "start"
            ]
          },
          "model": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "model"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "token"
            ]
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "text"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "refused"
            ]
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "text"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "done"
            ]
          },
          "model": {
            "type": "string"
          },
          "durationMs": {
            "type": "number"
          },
          "stats": {
            "$ref": "#/components/schemas/AssistantStats"
          }
        },
        "required": [
          "type",
          "model",
          "durationMs"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "error"
            ]
          },
          "model": {
            "type": "string"
          },
          "error": {
            "type": "string"
          },
          "durationMs": {
            "type": "number"
          },
          "timeout": {
            "type": "boolean"
          }
        },
        "required": [
          "type",
          "model",
          "error",
          "durationMs"
        ]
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
  "Audience": {
    "description": "À qui un canal est ouvert. `joint` : militaires et collaborateurs civils.",
    "type": "string",
    "enum": [
      "civil",
      "joint",
      "military"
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
  "AvlPriority": {
    "description": "Priorité déclarée par le boîtier pour un enregistrement.",
    "type": "string",
    "enum": [
      "high",
      "low",
      "panic"
    ]
  },
  "Basis": {
    "description": "À quel titre un compte est dans un canal.",
    "type": "string",
    "enum": [
      "command",
      "member",
      "observer"
    ]
  },
  "BedNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "bed"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "accepted",
          "asked",
          "departed",
          "refused",
          "withdrawn"
        ]
      },
      "victimId": {
        "type": "string"
      },
      "tag": {
        "type": "string",
        "description": "Le numéro de l'étiquette accrochée sur la victime."
      },
      "color": {
        "type": "string",
        "enum": [
          "black",
          "green",
          "red",
          "yellow"
        ]
      },
      "site": {
        "type": "string",
        "description": "L'établissement sollicité."
      },
      "byName": {
        "type": "string"
      },
      "specialty": {
        "type": "string",
        "description": "Le service dont elle a besoin (clé des spécialités de soins)."
      },
      "note": {
        "type": "string",
        "description": "Le motif d'un refus."
      },
      "next": {
        "type": "string",
        "description": "L'établissement proposé après un refus."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "victimId",
      "tag",
      "color",
      "site",
      "byName",
      "id",
      "at"
    ]
  },
  "BedOption": {
    "description": "Une proposition, avec ce qui aide à choisir.",
    "type": "object",
    "properties": {
      "ville": {
        "type": "string"
      },
      "military": {
        "type": "boolean"
      },
      "free": {
        "type": "number"
      },
      "icuFree": {
        "type": "number",
        "nullable": true
      },
      "km": {
        "type": "number",
        "nullable": true,
        "description": "À vol d'oiseau ; `null` quand le point de départ n'est pas situé."
      },
      "specialty": {
        "type": "string",
        "enum": [
          "no",
          "unknown",
          "yes"
        ],
        "description": "Le service demandé : assuré, non assuré, non déclaré ; absent quand aucun n'est demandé."
      },
      "attached": {
        "type": "boolean",
        "description": "L'établissement de rattachement de l'hôpital de campagne."
      },
      "answers": {
        "type": "boolean"
      },
      "refused": {
        "type": "string",
        "description": "Le motif de son refus, s'il a déjà refusé cette victime."
      },
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital"
        ]
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "ville",
      "military",
      "free",
      "icuFree",
      "km",
      "attached",
      "answers",
      "kind",
      "id",
      "nom"
    ]
  },
  "BedRefusal": {
    "description": "Un établissement qui n'a pas pu recevoir la victime.",
    "type": "object",
    "properties": {
      "reason": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital"
        ]
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "reason",
      "at",
      "byName",
      "kind",
      "id",
      "nom"
    ]
  },
  "BedRequest": {
    "description": "Le lit demandé pour une victime : en attente d'une réponse, ou réservé.",
    "type": "object",
    "properties": {
      "state": {
        "type": "string",
        "enum": [
          "asked",
          "reserved"
        ]
      },
      "at": {
        "type": "string",
        "description": "La demande (ISO 8601, heure du serveur) et son auteur."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "answeredAt": {
        "type": "string"
      },
      "answeredByName": {
        "type": "string",
        "description": "Qui a réservé ; absent quand personne n'y répond dans IRIS et que le lit est pris sur sa dernière déclaration."
      },
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital"
        ]
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "state",
      "at",
      "by",
      "byName",
      "kind",
      "id",
      "nom"
    ]
  },
  "BodyNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "body"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "announced",
          "received"
        ]
      },
      "recordId": {
        "type": "string"
      },
      "reference": {
        "type": "string",
        "description": "La référence provisoire du dossier."
      },
      "morgueId": {
        "type": "string"
      },
      "morgue": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "description": "Le lieu que le corps a quitté."
      },
      "byName": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "recordId",
      "reference",
      "morgueId",
      "morgue",
      "from",
      "byName",
      "id",
      "at"
    ]
  },
  "BodyOrigin": {
    "description": "Le lieu qu'un corps quitte pour une morgue.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field",
          "field_hospital",
          "hospital"
        ]
      },
      "id": {
        "type": "string",
        "description": "L'établissement ; absent quand le corps vient du terrain."
      },
      "label": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "label"
    ]
  },
  "BriefingGiftView": {
    "description": "Ce que l'autre côté lit d'un briefing ; son texte n'est rendu qu'au côté qui l'a donné.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "parts": {
        "$ref": "#/components/schemas/BriefingParts"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "by",
      "byName",
      "byRole"
    ]
  },
  "BriefingHead": {
    "description": "Le dernier briefing d'une opération, sans son texte.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "n": {
        "type": "number"
      },
      "incidentId": {
        "type": "string"
      },
      "side": {
        "$ref": "#/components/schemas/BriefingSide"
      },
      "at": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "n",
      "incidentId",
      "side",
      "at",
      "byName"
    ]
  },
  "BriefingNotice": {
    "description": "Un briefing vient d'être signé de votre côté, ou l'autre côté vous en donne une version (ADR 0091).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "briefing"
        ]
      },
      "briefingId": {
        "type": "string"
      },
      "n": {
        "type": "number"
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "given": {
        "type": "boolean",
        "description": "Donné par l'autre côté."
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "briefingId",
      "n",
      "incidentId",
      "titre",
      "given",
      "byName",
      "id",
      "at"
    ]
  },
  "BriefingParts": {
    "type": "object",
    "properties": {
      "taken": {
        "type": "string"
      },
      "situation": {
        "type": "string"
      },
      "ahead": {
        "type": "string"
      },
      "aims": {
        "type": "string"
      },
      "concept": {
        "type": "string"
      },
      "next": {
        "type": "string"
      }
    },
    "required": [
      "taken",
      "situation",
      "ahead",
      "aims",
      "concept",
      "next"
    ]
  },
  "BriefingSide": {
    "type": "string",
    "enum": [
      "civil",
      "military"
    ]
  },
  "BriefingView": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "n": {
        "type": "number"
      },
      "incidentId": {
        "type": "string"
      },
      "side": {
        "$ref": "#/components/schemas/BriefingSide"
      },
      "at": {
        "type": "string"
      },
      "parts": {
        "$ref": "#/components/schemas/BriefingParts"
      },
      "given": {
        "$ref": "#/components/schemas/BriefingGiftView"
      },
      "withdrawn": {
        "$ref": "#/components/schemas/BriefingWithdrawalView"
      },
      "mayChange": {
        "type": "boolean",
        "description": "Ce compte peut en donner une version à l'autre côté, et le retirer."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "n",
      "incidentId",
      "side",
      "at",
      "parts",
      "mayChange",
      "by",
      "byName",
      "byRole"
    ]
  },
  "BriefingWithdrawalView": {
    "description": "Un briefing retiré ; le motif reste de son côté.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "reason": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "by",
      "byName"
    ]
  },
  "BriefingsBoardView": {
    "type": "object",
    "properties": {
      "incidentId": {
        "type": "string"
      },
      "briefings": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/BriefingView"
        },
        "description": "Du plus récent au plus ancien."
      },
      "writes": {
        "type": "boolean",
        "description": "Ce compte signe le prochain."
      }
    },
    "required": [
      "incidentId",
      "briefings",
      "writes"
    ]
  },
  "BriefingsIndexView": {
    "type": "object",
    "properties": {
      "latest": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/BriefingHead"
        },
        "description": "Pour chaque opération que ce compte voit, le dernier de son côté ; à défaut, le dernier que l'autre lui a donné."
      }
    },
    "required": [
      "latest"
    ]
  },
  "Caller": {
    "type": "object",
    "properties": {
      "name": {
        "type": "string"
      },
      "phone": {
        "type": "string"
      },
      "link": {
        "type": "string",
        "description": "Lien avec la personne cherchée, en clair."
      }
    },
    "required": [
      "name",
      "phone"
    ]
  },
  "CapacityHistoryView": {
    "description": "Les relevés d'une durée, tels qu'un compte peut les lire.",
    "type": "object",
    "properties": {
      "hours": {
        "type": "number",
        "description": "Durée rendue, en heures."
      },
      "everyMinutes": {
        "type": "number",
        "description": "Intervalle entre deux relevés automatiques, en minutes."
      },
      "readings": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ReadableReading"
        },
        "description": "Du plus ancien au plus récent ; le dernier est l'état du moment. Une série fermée au compte est absente."
      }
    },
    "required": [
      "hours",
      "everyMinutes",
      "readings"
    ]
  },
  "CapacityProjection": {
    "description": "La projection d'une capacité ; `projection` est `null` quand les relevés ne suffisent pas.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "enum": [
          "beds",
          "icu",
          "morgues",
          "shelters"
        ]
      },
      "past": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "at": {
              "type": "string"
            },
            "total": {
              "type": "number"
            },
            "used": {
              "type": "number"
            }
          },
          "required": [
            "at",
            "total",
            "used"
          ]
        },
        "description": "Les relevés des dernières heures, dont vient le rythme."
      },
      "projection": {
        "allOf": [
          {
            "$ref": "#/components/schemas/Projection"
          }
        ],
        "nullable": true
      }
    },
    "required": [
      "key",
      "past",
      "projection"
    ]
  },
  "CardEngagement": {
    "description": "L'engagement en cours d'une fiche sur un incident.",
    "type": "object",
    "properties": {
      "engagementId": {
        "type": "string",
        "description": "`AF-n` : l'engagement tenu par le registre des engagements."
      },
      "incidentId": {
        "type": "string"
      },
      "incidentLabel": {
        "type": "string"
      },
      "mission": {
        "type": "string",
        "description": "Mission confiée, en clair (« Renfort PMA », « Équipe de déblaiement »)."
      },
      "since": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "engagementId",
      "incidentId",
      "incidentLabel",
      "mission",
      "since",
      "by",
      "byName"
    ]
  },
  "CardEngagementFacts": {
    "description": "L'engagement en cours d'une fiche.",
    "type": "object",
    "properties": {
      "engagementId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "incidentLabel": {
        "type": "string"
      },
      "mission": {
        "type": "string"
      },
      "since": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "engagementId",
      "incidentId",
      "incidentLabel",
      "mission",
      "since",
      "by",
      "byName"
    ]
  },
  "CardEvent": {
    "description": "Un geste de l'historique d'une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "added",
          "changed",
          "engaged",
          "released",
          "status",
          "transferred"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "from": {
        "type": "string"
      },
      "to": {
        "type": "string"
      },
      "fromName": {
        "type": "string"
      },
      "toName": {
        "type": "string"
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "incidentId": {
        "type": "string"
      },
      "incidentLabel": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "CareChainView": {
    "type": "object",
    "properties": {
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "open": {
        "type": "boolean"
      },
      "units": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareUnit"
        }
      },
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CarePoint"
        }
      },
      "sites": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareSite"
        }
      },
      "morgues": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareMorgue"
        }
      },
      "shelters": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareShelter"
        }
      },
      "flows": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareFlow"
        }
      },
      "totals": {
        "$ref": "#/components/schemas/CareTotals"
      },
      "gaps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CareGap"
        }
      }
    },
    "required": [
      "incidentId",
      "titre",
      "open",
      "units",
      "points",
      "sites",
      "morgues",
      "shelters",
      "flows",
      "totals",
      "gaps"
    ]
  },
  "CareFlow": {
    "description": "Des victimes parties, ou sur le point de partir, d'une pièce de la chaîne vers une autre.",
    "type": "object",
    "properties": {
      "from": {
        "type": "string"
      },
      "to": {
        "type": "string"
      },
      "asked": {
        "type": "number"
      },
      "reserved": {
        "type": "number"
      },
      "coming": {
        "type": "number"
      },
      "arrived": {
        "type": "number"
      }
    },
    "required": [
      "from",
      "to",
      "asked",
      "reserved",
      "coming",
      "arrived"
    ]
  },
  "CareGap": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "bodies_waiting",
          "late_answer",
          "no_morgue",
          "no_point",
          "shelter_full",
          "shelter_supplies",
          "site_full",
          "unit_impeded",
          "waiting_red"
        ]
      },
      "level": {
        "type": "string",
        "enum": [
          "now",
          "soon"
        ],
        "description": "`now` : une vie en dépend. `soon` : la chaîne va se bloquer."
      },
      "count": {
        "type": "number"
      },
      "keys": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les pièces en cause : l'écran les montre du doigt."
      },
      "nom": {
        "type": "string",
        "description": "Le nom de la pièce, quand il n'y en a qu'une."
      },
      "minutes": {
        "type": "number"
      }
    },
    "required": [
      "kind",
      "level",
      "count",
      "keys"
    ]
  },
  "CareMorgue": {
    "type": "object",
    "properties": {
      "key": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "mobile": {
        "type": "boolean"
      },
      "capacity": {
        "type": "number",
        "nullable": true
      },
      "free": {
        "type": "number",
        "nullable": true
      },
      "bodies": {
        "type": "number",
        "description": "Corps de cette opération : reçus, attendus, identifiés."
      },
      "expected": {
        "type": "number"
      },
      "identified": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "id",
      "nom",
      "ville",
      "mobile",
      "capacity",
      "free",
      "bodies",
      "expected",
      "identified"
    ]
  },
  "CarePoint": {
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "« point:TP-1 », départ des flux."
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "open": {
        "type": "boolean"
      },
      "entryOf": {
        "type": "string",
        "description": "L'établissement dont ce point tient l'entrée."
      },
      "colors": {
        "type": "object",
        "properties": {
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
          "red",
          "yellow",
          "green",
          "black"
        ]
      },
      "onSite": {
        "type": "number",
        "description": "Encore au point, à soigner ou à évacuer."
      },
      "waiting": {
        "type": "number",
        "description": "Rouges et jaunes encore au point, sans lit demandé ni réservé."
      },
      "released": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "id",
      "nom",
      "open",
      "colors",
      "onSite",
      "waiting",
      "released"
    ]
  },
  "CareShelter": {
    "type": "object",
    "properties": {
      "key": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "capacity": {
        "type": "number"
      },
      "occupants": {
        "type": "number"
      },
      "supplies": {
        "type": "string",
        "enum": [
          "critical",
          "low",
          "ok"
        ]
      }
    },
    "required": [
      "key",
      "id",
      "nom",
      "ville",
      "capacity",
      "occupants",
      "supplies"
    ]
  },
  "CareSite": {
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "« hospital:H4 » ; un établissement tu, ou connu seulement par son nom, a une clé sans numéro."
      },
      "kind": {
        "$ref": "#/components/schemas/CareSiteKind"
      },
      "id": {
        "type": "string",
        "description": "Vide quand le compte n'a que le nom : établissement militaire tu à un civil, ou fiche d'avant l'ADR 0048."
      },
      "nom": {
        "type": "string"
      },
      "ville": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "beds": {
        "type": "number",
        "nullable": true,
        "description": "Lits armés ; `null` : inconnu de ce compte."
      },
      "free": {
        "type": "number",
        "nullable": true,
        "description": "Libres = armés − occupés − réservés ; `null` tant que l'établissement n'a rien déclaré."
      },
      "icuFree": {
        "type": "number",
        "nullable": true
      },
      "named": {
        "type": "boolean",
        "description": "Nommé sur la fiche de l'incident, avant même la première victime."
      },
      "asked": {
        "type": "number",
        "description": "Victimes de CETTE opération : lit demandé, lit réservé, en route, admises."
      },
      "reserved": {
        "type": "number"
      },
      "coming": {
        "type": "number"
      },
      "admitted": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "kind",
      "id",
      "nom",
      "ville",
      "beds",
      "free",
      "icuFree",
      "named",
      "asked",
      "reserved",
      "coming",
      "admitted"
    ]
  },
  "CareSiteKind": {
    "type": "string",
    "enum": [
      "field_hospital",
      "hospital"
    ]
  },
  "CareTotals": {
    "type": "object",
    "properties": {
      "tagged": {
        "type": "number",
        "description": "Victimes triées, noires comprises."
      },
      "onSite": {
        "type": "number"
      },
      "asked": {
        "type": "number"
      },
      "reserved": {
        "type": "number"
      },
      "coming": {
        "type": "number"
      },
      "admitted": {
        "type": "number"
      },
      "released": {
        "type": "number"
      },
      "dead": {
        "type": "number",
        "description": "Catégorie noire, encore au point."
      }
    },
    "required": [
      "tagged",
      "onSite",
      "asked",
      "reserved",
      "coming",
      "admitted",
      "released",
      "dead"
    ]
  },
  "CareUnit": {
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "« unit:U3 »."
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "eff": {
        "type": "number"
      },
      "state": {
        "type": "string",
        "enum": [
          "impeded",
          "moving",
          "named",
          "on_site",
          "ordered"
        ]
      }
    },
    "required": [
      "key",
      "id",
      "nom",
      "side",
      "eff",
      "state"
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
      "shelters": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Shelter"
        },
        "description": "Les abris vivants (pilotés par leur responsable), pas le tableau figé du catalogue."
      }
    },
    "required": [
      "equipment",
      "shelters"
    ]
  },
  "ChannelInviteNotice": {
    "description": "On est invité dans un canal privé : accepter, ou décliner (ADR 0052).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "channel_invite"
        ]
      },
      "channelId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "channelId",
      "name",
      "byName",
      "id",
      "at"
    ]
  },
  "ChannelKind": {
    "type": "string",
    "enum": [
      "common",
      "direct",
      "liaison",
      "military",
      "network",
      "post",
      "private"
    ]
  },
  "ChannelMember": {
    "type": "object",
    "properties": {
      "basis": {
        "type": "string",
        "enum": [
          "invited",
          "member"
        ]
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      }
    },
    "required": [
      "basis",
      "matricule",
      "nom",
      "initials",
      "role",
      "side"
    ]
  },
  "ChannelThread": {
    "description": "Un canal ouvert : ses messages, ceux qui y sont, et jusqu'où ils ont lu.",
    "type": "object",
    "properties": {
      "channel": {
        "$ref": "#/components/schemas/ChannelView"
      },
      "messages": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MessageView"
        },
        "description": "Du plus ancien au plus récent."
      },
      "more": {
        "type": "boolean",
        "description": "D'autres messages précèdent."
      },
      "members": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ChannelMember"
        }
      },
      "read": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        },
        "description": "Matricule → dernier message lu."
      },
      "delivered": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        },
        "description": "Conversation directe : matricule → dernier message arrivé sur son poste."
      }
    },
    "required": [
      "channel",
      "messages",
      "more",
      "members",
      "read",
      "delivered"
    ]
  },
  "ChannelView": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "kind": {
        "$ref": "#/components/schemas/ChannelKind"
      },
      "key": {
        "type": "string",
        "enum": [
          "civil_authorities",
          "command",
          "common",
          "far",
          "liaison_chefs",
          "liaison_logistique",
          "liaison_operations",
          "liaison_planification",
          "liaison_securite",
          "military",
          "pco",
          "pct",
          "resp_civil",
          "resp_military"
        ],
        "description": "Ce qui nomme un canal de conduite."
      },
      "name": {
        "type": "string",
        "description": "Le nom donné à un canal privé."
      },
      "person": {
        "$ref": "#/components/schemas/Person"
      },
      "audience": {
        "$ref": "#/components/schemas/Audience"
      },
      "region": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "incidentTitle": {
        "type": "string"
      },
      "zone": {
        "type": "string"
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
            "wali"
          ]
        },
        "description": "Canal d'un PC ou d'une liaison : les fonctions qui s'y retrouvent."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Person"
        },
        "description": "Ceux qui tiennent ces fonctions, tels que ce compte les voit : le plan des transmissions les montre."
      },
      "owner": {
        "type": "string",
        "description": "Qui tient un canal privé."
      },
      "basis": {
        "$ref": "#/components/schemas/Basis"
      },
      "closed": {
        "type": "boolean",
        "description": "Fermé : l'opération est close, le PC FAR terminé, ou le canal privé fermé."
      },
      "canWrite": {
        "type": "boolean"
      },
      "canShare": {
        "type": "boolean",
        "description": "Peut porter un message de ce canal dans le canal commun de l'incident."
      },
      "unread": {
        "type": "number"
      },
      "readUpTo": {
        "type": "number"
      },
      "last": {
        "$ref": "#/components/schemas/LastMessage"
      }
    },
    "required": [
      "id",
      "kind",
      "audience",
      "basis",
      "closed",
      "canWrite",
      "canShare",
      "unread",
      "readUpTo"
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
      },
      "pop": {
        "type": "number",
        "description": "Habitants de la commune au recensement de 2024 (RGPH, Haut-Commissariat au Plan)."
      }
    },
    "required": [
      "v",
      "province",
      "region",
      "ll",
      "pop"
    ]
  },
  "CommandAct": {
    "description": "Un geste de commandement : qui, quand, et pourquoi.",
    "type": "object",
    "properties": {
      "by": {
        "type": "string",
        "description": "Matricule."
      },
      "byName": {
        "type": "string",
        "description": "Grade et nom, tels qu'ils se lisent au moment du geste."
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "note": {
        "type": "string"
      }
    },
    "required": [
      "by",
      "byName",
      "at"
    ]
  },
  "CommandNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "command"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "activated",
          "aggravated",
          "closed",
          "closure_proposed",
          "closure_refused",
          "designated",
          "end_proposed",
          "ended",
          "handed_over",
          "joined",
          "left",
          "relieved",
          "reopened",
          "requested",
          "tactical_installed"
        ]
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "Ce qu'a écrit celui qui a fait le geste, ou la zone d'un PC tactique."
      },
      "seat": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "role": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "role"
        ],
        "description": "Une fonction change de mains : laquelle, et l'officier qui la prend ou la laisse."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "incidentId",
      "titre",
      "byName",
      "id",
      "at"
    ]
  },
  "CommandSeat": {
    "description": "Un officier désigné à un poste de commandement, tel qu'il l'était à sa désignation.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "role": {
        "type": "string",
        "description": "Rôle tenu (`far_chef`, `pct_operations`…)."
      }
    },
    "required": [
      "matricule",
      "name",
      "role"
    ]
  },
  "CommsView": {
    "description": "Ce que `GET /comms` sert : les canaux où ce compte entre, et les invitations qui l'attendent.",
    "type": "object",
    "properties": {
      "channels": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ChannelView"
        }
      },
      "invitations": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/InvitationView"
        }
      },
      "flashes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FlashAlert"
        },
        "description": "Les messages Flash à accuser, du plus ancien au plus récent."
      }
    },
    "required": [
      "channels",
      "invitations",
      "flashes"
    ]
  },
  "Contact": {
    "description": "Un compte joignable, et de quoi le trouver : son rôle, sa région, l'opération où il sert.",
    "type": "object",
    "properties": {
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
            "wali"
          ]
        }
      },
      "region": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "neverSeen": {
        "type": "boolean",
        "description": "N'a encore jamais ouvert de session : il lira à sa première connexion."
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      }
    },
    "required": [
      "roles",
      "matricule",
      "nom",
      "initials",
      "role",
      "side"
    ]
  },
  "ConvoyNotice": {
    "description": "La route d'un convoi se ferme devant lui : un barrage ou une zone la coupe, ou son itinéraire est levé (ADR 0073).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "convoy"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "barred",
          "road_closed"
        ]
      },
      "movementId": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "road": {
        "type": "string",
        "description": "L'itinéraire suivi."
      },
      "tracingId": {
        "type": "string",
        "description": "Ce qui coupe la route, ou l'itinéraire fermé."
      },
      "bar": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "movementId",
      "label",
      "incidentId",
      "road",
      "tracingId",
      "byName",
      "id",
      "at"
    ]
  },
  "CopilotBlocks": {
    "description": "Les champs structurés d'un message du Copilot, tels que le journal les stocke.",
    "type": "object",
    "properties": {
      "units": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiUnitResult"
        }
      },
      "incidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiIncidentRow"
        }
      },
      "hospitals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiHospitalRow"
        }
      },
      "quakes": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "region": {
              "type": "string"
            },
            "mag": {
              "type": "number"
            },
            "depth": {
              "type": "number"
            },
            "time": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "region",
            "mag",
            "depth",
            "time"
          ]
        }
      },
      "equipment": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AiTopEquip"
        }
      },
      "stats": {
        "$ref": "#/components/schemas/AiAnswerStats"
      },
      "cross": {
        "$ref": "#/components/schemas/AiCrossBlock"
      }
    }
  },
  "CopilotLayer1": {
    "description": "Ce que la première couche rend au poste, avant tout appel au modèle.",
    "type": "object",
    "properties": {
      "intent": {
        "$ref": "#/components/schemas/AiIntent"
      },
      "layer1": {
        "type": "string",
        "description": "Ce qui a été lu, en clair (transparence)."
      },
      "text": {
        "type": "string",
        "description": "La réponse chiffrée ; c'est elle qui s'affiche si le modèle ne répond pas."
      },
      "suggestions": {
        "type": "array",
        "items": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/components/schemas/AiSuggestion"
            }
          ]
        }
      },
      "blocks": {
        "$ref": "#/components/schemas/CopilotBlocks"
      },
      "shortcut": {
        "type": "string",
        "enum": [
          "cross_analysis",
          "equipment",
          "mobilizable_potential",
          "social"
        ],
        "nullable": true,
        "description": "Non nul : la première couche suffit, le modèle n'est pas consulté."
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident auquel la question a été rattachée, s'il y en a un."
      }
    },
    "required": [
      "intent",
      "layer1",
      "text",
      "blocks",
      "shortcut"
    ]
  },
  "CopilotStreamEvent": {
    "description": "Un événement du flux du Copilot (une ligne NDJSON de `POST /assistant/copilot`) :\nceux du modèle, précédés de `layer1`, la réponse de la première couche.\nQuand `layer1.answer.shortcut` n'est pas nul, le flux s'arrête là.",
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "start"
            ]
          },
          "model": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "model"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "token"
            ]
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "text"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "refused"
            ]
          },
          "text": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "text"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "done"
            ]
          },
          "model": {
            "type": "string"
          },
          "durationMs": {
            "type": "number"
          },
          "stats": {
            "$ref": "#/components/schemas/AssistantStats"
          }
        },
        "required": [
          "type",
          "model",
          "durationMs"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "error"
            ]
          },
          "model": {
            "type": "string"
          },
          "error": {
            "type": "string"
          },
          "durationMs": {
            "type": "number"
          },
          "timeout": {
            "type": "boolean"
          }
        },
        "required": [
          "type",
          "model",
          "error",
          "durationMs"
        ]
      },
      {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "layer1"
            ]
          },
          "answer": {
            "$ref": "#/components/schemas/CopilotLayer1"
          }
        },
        "required": [
          "type",
          "answer"
        ]
      }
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
  "DamageAssessmentView": {
    "description": "Une fiche telle que l'écran la reçoit (sans le marqueur de démonstration).",
    "type": "object",
    "properties": {
      "repair": {
        "$ref": "#/components/schemas/DamageRepairView"
      },
      "id": {
        "type": "string",
        "description": "« EV-<n> », attribué par le serveur."
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération ; une fiche ouverte avant l'ADR 0092 peut n'en avoir aucune."
      },
      "kind": {
        "type": "string",
        "enum": [
          "health",
          "housing",
          "network",
          "other",
          "public",
          "road"
        ]
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Le point [longitude, latitude] ; absent des fiches d'avant l'ADR 0092 tant qu'on ne l'a pas posé."
      },
      "building": {
        "type": "string",
        "description": "Type de bâtiment ou d'ouvrage (« École primaire », « Pont routier »)."
      },
      "zone": {
        "type": "string",
        "description": "Lieu : douar, commune, quartier."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/DamageEvaluation"
        },
        "description": "Évaluations précédentes, de la plus ancienne à la plus récente."
      },
      "grade": {
        "$ref": "#/components/schemas/DamageGrade"
      },
      "habitability": {
        "$ref": "#/components/schemas/Habitability"
      },
      "displaced": {
        "type": "number",
        "description": "Personnes qui y vivaient et qu'il faut loger ailleurs, à l'heure du constat."
      },
      "note": {
        "type": "string",
        "description": "Observation libre (fissures, accès, risque d'effondrement…) ; peut être vide."
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "assessor": {
        "type": "string",
        "description": "Matricule de l'évaluateur."
      },
      "assessorName": {
        "type": "string",
        "description": "Nom de l'évaluateur au moment de l'évaluation."
      }
    },
    "required": [
      "id",
      "kind",
      "building",
      "zone",
      "history",
      "grade",
      "habitability",
      "displaced",
      "note",
      "at",
      "assessor",
      "assessorName"
    ]
  },
  "DamageBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "assessments": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/DamageAssessmentView"
        },
        "description": "Les fiches des opérations que ce compte voit, la dernière évaluée d'abord."
      },
      "canRecord": {
        "type": "boolean",
        "description": "Le compte peut ouvrir une fiche (`damage:create`)."
      },
      "canReassess": {
        "type": "boolean",
        "description": "Le compte peut réévaluer une fiche, et la corriger (`damage:update`)."
      },
      "canDelete": {
        "type": "boolean",
        "description": "Le compte peut retirer une fiche (`damage:delete`, Super Administrateur)."
      }
    },
    "required": [
      "assessments",
      "canRecord",
      "canReassess",
      "canDelete"
    ]
  },
  "DamageEvaluation": {
    "description": "Une évaluation : ce qui a été constaté, par qui, quand.",
    "type": "object",
    "properties": {
      "grade": {
        "$ref": "#/components/schemas/DamageGrade"
      },
      "habitability": {
        "$ref": "#/components/schemas/Habitability"
      },
      "displaced": {
        "type": "number",
        "description": "Personnes qui y vivaient et qu'il faut loger ailleurs, à l'heure du constat."
      },
      "note": {
        "type": "string",
        "description": "Observation libre (fissures, accès, risque d'effondrement…) ; peut être vide."
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "assessor": {
        "type": "string",
        "description": "Matricule de l'évaluateur."
      },
      "assessorName": {
        "type": "string",
        "description": "Nom de l'évaluateur au moment de l'évaluation."
      }
    },
    "required": [
      "grade",
      "habitability",
      "displaced",
      "note",
      "at",
      "assessor",
      "assessorName"
    ]
  },
  "DamageGrade": {
    "description": "Grade de dommage de l'échelle EMS-98, de 1 (négligeable) à 5 (destruction).",
    "type": "number",
    "enum": [
      2,
      1,
      3,
      4,
      5
    ]
  },
  "DamageRepairView": {
    "description": "Le travail qui remet le lieu en état ; l'unité ne se dit qu'à qui la voit.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "Son dernier pas."
      },
      "status": {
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
      "due": {
        "type": "string",
        "description": "L'échéance."
      },
      "unitId": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "at",
      "status",
      "due"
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
        "description": "Déclarations (`createdAt`) et clôtures (`closedAt`) par jour, sur les 30\nderniers jours (jour local, libellé « jj/mm », le plus ancien d'abord).\nLes incidents sans date n'y figurent pas : voir `undated`."
      },
      "undated": {
        "type": "number",
        "description": "Incidents sans date de déclaration (créés avant qu'on la note) : hors de `evolution`."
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
        "$ref": "#/components/schemas/Toll"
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
              "type": "number",
              "nullable": true
            },
            "icuPct": {
              "type": "number",
              "nullable": true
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
        },
        "description": "Saturation par établissement. `occPct` / `icuPct` valent `null` tant que\nl'établissement n'a rien déclaré (`Hospital.reportedAt` absent)."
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
      "undated",
      "severity",
      "status",
      "casualties",
      "hospitals",
      "units"
    ]
  },
  "DayLevels": {
    "description": "Un niveau par jour couvert ; `null` : pas de donnée.",
    "type": "array",
    "items": {
      "type": "number",
      "enum": [
        2,
        1,
        3,
        4
      ],
      "nullable": true
    }
  },
  "DayWeather": {
    "description": "La prévision d'un jour en un lieu. Une valeur que la source ne donne pas est `null`.",
    "type": "object",
    "properties": {
      "date": {
        "type": "string",
        "description": "Date locale (AAAA-MM-JJ)."
      },
      "tmax": {
        "type": "number",
        "nullable": true
      },
      "tmin": {
        "type": "number",
        "nullable": true
      },
      "rain": {
        "type": "number",
        "nullable": true,
        "description": "Pluie en 24 heures (mm)."
      },
      "rainProb": {
        "type": "number",
        "nullable": true,
        "description": "Probabilité de pluie (%)."
      },
      "wind": {
        "type": "number",
        "nullable": true,
        "description": "Vent moyen le plus fort (km/h)."
      },
      "gust": {
        "type": "number",
        "nullable": true,
        "description": "Rafale maximale (km/h)."
      },
      "snow": {
        "type": "number",
        "nullable": true,
        "description": "Neige fraîche (cm)."
      },
      "humidity": {
        "type": "number",
        "nullable": true,
        "description": "Humidité relative la plus basse du jour (%)."
      }
    },
    "required": [
      "date",
      "tmax",
      "tmin",
      "rain",
      "rainProb",
      "wind",
      "gust",
      "snow",
      "humidity"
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
      },
      "successor": {
        "type": "string",
        "description": "Celui qui a repris la fonction du même geste."
      }
    },
    "required": [
      "matricule",
      "incidentId",
      "previousIncidentId",
      "changed"
    ]
  },
  "DispatchBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "needs": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/NeedView"
        },
        "description": "Les besoins des incidents que le compte voit : ceux qui attendent d'abord (le plus urgent en tête), puis ceux qui sont sortis de la file."
      },
      "canCreate": {
        "type": "boolean",
        "description": "Le compte peut inscrire un besoin (`dispatch:create`)."
      },
      "canEdit": {
        "type": "boolean",
        "description": "Le compte répond aux besoins de son niveau (`dispatch:update`) ; chaque besoin dit lesquels."
      },
      "canEngage": {
        "type": "boolean",
        "description": "Le compte peut servir un besoin, c'est-à-dire affecter une unité à l'incident (`unit_assignments:create`)."
      }
    },
    "required": [
      "needs",
      "canCreate",
      "canEdit",
      "canEngage"
    ]
  },
  "EngagementView": {
    "description": "Un engagement tel que l'écran le reçoit : avec sa durée et l'alerte de relève.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "description": "`AF-n`."
          },
          "incidentId": {
            "type": "string"
          },
          "kind": {
            "type": "string",
            "enum": [
              "person",
              "stock",
              "vehicle"
            ]
          },
          "status": {
            "type": "string",
            "enum": [
              "open",
              "released"
            ]
          },
          "label": {
            "type": "string",
            "description": "Nom de la personne, immatriculation, désignation du matériel — tels qu'à l'engagement."
          },
          "resourceId": {
            "type": "string",
            "description": "`PE-n`, `VH-n` ou `EQ-n`."
          },
          "detail": {
            "type": "string",
            "description": "Fonction et spécialité, modèle, catégorie du matériel."
          },
          "holderKind": {
            "type": "string",
            "enum": [
              "field_hospital",
              "hospital",
              "morgue",
              "shelter",
              "unit"
            ]
          },
          "holderId": {
            "type": "string"
          },
          "holderName": {
            "type": "string"
          },
          "incidentLabel": {
            "type": "string"
          },
          "mission": {
            "type": "string"
          },
          "qty": {
            "type": "number",
            "description": "Quantité de matériel ; 1 pour une personne ou un véhicule."
          },
          "assignedAt": {
            "type": "string"
          },
          "assignedBy": {
            "type": "string"
          },
          "assignedByName": {
            "type": "string"
          },
          "releasedAt": {
            "type": "string",
            "nullable": true
          },
          "releasedBy": {
            "type": "string",
            "nullable": true
          },
          "releasedByName": {
            "type": "string",
            "nullable": true
          },
          "back": {
            "type": "string",
            "nullable": true,
            "description": "Disponibilité ou état au retour (personne, véhicule)."
          },
          "returned": {
            "type": "number",
            "nullable": true,
            "description": "Matériel rentré au parc (le reste est consommé)."
          },
          "releaseNote": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "incidentId",
          "kind",
          "status",
          "label",
          "resourceId",
          "detail",
          "holderKind",
          "holderId",
          "holderName",
          "incidentLabel",
          "mission",
          "qty",
          "assignedAt",
          "assignedBy",
          "assignedByName",
          "releasedAt",
          "releasedBy",
          "releasedByName",
          "back",
          "returned",
          "releaseNote"
        ]
      },
      {
        "type": "object",
        "properties": {
          "hours": {
            "type": "number",
            "description": "Heures depuis l'engagement (ouvert) ou durée de l'engagement (clos)."
          },
          "relief": {
            "type": "boolean",
            "description": "Ouvert depuis plus de `reliefHours` : relève à prévoir."
          },
          "incidentOpen": {
            "type": "boolean",
            "description": "L'incident est-il encore ouvert ? (Un engagement ouvert sur un incident clos est à libérer.)"
          }
        },
        "required": [
          "hours",
          "relief",
          "incidentOpen"
        ]
      }
    ]
  },
  "EngagementsBoardView": {
    "description": "Le registre des engagements.",
    "type": "object",
    "properties": {
      "open": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        },
        "description": "Ouverts, les plus anciens d'abord (la relève d'abord)."
      },
      "released": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        },
        "description": "Clos, les plus récents d'abord (au plus 300)."
      },
      "last": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Le dernier geste : les engagements ouverts ou clos par lui."
      },
      "canAssign": {
        "type": "boolean"
      },
      "canRelease": {
        "type": "boolean"
      },
      "reliefHours": {
        "type": "number",
        "description": "Seuil de relève, en heures."
      },
      "incidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IncidentFacts"
        },
        "description": "Les incidents ouverts que le compte voit (destinations d'un engagement)."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HolderFacts"
        },
        "description": "Les entités de la station (nommer, filtrer)."
      }
    },
    "required": [
      "open",
      "released",
      "last",
      "canAssign",
      "canRelease",
      "reliefHours",
      "incidents",
      "holders"
    ]
  },
  "EntityLead": {
    "description": "Le responsable désigné d'une capacité.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string",
        "description": "Matricule du compte."
      },
      "nom": {
        "type": "string",
        "description": "Nom affiché du compte au moment de la désignation (« Prénom Nom »)."
      },
      "grade": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "Heure de la désignation (ISO 8601, horloge du serveur)."
      }
    },
    "required": [
      "matricule",
      "nom",
      "at"
    ]
  },
  "EntityRequestsView": {
    "description": "Les demandes d'une entité, telles que son responsable les suit.",
    "type": "object",
    "properties": {
      "entity": {
        "$ref": "#/components/schemas/NeedEntity"
      },
      "to": {
        "$ref": "#/components/schemas/NeedSide"
      },
      "hospital": {
        "$ref": "#/components/schemas/NeedHospital"
      },
      "requests": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/NeedView"
        },
        "description": "Ses demandes : celles qui attendent d'abord, puis les réponses, la plus récente en tête."
      },
      "received": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/NeedView"
        },
        "description": "Pour un hôpital : les demandes reçues de ses hôpitaux de campagne, dans le même ordre."
      }
    },
    "required": [
      "entity",
      "to",
      "requests",
      "received"
    ]
  },
  "EntrustedBody": {
    "description": "La morgue à qui le corps est confié, et le dossier ouvert là-bas (ADR 0070).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "recordId": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "nom",
      "recordId"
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
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
  "ErgDistances": {
    "description": "Distances ERG d'un scénario (petit ou grand déversement).",
    "type": "object",
    "properties": {
      "isolationM": {
        "type": "number",
        "description": "Zone d'isolement initial, en mètres — toutes directions."
      },
      "protectDayKm": {
        "type": "number",
        "description": "Distance d'action de protection sous le vent, en km — de jour."
      },
      "protectNightKm": {
        "type": "number",
        "description": "Distance d'action de protection sous le vent, en km — de nuit."
      }
    },
    "required": [
      "isolationM",
      "protectDayKm",
      "protectNightKm"
    ]
  },
  "ExerciseNotice": {
    "description": "Un exercice s'ouvre, et chacun peut y entrer ; ou il se ferme, avec ce qu'on en retient (ADR 0060).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "exercise"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "closed",
          "opened"
        ]
      },
      "exerciseId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "L'objectif à l'ouverture, le bilan à la fermeture."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "exerciseId",
      "name",
      "byName",
      "id",
      "at"
    ]
  },
  "ExerciseParticipant": {
    "type": "object",
    "properties": {
      "username": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "Première entrée (ISO 8601)."
      }
    },
    "required": [
      "username",
      "name",
      "role",
      "at"
    ]
  },
  "ExercisePass": {
    "description": "De quoi entrer : un jeton qui ne vaut que dans l'exercice.",
    "type": "object",
    "properties": {
      "exercise": {
        "$ref": "#/components/schemas/ExerciseView"
      },
      "access_token": {
        "type": "string"
      },
      "role": {
        "type": "string"
      }
    },
    "required": [
      "exercise",
      "access_token",
      "role"
    ]
  },
  "ExerciseScenario": {
    "description": "Le scénario qu'un exercice joue (ADR 0108) : sa référence au registre des\nscénarios, et ce qu'il s'appelait le jour de l'ouverture. La fiche, elle,\nreste au registre : l'exercice ne la consomme pas.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "hazard": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "name",
      "hazard"
    ]
  },
  "ExerciseView": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "goal": {
        "type": "string"
      },
      "start": {
        "type": "string",
        "enum": [
          "means",
          "sample"
        ]
      },
      "scenario": {
        "allOf": [
          {
            "$ref": "#/components/schemas/ExerciseScenario"
          }
        ],
        "nullable": true,
        "description": "Le scénario joué, s'il y en a un (ADR 0108)."
      },
      "status": {
        "type": "string",
        "enum": [
          "closed",
          "open"
        ]
      },
      "openedAt": {
        "type": "string"
      },
      "openedByName": {
        "type": "string"
      },
      "closedAt": {
        "type": "string",
        "nullable": true
      },
      "closedByName": {
        "type": "string",
        "nullable": true
      },
      "lesson": {
        "type": "string"
      },
      "participants": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ExerciseParticipant"
        }
      }
    },
    "required": [
      "id",
      "name",
      "goal",
      "start",
      "scenario",
      "status",
      "openedAt",
      "openedByName",
      "closedAt",
      "closedByName",
      "lesson",
      "participants"
    ]
  },
  "ExercisesBoardView": {
    "type": "object",
    "properties": {
      "exercises": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ExerciseView"
        }
      },
      "open": {
        "allOf": [
          {
            "$ref": "#/components/schemas/ExerciseView"
          }
        ],
        "nullable": true,
        "description": "L'exercice en cours : tout compte peut y entrer."
      },
      "canRun": {
        "type": "boolean",
        "description": "Ce compte ouvre, ferme et efface."
      }
    },
    "required": [
      "exercises",
      "open",
      "canRun"
    ]
  },
  "ExpectedView": {
    "description": "Des personnes que le terrain envoie, à inscrire famille par famille.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "« AR-… », à rendre à l'inscription (`arrivalId`)."
      },
      "from": {
        "type": "string",
        "description": "Le bâtiment et le lieu qu'elles quittent."
      },
      "people": {
        "type": "number"
      },
      "awaited": {
        "type": "number"
      },
      "at": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "from",
      "people",
      "awaited",
      "at",
      "byName"
    ]
  },
  "ExposedSite": {
    "description": "Un moyen à portée d'un séisme.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/SiteKind"
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "town": {
        "type": "string"
      },
      "km": {
        "type": "number"
      },
      "intensity": {
        "type": "number",
        "description": "Intensité estimée au point du moyen."
      }
    },
    "required": [
      "kind",
      "id",
      "name",
      "town",
      "km",
      "intensity"
    ]
  },
  "FamilyAuthor": {
    "type": "object",
    "properties": {
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "by",
      "byName"
    ]
  },
  "FarPost": {
    "description": "Le PC FAR activé pour un incident ou une mission.",
    "type": "object",
    "properties": {
      "activated": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "leadId": {
        "type": "string",
        "description": "L'incident pour lequel ce PC FAR a été activé, quand il conduit celui-ci EN\nPLUS. Absent : il a été activé pour celui-ci."
      },
      "seats": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CommandSeat"
        }
      },
      "endProposed": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "ended": {
        "$ref": "#/components/schemas/CommandAct"
      }
    },
    "required": [
      "activated",
      "seats"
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
        "type": "string",
        "description": "Heure « HH:MM » à l'heure du serveur, sans le jour. Voir `at`."
      },
      "at": {
        "type": "string",
        "description": "Instant de l'événement (ISO) — absent des lignes écrites avant ce champ."
      },
      "c": {
        "type": "string",
        "enum": [
          "bg-blue-500",
          "bg-danger-500",
          "bg-gray-400",
          "bg-green-500",
          "bg-or-500",
          "bg-rdia-500",
          "bg-sky-500",
          "bg-slate-500"
        ]
      },
      "txt": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "Incident concerné, quand la ligne en concerne un.\n\nSans ce champ, reconstituer le fil d'une opération obligerait à chercher son\nidentifiant DANS le texte — une heuristique qui rate dès qu'une formulation\nchange, et qui rate en silence. Sur une plateforme de commandement, une\nligne de journal manquante ne se remarque pas."
      },
      "about": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "field_hospital",
              "hospital",
              "morgue",
              "shelter",
              "unit"
            ]
          },
          "id": {
            "type": "string"
          }
        },
        "required": [
          "kind",
          "id"
        ],
        "description": "Le moyen dont parle la ligne : elle se tait pour un compte qui ne le voit pas."
      }
    },
    "required": [
      "time",
      "c",
      "txt"
    ]
  },
  "FeedName": {
    "type": "string",
    "enum": [
      "quakes",
      "rivers",
      "weather"
    ]
  },
  "FeedState": {
    "description": "L'état d'une source d'aléas.",
    "type": "object",
    "properties": {
      "source": {
        "$ref": "#/components/schemas/FeedName"
      },
      "ok": {
        "type": "boolean",
        "description": "Faux : la source ne répond plus ; ce qui est servi est le dernier état connu, ou rien."
      },
      "at": {
        "type": "string",
        "nullable": true,
        "description": "Heure de la donnée servie (ISO 8601) ; `null` : jamais lue."
      }
    },
    "required": [
      "source",
      "ok",
      "at"
    ]
  },
  "FieldBoardView": {
    "description": "Les hôpitaux de campagne d'un établissement — ou les autonomes (`hospitalId` vide).",
    "type": "object",
    "properties": {
      "hospitalId": {
        "type": "string"
      },
      "hospitalName": {
        "type": "string"
      },
      "defaultKind": {
        "type": "string",
        "enum": [
          "civ_field",
          "mil_field"
        ],
        "description": "Proposés pour un nouveau déploiement : le réseau et la position de l'établissement."
      },
      "defaultLl": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "fieldHospitals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FieldHospitalView"
        },
        "description": "Ouverts d'abord, repliés ensuite ; puis par nom."
      },
      "canDeploy": {
        "type": "boolean"
      },
      "canEdit": {
        "type": "boolean"
      },
      "canRemove": {
        "type": "boolean"
      }
    },
    "required": [
      "hospitalId",
      "hospitalName",
      "defaultKind",
      "defaultLl",
      "fieldHospitals",
      "canDeploy",
      "canEdit",
      "canRemove"
    ]
  },
  "FieldEvent": {
    "description": "Un geste sur une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "changed",
          "deployed",
          "status"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "enum": [
          "closed",
          "op",
          "partial"
        ],
        "description": "`status` : l'état d'avant et d'après."
      },
      "to": {
        "type": "string",
        "enum": [
          "closed",
          "op",
          "partial"
        ]
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "`changed` : les champs modifiés."
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "FieldHospital": {
    "description": "Un hôpital de campagne ouvert, tel que le réseau le montre (sans historique).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "hid": {
        "type": "string",
        "description": "Établissement de rattachement ; vide pour un hôpital de campagne autonome."
      },
      "nom": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "civ_field",
          "mil_field"
        ]
      },
      "cap": {
        "type": "number"
      },
      "occ": {
        "type": "number"
      },
      "reserved": {
        "type": "number",
        "description": "Lits réservés pour des blessés en route ou prêts à partir (ADR 0048)."
      },
      "short": {
        "type": "number",
        "description": "Articles de son stock à court : épuisés, ou sous leur seuil (ADR 0056)."
      },
      "statut": {
        "type": "string",
        "enum": [
          "op",
          "partial"
        ]
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Position [longitude, latitude]."
      },
      "specialties": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "cardio",
            "chir_digest",
            "chirurgie",
            "geriatrie",
            "hepato",
            "maternite",
            "medecine",
            "nephro",
            "neuro",
            "oncologie",
            "ophtalmo",
            "orl",
            "orthopedie",
            "pediatrie",
            "pneumo",
            "psychiatrie",
            "rea",
            "reeducation",
            "rhumato",
            "urgences"
          ]
        },
        "description": "Spécialités de soins assurées (ADR 0035)."
      },
      "lead": {
        "$ref": "#/components/schemas/FieldLead"
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération servie (ADR 0049), quand ce compte la voit."
      },
      "incidentElsewhere": {
        "type": "boolean",
        "description": "Il sert une opération que ce compte ne voit pas."
      },
      "deployedAt": {
        "type": "string"
      },
      "reportedAt": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "hid",
      "nom",
      "kind",
      "cap",
      "occ",
      "reserved",
      "short",
      "statut",
      "ll",
      "specialties",
      "deployedAt",
      "reportedAt"
    ]
  },
  "FieldHospitalView": {
    "description": "Une fiche complète, telle que l'écran de gestion la reçoit : sans le marqueur de démonstration.",
    "type": "object",
    "properties": {
      "reserved": {
        "type": "number",
        "description": "Lits réservés pour des blessés en route ou prêts à partir (ADR 0048)."
      },
      "short": {
        "type": "number",
        "description": "Articles de son stock à court : épuisés, ou sous leur seuil (ADR 0056)."
      },
      "incidentElsewhere": {
        "type": "boolean",
        "description": "Il sert une opération que ce compte ne voit pas (ADR 0049)."
      },
      "canKeep": {
        "type": "boolean",
        "description": "Ce compte tient la fiche : lits, occupation, position, spécialités. Faux\nquand elle a son responsable et que ce n'est pas lui (ADR 0048) : les\nautres la replient, la rouvrent ou lui désignent un directeur."
      },
      "id": {
        "type": "string",
        "description": "`FH-n`."
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération servie (ADR 0049) ; absente d'un hôpital de campagne prépositionné."
      },
      "kind": {
        "type": "string",
        "enum": [
          "civ_field",
          "mil_field"
        ]
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "Position [longitude, latitude]."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FieldEvent"
        }
      },
      "note": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "hid": {
        "type": "string",
        "description": "Établissement de rattachement ; vide pour un hôpital de campagne autonome."
      },
      "cap": {
        "type": "number",
        "description": "Lits."
      },
      "occ": {
        "type": "number",
        "description": "Patients présents (dernière déclaration)."
      },
      "statut": {
        "type": "string",
        "enum": [
          "closed",
          "op",
          "partial"
        ]
      },
      "specialties": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "cardio",
            "chir_digest",
            "chirurgie",
            "geriatrie",
            "hepato",
            "maternite",
            "medecine",
            "nephro",
            "neuro",
            "oncologie",
            "ophtalmo",
            "orl",
            "orthopedie",
            "pediatrie",
            "pneumo",
            "psychiatrie",
            "rea",
            "reeducation",
            "rhumato",
            "urgences"
          ]
        },
        "description": "Spécialités de soins assurées (référentiel des services) ; vide tant qu'aucune n'est déclarée."
      },
      "lead": {
        "$ref": "#/components/schemas/FieldLead"
      },
      "deployedAt": {
        "type": "string"
      },
      "closedAt": {
        "type": "string",
        "nullable": true,
        "description": "Heure du repli, `null` tant qu'il est ouvert."
      },
      "reportedAt": {
        "type": "string",
        "description": "Dernière déclaration d'occupation : quand, et par qui."
      },
      "reportedByName": {
        "type": "string"
      }
    },
    "required": [
      "reserved",
      "short",
      "canKeep",
      "id",
      "kind",
      "ll",
      "history",
      "note",
      "updatedAt",
      "nom",
      "hid",
      "cap",
      "occ",
      "statut",
      "specialties",
      "deployedAt",
      "closedAt",
      "reportedAt",
      "reportedByName"
    ]
  },
  "FieldLead": {
    "description": "Le directeur désigné : un compte de la plateforme, retrouvé par son\nmatricule. La même forme que le responsable désigné des autres capacités\n(`FieldLead`), redite ici pour que le domaine ne dépende de rien.",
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
      "at": {
        "type": "string"
      }
    },
    "required": [
      "matricule",
      "nom",
      "at"
    ]
  },
  "FieldRecordView": {
    "description": "UN hôpital de campagne, rattaché ou autonome : ce qu'ouvre son responsable\n(ADR 0040), sans la liste des autres hôpitaux de campagne de l'établissement.",
    "type": "object",
    "properties": {
      "field": {
        "$ref": "#/components/schemas/FieldHospitalView"
      },
      "hospitalName": {
        "type": "string",
        "description": "Nom de l'établissement de rattachement ; vide pour un autonome."
      },
      "canEdit": {
        "type": "boolean"
      },
      "canRemove": {
        "type": "boolean",
        "description": "Retirer une fiche saisie par erreur."
      }
    },
    "required": [
      "field",
      "hospitalName",
      "canEdit",
      "canRemove"
    ]
  },
  "FieldStockView": {
    "description": "Le stock d'un hôpital de campagne.",
    "type": "object",
    "properties": {
      "fieldId": {
        "type": "string"
      },
      "canKeep": {
        "type": "boolean",
        "description": "Ce compte tient ce stock."
      },
      "open": {
        "type": "boolean",
        "description": "Replié, l'hôpital ne peut plus que céder ou compter ce qui reste."
      },
      "items": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/StockItemView"
        },
        "description": "Ce qui manque d'abord."
      },
      "slips": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/StockSlipView"
        },
        "description": "Les derniers bons, du plus récent au plus ancien."
      },
      "total": {
        "type": "number",
        "description": "Bons gardés."
      },
      "received": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les demandes dont l'arrivée est notée."
      }
    },
    "required": [
      "fieldId",
      "canKeep",
      "open",
      "items",
      "slips",
      "total",
      "received"
    ]
  },
  "FlashAlert": {
    "description": "Un message Flash qui attend l'accusé de ce compte.",
    "type": "object",
    "properties": {
      "channel": {
        "$ref": "#/components/schemas/ChannelView"
      },
      "message": {
        "$ref": "#/components/schemas/MessageView"
      },
      "from": {
        "$ref": "#/components/schemas/Person"
      }
    },
    "required": [
      "channel",
      "message"
    ]
  },
  "FlashCount": {
    "type": "object",
    "properties": {
      "acked": {
        "type": "number"
      },
      "total": {
        "type": "number"
      },
      "mine": {
        "type": "boolean",
        "description": "Ce compte doit encore l'accuser."
      }
    },
    "required": [
      "acked",
      "total"
    ]
  },
  "FlashRecipient": {
    "description": "Un destinataire d'un message Flash. `at` absent : on l'attend encore.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      }
    },
    "required": [
      "matricule",
      "nom",
      "initials",
      "role",
      "side"
    ]
  },
  "FleetHolderKind": {
    "description": "Les entités qui tiennent un parc.",
    "type": "string",
    "enum": [
      "field_hospital",
      "hospital",
      "morgue",
      "shelter",
      "unit"
    ]
  },
  "FleetVehicle": {
    "description": "Un véhicule nommé du parc des unités.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "plate": {
        "type": "string"
      },
      "kind": {
        "type": "string"
      },
      "model": {
        "type": "string"
      },
      "status": {
        "type": "string"
      },
      "holderKind": {
        "$ref": "#/components/schemas/FleetHolderKind"
      },
      "unitId": {
        "type": "string"
      },
      "unitName": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "plate",
      "kind",
      "model",
      "status",
      "holderKind",
      "unitId",
      "unitName"
    ]
  },
  "FlightFeedHealth": {
    "description": "État d'un fournisseur de positions : disponible, ou refusé jusqu'à quand et pourquoi.",
    "type": "object",
    "properties": {
      "available": {
        "type": "boolean"
      },
      "reason": {
        "type": "string",
        "description": "Motif de l'indisponibilité, tel que le fournisseur l'a donné."
      },
      "retryAt": {
        "type": "string",
        "description": "Prochaine interrogation prévue, ISO 8601."
      }
    },
    "required": [
      "available"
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
  "Gap": {
    "description": "Un manque à traiter, dans une région menacée.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "beds_tight",
          "no_plan",
          "no_ready_unit",
          "no_shelter",
          "plan_ready"
        ]
      },
      "region": {
        "type": "string"
      },
      "hazard": {
        "type": "string",
        "enum": [
          "cold",
          "fire",
          "flood",
          "heat",
          "quake",
          "rain",
          "wind"
        ]
      },
      "level": {
        "$ref": "#/components/schemas/WatchLevel"
      },
      "date": {
        "type": "string",
        "description": "Le premier jour où l'aléa atteint ce niveau (AAAA-MM-JJ)."
      },
      "plan": {
        "$ref": "#/components/schemas/PlanRef"
      },
      "free": {
        "type": "number",
        "description": "Lits ou places libres, selon le manque."
      },
      "total": {
        "type": "number"
      }
    },
    "required": [
      "kind",
      "region",
      "hazard",
      "level",
      "date"
    ]
  },
  "Habitability": {
    "description": "Habitabilité constatée : habitable, accès restreint, inhabitable.",
    "type": "string",
    "enum": [
      "no",
      "ok",
      "restricted"
    ]
  },
  "HazardNotice": {
    "description": "La nature du danger NRBC est identifiée ou corrigée : les distances changent pour tous (ADR 0065).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "hazard"
        ]
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "family": {
        "type": "string",
        "enum": [
          "B",
          "C",
          "N",
          "R"
        ]
      },
      "substance": {
        "type": "object",
        "properties": {
          "fr": {
            "type": "string"
          },
          "en": {
            "type": "string"
          },
          "ar": {
            "type": "string"
          }
        },
        "required": [
          "fr",
          "en",
          "ar"
        ],
        "description": "Famille chimique : la substance, nommée dans les trois langues, et son isolement initial en mètres."
      },
      "isolationM": {
        "type": "number"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "incidentId",
      "titre",
      "family",
      "byName",
      "id",
      "at"
    ]
  },
  "HazardOutlook": {
    "description": "Un aléa dans une région, sur sept jours.",
    "type": "object",
    "properties": {
      "hazard": {
        "type": "string",
        "enum": [
          "cold",
          "fire",
          "flood",
          "heat",
          "quake",
          "rain",
          "wind"
        ]
      },
      "level": {
        "type": "number",
        "enum": [
          2,
          1,
          3,
          4
        ],
        "nullable": true,
        "description": "Le plus haut niveau de la période ; `null` : aucune donnée."
      },
      "days": {
        "$ref": "#/components/schemas/DayLevels"
      },
      "peak": {
        "allOf": [
          {
            "$ref": "#/components/schemas/Peak"
          }
        ],
        "nullable": true,
        "description": "Ce qui fait ce niveau ; absent quand tout est vert ou inconnu."
      }
    },
    "required": [
      "hazard",
      "level",
      "days",
      "peak"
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
  "HeldEntity": {
    "description": "Une entité tenue par un compte, avec son nom : de quoi passer de l'une à l'autre (ADR 0058).",
    "type": "object",
    "properties": {
      "name": {
        "type": "string"
      },
      "role": {
        "type": "string",
        "enum": [
          "admin",
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
          "wali"
        ]
      },
      "kind": {
        "type": "string",
        "enum": [
          "equipment",
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "id": {
        "type": "string"
      }
    },
    "required": [
      "name",
      "role",
      "kind",
      "id"
    ]
  },
  "HitView": {
    "type": "object",
    "properties": {
      "newSince": {
        "type": "string",
        "description": "Apparue après l'inscription de la demande (ISO 8601)."
      },
      "closeness": {
        "type": "string",
        "enum": [
          "exact",
          "family",
          "near"
        ]
      },
      "key": {
        "type": "string",
        "description": "Stable d'une lecture à l'autre : `family:FA-12`, `victim:VIC-3`, `record:MR-4`."
      },
      "source": {
        "type": "string",
        "enum": [
          "field",
          "hospital",
          "morgue",
          "shelter"
        ]
      },
      "state": {
        "type": "string",
        "enum": [
          "dead",
          "injured",
          "left",
          "missing",
          "sheltered"
        ]
      },
      "name": {
        "type": "string",
        "description": "Le nom tel que le registre l'écrit."
      },
      "place": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "description": "L'abri, l'hôpital ou la morgue ; à défaut le lieu, en clair."
      },
      "to": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "home",
              "hospital",
              "other",
              "relatives",
              "shelter"
            ]
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "kind"
        ],
        "description": "Une famille partie de l'abri : où elle allait."
      },
      "incidentId": {
        "type": "string"
      },
      "people": {
        "type": "number",
        "description": "Une famille : combien de personnes."
      },
      "age": {
        "type": "number"
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m",
          "unknown"
        ]
      },
      "signed": {
        "type": "boolean",
        "description": "Un mort : son identité est signée par une autorité."
      },
      "military": {
        "type": "boolean",
        "description": "Un militaire : son unité et le PC FAR suivent aussi sa famille."
      },
      "reference": {
        "type": "string",
        "description": "Le numéro du dossier, pour la morgue et l'hôpital."
      },
      "at": {
        "type": "string",
        "description": "Dernier changement (ISO 8601)."
      }
    },
    "required": [
      "closeness",
      "key",
      "source",
      "state",
      "name",
      "place",
      "at"
    ]
  },
  "HolderFacts": {
    "description": "Une entité de la station : de quoi la nommer et la situer.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "city": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "name",
      "city"
    ]
  },
  "HolderRef": {
    "description": "Une entité de la station, pour nommer celle où l'on mute une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "city": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "name",
      "city"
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
      "lead": {
        "$ref": "#/components/schemas/EntityLead"
      },
      "reserved": {
        "type": "number",
        "description": "Lits réservés pour des blessés qui ne sont pas encore arrivés (ADR 0048).\nLibres = armés − occupés − réservés."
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
      },
      "reportedAt": {
        "type": "string",
        "description": "Dernière déclaration de l'état de l'établissement (ISO 8601) : posée quand\nun opérateur met à jour son occupation, son effectif ou sa flotte.\n\nABSENTE, l'établissement n'a rien déclaré : `occ`, `reaOcc`, `staff`,\n`amb` et `heli` valent alors zéro faute de mieux, et ne disent RIEN — ni\nlits libres, ni saturation. Les écrans affichent « non renseigné », et les\npropositions automatiques ne le comptent pas comme disponible."
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
    "description": "Nature d'un établissement de santé — pilote le symbole cartographique.\n`mil_field` / `civ_field` sont portés par les hôpitaux de campagne\n(structures déployées, voir le module `field-hospitals`).",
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
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
  "HourFact": {
    "description": "Déclarations d'un jour de la semaine, dans une tranche de six heures.",
    "type": "object",
    "properties": {
      "day": {
        "type": "number",
        "description": "0 = lundi."
      },
      "slot": {
        "type": "number",
        "description": "0 = de minuit à 6 h."
      },
      "operations": {
        "type": "number"
      }
    },
    "required": [
      "day",
      "slot",
      "operations"
    ]
  },
  "HouseholdView": {
    "description": "Une famille telle que l'écran la reçoit ; sans le nom ni la remarque pour qui ne les lit pas.",
    "type": "object",
    "properties": {
      "head": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "left": {
        "allOf": [
          {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              },
              "to": {
                "type": "string",
                "enum": [
                  "home",
                  "hospital",
                  "other",
                  "relatives",
                  "shelter"
                ]
              },
              "shelterId": {
                "type": "string",
                "description": "L'abri de destination, si c'en est un."
              },
              "place": {
                "type": "string",
                "description": "En clair : une adresse, un hôpital, un lieu."
              },
              "receivedAs": {
                "type": "string",
                "description": "La fiche ouverte à l'arrivée dans l'abri de destination."
              },
              "by": {
                "type": "string"
              },
              "byName": {
                "type": "string"
              }
            },
            "required": [
              "at",
              "to",
              "by",
              "byName"
            ]
          },
          {
            "type": "object",
            "properties": {
              "shelterName": {
                "type": "string"
              }
            }
          }
        ]
      },
      "namesHidden": {
        "type": "boolean"
      },
      "people": {
        "type": "number"
      },
      "id": {
        "type": "string",
        "description": "« FA-<n> », attribué par le serveur."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "needs": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "elderly",
            "infant",
            "minor_alone",
            "pregnancy",
            "psychological",
            "reduced_mobility",
            "treatment"
          ]
        }
      },
      "arrivedAt": {
        "type": "string",
        "description": "ISO 8601."
      },
      "shelterId": {
        "type": "string"
      },
      "fromId": {
        "type": "string",
        "description": "L'abri d'où elle vient, si elle y était inscrite."
      }
    },
    "required": [
      "people",
      "id",
      "by",
      "byName",
      "updatedAt",
      "needs",
      "arrivedAt",
      "shelterId"
    ]
  },
  "HouseholdsView": {
    "type": "object",
    "properties": {
      "shelterId": {
        "type": "string"
      },
      "capacity": {
        "type": "number"
      },
      "occupants": {
        "type": "number",
        "description": "Le nombre d'hébergés que porte la fiche de l'abri."
      },
      "registered": {
        "type": "number",
        "description": "Les personnes inscrites par famille, présentes."
      },
      "families": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HouseholdView"
        },
        "description": "Les familles présentes, puis celles qui sont parties."
      },
      "announced": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AnnouncedView"
        },
        "description": "Parties d'un autre abri pour celui-ci, à recevoir."
      },
      "expected": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ExpectedView"
        },
        "description": "Envoyées par le terrain, pas encore toutes inscrites."
      },
      "canKeep": {
        "type": "boolean"
      }
    },
    "required": [
      "shelterId",
      "capacity",
      "occupants",
      "registered",
      "families",
      "announced",
      "expected",
      "canKeep"
    ]
  },
  "IceServer": {
    "description": "Un serveur d'aide à la traversée du réseau (STUN/TURN), tel que le navigateur l'attend.",
    "type": "object",
    "properties": {
      "urls": {
        "anyOf": [
          {
            "type": "string"
          },
          {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        ]
      },
      "username": {
        "type": "string"
      },
      "credential": {
        "type": "string"
      }
    },
    "required": [
      "urls"
    ]
  },
  "IcsApproval": {
    "description": "Qui a approuvé le formulaire, et quand.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "by",
      "byName"
    ]
  },
  "IcsBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "forms": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IcsFormView"
        },
        "description": "Les formulaires des incidents que le compte voit, le dernier modifié d'abord."
      },
      "canCreate": {
        "type": "boolean",
        "description": "Le compte peut ouvrir un formulaire (`ics:create`)."
      },
      "canEdit": {
        "type": "boolean",
        "description": "Le compte peut modifier un formulaire et le faire changer d'état (`ics:update`)."
      },
      "canDelete": {
        "type": "boolean",
        "description": "Le compte peut retirer un formulaire (`ics:delete`, Super Administrateur)."
      }
    },
    "required": [
      "forms",
      "canCreate",
      "canEdit",
      "canDelete"
    ]
  },
  "IcsEvent": {
    "description": "Un geste sur le formulaire.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/IcsEventKind"
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "approved",
          "draft",
          "review"
        ],
        "description": "État pris (changement d'état)."
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Ce qui a changé (modification) : « period » ou le nom d'une rubrique."
      },
      "note": {
        "type": "string",
        "description": "Pourquoi le formulaire est renvoyé en brouillon."
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "IcsEventKind": {
    "description": "Nature d'un geste de l'historique.",
    "type": "string",
    "enum": [
      "created",
      "edited",
      "status"
    ]
  },
  "IcsFormView": {
    "description": "Un formulaire tel que l'écran le reçoit (sans le marqueur de démonstration).",
    "type": "object",
    "properties": {
      "next": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IcsStatus"
        },
        "description": "Les états où ce compte peut le faire passer ; vide s'il ne fait que le lire."
      },
      "id": {
        "type": "string",
        "description": "« FI-<n> », attribué par le serveur."
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident que le formulaire documente."
      },
      "kind": {
        "$ref": "#/components/schemas/IcsKind"
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IcsEvent"
        },
        "description": "Gestes, du plus ancien au plus récent."
      },
      "status": {
        "$ref": "#/components/schemas/IcsStatus"
      },
      "approved": {
        "allOf": [
          {
            "$ref": "#/components/schemas/IcsApproval"
          }
        ],
        "nullable": true,
        "description": "L'approbation en cours ; null tant que le formulaire n'est pas approuvé."
      },
      "period": {
        "type": "string",
        "description": "Période opérationnelle (« J0 07:00 → 19:00 »), en texte libre ; peut être vide."
      },
      "sections": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "string"
        },
        "description": "Les rubriques de sa nature, toutes présentes (vides si rien n'est écrit)."
      },
      "createdAt": {
        "type": "string",
        "description": "Création (ISO 8601) et rédacteur."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string",
        "description": "Dernier geste (ISO 8601)."
      }
    },
    "required": [
      "next",
      "id",
      "incidentId",
      "kind",
      "history",
      "status",
      "approved",
      "period",
      "sections",
      "createdAt",
      "by",
      "byName",
      "updatedAt"
    ]
  },
  "IcsKind": {
    "description": "Nature du formulaire, par son numéro ICS.",
    "type": "string",
    "enum": [
      "201",
      "202",
      "203",
      "204",
      "205",
      "206",
      "209",
      "214"
    ]
  },
  "IcsNotice": {
    "description": "Un formulaire ICS attend votre approbation, ou ce qu'est devenu celui que vous avez soumis (ADR 0093).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "ics"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "approved",
          "returned",
          "review"
        ]
      },
      "formId": {
        "type": "string"
      },
      "form": {
        "type": "string",
        "description": "Sa nature, par son numéro ICS."
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "Pourquoi il est renvoyé."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "formId",
      "form",
      "incidentId",
      "titre",
      "byName",
      "id",
      "at"
    ]
  },
  "IcsStatus": {
    "description": "Où en est le formulaire : brouillon, en révision, approuvé.",
    "type": "string",
    "enum": [
      "approved",
      "draft",
      "review"
    ]
  },
  "Impediment": {
    "description": "Ce qui empêche une unité d'exécuter un ordre, et l'issue. Sans issue,\nl'empêchement attend : celui qui l'a affectée maintient l'ordre ou relève\nl'unité (la mission est alors annulée) ; l'unité qui reprend l'exécution le\nlève d'elle-même.",
    "type": "object",
    "properties": {
      "reason": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "decision": {
        "type": "object",
        "properties": {
          "verdict": {
            "type": "string",
            "enum": [
              "lifted",
              "maintained",
              "released"
            ]
          },
          "note": {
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
          "verdict",
          "at",
          "by"
        ]
      }
    },
    "required": [
      "reason",
      "at",
      "by"
    ]
  },
  "Incident": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "nature": {
        "type": "string",
        "enum": [
          "mission"
        ],
        "description": "`mission` : une intervention que le COIA ouvre sans incident déclaré (aide\nhumanitaire, concours, recherche). Elle vit comme un incident."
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
      "militaryLosses": {
        "$ref": "#/components/schemas/MilitaryLosses"
      },
      "declaredMilitary": {
        "$ref": "#/components/schemas/MilitaryLosses"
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
      "shares": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MeansShare"
        },
        "description": "Les moyens militaires que le PC FAR laisse voir aux civils de cet incident.\nLu par les seuls militaires : un compte civil reçoit les moyens partagés,\npas la liste des partages (`MeansViewService`)."
      },
      "command": {
        "$ref": "#/components/schemas/IncidentCommand"
      },
      "closure": {
        "$ref": "#/components/schemas/IncidentClosure"
      },
      "nrbc": {
        "$ref": "#/components/schemas/NrbcDetails"
      },
      "archived": {
        "type": "boolean",
        "description": "Incident archivé (masqué de la liste active)."
      },
      "createdAt": {
        "type": "string",
        "description": "Déclaration (ISO 8601), posée par le serveur à la création. Absente sur\nles incidents enregistrés avant qu'elle soit portée : ils ne comptent pas\ndans l'évolution sur 30 jours — un jour deviné serait un chiffre inventé."
      },
      "closedAt": {
        "type": "string",
        "description": "Clôture (ISO 8601) : posée au passage au statut `closed`, retirée à la réouverture."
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
  "IncidentClosure": {
    "description": "La clôture d'un incident se fait à deux : le PC tactique propose, l'autorité valide.",
    "type": "object",
    "properties": {
      "proposed": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "refused": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "validated": {
        "$ref": "#/components/schemas/CommandAct"
      }
    }
  },
  "IncidentCommand": {
    "description": "Le dispositif militaire d'un incident : demandé, activé, terminé.",
    "type": "object",
    "properties": {
      "requested": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "far": {
        "$ref": "#/components/schemas/FarPost"
      },
      "tactical": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TacticalPost"
        }
      }
    }
  },
  "IncidentDashboard": {
    "description": "Ce qu'un commandement doit voir en arrivant sur une opération.",
    "type": "object",
    "properties": {
      "incident": {
        "$ref": "#/components/schemas/Incident"
      },
      "casualties": {
        "$ref": "#/components/schemas/Toll"
      },
      "engagement": {
        "type": "object",
        "properties": {
          "units": {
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
                "eff": {
                  "type": "number"
                },
                "dispo": {
                  "type": "string"
                },
                "readiness": {
                  "type": "number"
                }
              },
              "required": [
                "id",
                "nom",
                "eff",
                "dispo",
                "readiness"
              ]
            }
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
                "lits": {
                  "type": "number"
                },
                "occ": {
                  "type": "number"
                },
                "reserved": {
                  "type": "number"
                },
                "libres": {
                  "type": "number",
                  "nullable": true
                },
                "saturation": {
                  "type": "number",
                  "nullable": true
                }
              },
              "required": [
                "id",
                "nom",
                "lits",
                "occ",
                "reserved",
                "libres",
                "saturation"
              ]
            },
            "description": "`libres` et `saturation` valent `null` tant que l'établissement n'a rien déclaré (`Hospital.reportedAt`)."
          },
          "shelters": {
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
                "capacity": {
                  "type": "number"
                },
                "occupants": {
                  "type": "number"
                },
                "supplies": {
                  "type": "string",
                  "enum": [
                    "critical",
                    "low",
                    "ok"
                  ]
                }
              },
              "required": [
                "id",
                "nom",
                "ville",
                "capacity",
                "occupants",
                "supplies"
              ]
            },
            "description": "Les abris rattachés à l'opération (ADR 0036) : où vont ses sinistrés, et ce qu'il reste de place."
          },
          "personnel": {
            "type": "number"
          },
          "ambulances": {
            "type": "number"
          },
          "helicopteres": {
            "type": "number"
          }
        },
        "required": [
          "units",
          "hospitals",
          "shelters",
          "personnel",
          "ambulances",
          "helicopteres"
        ]
      },
      "posts": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/DeployedPost"
        },
        "description": "Qui conduit l'opération (lot V-2)."
      },
      "missions": {
        "type": "object",
        "properties": {
          "total": {
            "type": "number"
          },
          "open": {
            "type": "number"
          },
          "byState": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "byKind": {
            "type": "object",
            "properties": {},
            "additionalProperties": {
              "type": "number"
            }
          },
          "latest": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "kind": {
                  "type": "string"
                },
                "state": {
                  "type": "string"
                },
                "label": {
                  "type": "string"
                },
                "issuedAt": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "kind",
                "state",
                "label",
                "issuedAt"
              ]
            }
          }
        },
        "required": [
          "total",
          "open",
          "byState",
          "byKind",
          "latest"
        ]
      },
      "subIncidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SubIncident"
        }
      },
      "timeline": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FeedItem"
        },
        "description": "Le fil de CETTE opération — sur le champ `incidentId`, pas sur le texte."
      }
    },
    "required": [
      "incident",
      "casualties",
      "engagement",
      "posts",
      "missions",
      "subIncidents",
      "timeline"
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
  "IncidentFacts": {
    "description": "Ce que le registre sait d'un incident.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "open": {
        "type": "boolean"
      },
      "type": {
        "type": "string"
      },
      "sev": {
        "type": "string"
      },
      "region": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "label",
      "open",
      "type",
      "sev",
      "region"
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
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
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
    "description": "Un poste posé sur la carte d'une opération : un PC (opérationnel, tactique,\nFAR), une équipe du PC tactique, un abri ou un parc d'équipement, à un point\nprécis.\n\nUn poste désigne une INSTANCE, jamais une nature : ce compte-ci (déployé à la\npose, sauf celui du PC opérationnel, qui tient toute la région) ou cette\nentité-ci (un abri, un parc). Une instance n'est posée qu'une fois.",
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
          "equipment",
          "far_chef",
          "pco_operations",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "shelter"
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
        "description": "Compte qui tient un PC ou une équipe."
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
      "military": {
        "type": "boolean",
        "description": "Un militaire : compté dans `Incident.militaryLosses`, pas dans le bilan ; un compte civil ne reçoit pas cette fiche."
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
        "description": "Blessé : établissement d'évacuation ; il reste écrit s'il y meurt."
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
      "namesHidden": {
        "type": "boolean",
        "description": "Le compte ne lit pas les noms : ils ne sont pas dans cette réponse (`names.ts`)."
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
  "InventoryBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "movements": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MovementView"
        },
        "description": "Les mouvements les plus récents d'abord (au plus 500)."
      },
      "total": {
        "type": "number",
        "description": "Mouvements gardés au journal."
      },
      "canRecord": {
        "type": "boolean",
        "description": "Le compte peut inscrire un mouvement."
      },
      "park": {
        "type": "string",
        "nullable": true,
        "description": "Le seul parc (identifiant d'unité) où il peut inscrire ; `null` : tous."
      },
      "parks": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ParkView"
        },
        "description": "Les parcs de la station avec leur nom, triés : de quoi nommer le parc du\ncompte et les destinations d'un transfert, même pour un compte qui ne lit\npas le référentiel des unités."
      }
    },
    "required": [
      "movements",
      "total",
      "canRecord",
      "park",
      "parks"
    ]
  },
  "InvitationView": {
    "type": "object",
    "properties": {
      "channelId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "audience": {
        "$ref": "#/components/schemas/Audience"
      },
      "by": {
        "$ref": "#/components/schemas/Person"
      },
      "at": {
        "type": "string"
      },
      "members": {
        "type": "number"
      }
    },
    "required": [
      "channelId",
      "name",
      "audience",
      "by",
      "at",
      "members"
    ]
  },
  "LastMessage": {
    "description": "Le dernier message d'un canal, pour la liste.",
    "type": "object",
    "properties": {
      "id": {
        "type": "number"
      },
      "at": {
        "type": "string"
      },
      "author": {
        "type": "string"
      },
      "who": {
        "type": "string"
      },
      "txt": {
        "type": "string"
      },
      "attachment": {
        "type": "boolean"
      },
      "deleted": {
        "type": "boolean"
      },
      "event": {
        "type": "string",
        "enum": [
          "closed",
          "created",
          "handed",
          "joined",
          "left",
          "removed",
          "renamed"
        ]
      },
      "flash": {
        "type": "boolean"
      }
    },
    "required": [
      "id",
      "at",
      "who",
      "txt",
      "attachment",
      "deleted"
    ]
  },
  "LeadCandidate": {
    "description": "Un compte qu'on peut désigner : ce que la fenêtre de création en montre.",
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
          "type": "string",
          "enum": [
            "admin",
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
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
  "LngLat": {
    "description": "Longitude, latitude.",
    "type": "array",
    "items": {
      "type": "number"
    },
    "minItems": 2,
    "maxItems": 2
  },
  "Load": {
    "description": "Une capacité et ce qui en est pris.",
    "type": "object",
    "properties": {
      "total": {
        "type": "number"
      },
      "used": {
        "type": "number"
      }
    },
    "required": [
      "total",
      "used"
    ]
  },
  "LogEntryView": {
    "description": "Une ligne telle que l'écran la reçoit.",
    "type": "object",
    "properties": {
      "mayAmend": {
        "type": "boolean",
        "description": "Ce compte peut la corriger et la rayer."
      },
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "L'heure de l'événement ou de l'action (ISO 8601), pas celle de la saisie."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "side": {
        "$ref": "#/components/schemas/LogSide"
      },
      "source": {
        "type": "string",
        "description": "D'où on le tient : « Radio, équipe de Tizi N'Test »."
      },
      "byRole": {
        "type": "string"
      },
      "audience": {
        "type": "string",
        "enum": [
          "all",
          "side"
        ]
      },
      "n": {
        "type": "number",
        "description": "Son numéro dans la main courante de son opération."
      },
      "recordedAt": {
        "type": "string",
        "description": "Heure de la saisie (ISO 8601)."
      },
      "revisions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LogRevision"
        },
        "description": "De la plus ancienne à la plus récente."
      },
      "struck": {
        "$ref": "#/components/schemas/LogStrike"
      },
      "event": {
        "type": "string",
        "description": "Ce qui s'est passé."
      },
      "action": {
        "type": "string",
        "description": "Ce qui a été fait, ou décidé."
      }
    },
    "required": [
      "mayAmend",
      "id",
      "incidentId",
      "at",
      "by",
      "byName",
      "side",
      "byRole",
      "audience",
      "n",
      "recordedAt"
    ]
  },
  "LogRevision": {
    "description": "Ce que la ligne disait avant une correction, et qui l'a corrigée.",
    "type": "object",
    "properties": {
      "revisedAt": {
        "type": "string",
        "description": "Heure de la correction (ISO 8601)."
      },
      "revisedBy": {
        "type": "string"
      },
      "revisedByName": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "L'heure de l'événement ou de l'action (ISO 8601), pas celle de la saisie."
      },
      "event": {
        "type": "string",
        "description": "Ce qui s'est passé."
      },
      "action": {
        "type": "string",
        "description": "Ce qui a été fait, ou décidé."
      },
      "source": {
        "type": "string",
        "description": "D'où on le tient : « Radio, équipe de Tizi N'Test »."
      }
    },
    "required": [
      "revisedAt",
      "revisedBy",
      "revisedByName",
      "at"
    ]
  },
  "LogSide": {
    "type": "string",
    "enum": [
      "civil",
      "military"
    ]
  },
  "LogStrike": {
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "reason": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "by",
      "byName",
      "reason"
    ]
  },
  "LogbookView": {
    "type": "object",
    "properties": {
      "incidentId": {
        "type": "string"
      },
      "entries": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LogEntryView"
        },
        "description": "De la plus récente à la plus ancienne, à l'heure des faits."
      },
      "writes": {
        "type": "boolean",
        "description": "Ce compte y inscrit une ligne."
      }
    },
    "required": [
      "incidentId",
      "entries",
      "writes"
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
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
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
      "grade": {
        "type": "string",
        "description": "Le grade et l'arme, qui se lisent devant le nom."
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
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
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
        "type": "string",
        "description": "Le grade seul, tel que l'administrateur le choisit."
      },
      "arme": {
        "type": "string",
        "enum": [
          "air",
          "artillerie",
          "blindes",
          "gendarmerie",
          "genie",
          "infanterie",
          "intendance",
          "marine",
          "materiel",
          "parachutistes",
          "sante",
          "train",
          "transmissions"
        ]
      },
      "title": {
        "type": "string",
        "description": "Le grade et l'arme, comme ils se lisent devant le nom : « Colonel d'infanterie »."
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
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
        "type": "boolean",
        "description": "Session ouverte ET compte actif dans les dernières minutes (voir `PRESENCE_WINDOW_MS`)."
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
  "MeansAnsweredNotice": {
    "description": "Ce que devient une demande, pour celui qui l'a faite et ceux qui l'ont transmise.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "means_answered"
        ]
      },
      "needId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "outcome": {
        "type": "string",
        "enum": [
          "arrived",
          "convoy",
          "forwarded",
          "refused",
          "reopened",
          "served",
          "settled"
        ],
        "description": "`served` : une unité part ; `convoy` : un convoi part ; `arrived` : ils sont là ; `reopened` : ils n'iront pas, la demande attend de nouveau."
      },
      "detail": {
        "type": "string",
        "description": "L'unité ou le convoi, ce qui a été fait, le niveau à qui elle est transmise, ou le motif du refus."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "needId",
      "incidentId",
      "label",
      "outcome",
      "detail",
      "id",
      "at"
    ]
  },
  "MeansDirectoryView": {
    "description": "La recherche des moyens.",
    "type": "object",
    "properties": {
      "vehicles": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VehicleCard"
        }
      },
      "stock": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/StockEntry"
        }
      },
      "open": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        },
        "description": "Les engagements ouverts de véhicules et de matériel."
      },
      "canAssign": {
        "type": "boolean"
      },
      "canRelease": {
        "type": "boolean"
      },
      "reliefHours": {
        "type": "number",
        "description": "Seuil de relève, en heures."
      },
      "incidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IncidentFacts"
        },
        "description": "Les incidents ouverts que le compte voit (destinations d'un engagement)."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HolderFacts"
        },
        "description": "Les entités de la station (nommer, filtrer)."
      }
    },
    "required": [
      "vehicles",
      "stock",
      "open",
      "canAssign",
      "canRelease",
      "reliefHours",
      "incidents",
      "holders"
    ]
  },
  "MeansKind": {
    "type": "string",
    "enum": [
      "hospital",
      "morgue",
      "shelter",
      "unit"
    ]
  },
  "MeansNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "means"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "folded",
          "opened",
          "shared"
        ]
      },
      "means": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "meansId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "means",
      "meansId",
      "name",
      "incidentId",
      "byName",
      "id",
      "at"
    ]
  },
  "MeansOverdueNotice": {
    "description": "Une demande est restée sans réponse passé son délai : le niveau au-dessus est alerté.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "means_overdue"
        ]
      },
      "needId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "urgency": {
        "type": "string"
      },
      "level": {
        "type": "string",
        "description": "Où elle attend : `hospital`, `pct`, `far`, `coia` ou `pco`."
      },
      "minutes": {
        "type": "number",
        "description": "Le délai passé, en minutes."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "needId",
      "incidentId",
      "label",
      "urgency",
      "level",
      "minutes",
      "id",
      "at"
    ]
  },
  "MeansRequestedNotice": {
    "description": "Une demande arrive à ce compte : au chef du PC où elle attend et à la cellule\nque sa nature désigne (ADR 0045) ; pour un concours, « le COIA est dans la boucle ».",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "means_requested"
        ]
      },
      "needId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "urgency": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ],
        "description": "Le côté qui demande."
      },
      "byName": {
        "type": "string",
        "description": "Qui demande : le nom d'un compte, ou celui de l'entité au nom de laquelle son responsable demande."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "needId",
      "incidentId",
      "label",
      "urgency",
      "from",
      "byName",
      "id",
      "at"
    ]
  },
  "MeansShare": {
    "description": "Un moyen militaire que le PC FAR laisse voir aux civils d'un incident.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "id": {
        "type": "string"
      },
      "by": {
        "type": "string",
        "description": "Matricule de celui qui a partagé, et l'heure du serveur (ISO 8601)."
      },
      "at": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "by",
      "at"
    ]
  },
  "MemberView": {
    "description": "Une fiche telle que l'écran la reçoit : sans le marqueur de démonstration.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "`PE-n`."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RosterEvent"
        }
      },
      "grade": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "available",
          "deployed",
          "rest",
          "unavailable"
        ]
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "category": {
        "type": "string",
        "enum": [
          "command",
          "forensic",
          "logistics",
          "medical",
          "paramedical",
          "rescue",
          "social",
          "support",
          "technical"
        ]
      },
      "fonction": {
        "type": "string"
      },
      "spec": {
        "type": "string"
      },
      "skills": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Compétences et qualifications (« PSE2 », « Permis PL », « Anglais »…), sans doublon."
      },
      "phone": {
        "type": "string"
      },
      "engagement": {
        "allOf": [
          {
            "$ref": "#/components/schemas/CardEngagement"
          }
        ],
        "nullable": true,
        "description": "Engagement en cours ; `null` quand la fiche est libre."
      }
    },
    "required": [
      "id",
      "history",
      "grade",
      "note",
      "status",
      "createdAt",
      "updatedAt",
      "holderKind",
      "holderId",
      "matricule",
      "nom",
      "category",
      "fonction",
      "spec",
      "skills",
      "phone",
      "engagement"
    ]
  },
  "MembersView": {
    "description": "La liste nominative d'une entité.",
    "type": "object",
    "properties": {
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "holderName": {
        "type": "string"
      },
      "declared": {
        "type": "number",
        "description": "L'effectif que l'entité déclare (un nombre, tenu par sa fiche)."
      },
      "members": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MemberView"
        },
        "description": "Par disponibilité (déployés d'abord), puis par nom."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HolderRef"
        },
        "description": "Les entités de même nature, triées par nom (destinations d'une mutation)."
      },
      "canAdd": {
        "type": "boolean"
      },
      "canEdit": {
        "type": "boolean"
      },
      "canRemove": {
        "type": "boolean"
      }
    },
    "required": [
      "holderKind",
      "holderId",
      "holderName",
      "declared",
      "members",
      "holders",
      "canAdd",
      "canEdit",
      "canRemove"
    ]
  },
  "MessageAttachment": {
    "description": "La fiche d'une pièce jointe ; le fichier vit sur le disque de la station.",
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
  "MessageHit": {
    "type": "object",
    "properties": {
      "channel": {
        "$ref": "#/components/schemas/ChannelView"
      },
      "message": {
        "$ref": "#/components/schemas/MessageView"
      }
    },
    "required": [
      "channel",
      "message"
    ]
  },
  "MessageView": {
    "description": "Un message tel qu'un compte le lit.",
    "type": "object",
    "properties": {
      "id": {
        "type": "number"
      },
      "at": {
        "type": "string"
      },
      "author": {
        "type": "string"
      },
      "who": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "txt": {
        "type": "string"
      },
      "attachment": {
        "$ref": "#/components/schemas/MessageAttachment"
      },
      "sharedFrom": {
        "type": "string"
      },
      "event": {
        "type": "string",
        "enum": [
          "closed",
          "created",
          "handed",
          "joined",
          "left",
          "removed",
          "renamed"
        ]
      },
      "flash": {
        "$ref": "#/components/schemas/FlashCount"
      },
      "deletedAt": {
        "type": "string",
        "description": "Supprimé par son auteur. Le texte n'est rendu qu'au superadministrateur."
      }
    },
    "required": [
      "id",
      "at",
      "who",
      "initials",
      "txt"
    ]
  },
  "Milestone": {
    "description": "Jalon franchi, horodaté et attribué.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "enum": [
          "en_route",
          "handover",
          "on_site"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      }
    },
    "required": [
      "key",
      "at",
      "by"
    ]
  },
  "MilitaryLosses": {
    "description": "Les pertes militaires d'une opération, comptées à part du bilan (réponse 70, ADR 0050).",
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
    ]
  },
  "MissingSitrepView": {
    "description": "Un retard tel que l'écran le reçoit : qui en répond, et la dernière relance (ADR 0075).",
    "type": "object",
    "properties": {
      "holders": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les noms de ceux qui répondent de l'entité."
      },
      "reminder": {
        "$ref": "#/components/schemas/SitrepReminder"
      },
      "entityKind": {
        "type": "string",
        "enum": [
          "field_hospital",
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
      "holders",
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
          "$ref": "#/components/schemas/MissingSitrepView"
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
  "MissionList": {
    "description": "Liste de missions, telle que les routes de lecture la servent.",
    "type": "object",
    "properties": {
      "missions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MissionView"
        }
      }
    },
    "required": [
      "missions"
    ]
  },
  "MissionPayload": {
    "description": "Charge utile propre au `kind`. Union discriminée : le compilateur refuse de\nlire un champ d'ordre sur une demande.",
    "anyOf": [
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "order"
            ]
          },
          "unitId": {
            "type": "string"
          },
          "note": {
            "type": "string"
          },
          "etaMin": {
            "type": "number"
          }
        },
        "required": [
          "kind",
          "unitId"
        ]
      },
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "task"
            ]
          },
          "unitId": {
            "type": "string"
          },
          "zone": {
            "type": "string"
          },
          "note": {
            "type": "string"
          },
          "etaMin": {
            "type": "number"
          }
        },
        "required": [
          "kind",
          "unitId"
        ]
      },
      {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "resource_request"
            ]
          },
          "capability": {
            "type": "string"
          },
          "urgency": {
            "type": "string",
            "enum": [
              "high",
              "low",
              "medium"
            ]
          },
          "note": {
            "type": "string"
          }
        },
        "required": [
          "kind",
          "capability",
          "urgency"
        ]
      }
    ]
  },
  "MissionSnapshot": {
    "description": "Forme sérialisable — le seul format qui traverse les frontières\n(persistance, HTTP, événements).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "order",
          "resource_request",
          "task"
        ]
      },
      "incidentId": {
        "type": "string",
        "description": "Incident de rattachement : TOUTE mission est ancrée à un incident."
      },
      "label": {
        "type": "string"
      },
      "from": {
        "$ref": "#/components/schemas/Party"
      },
      "to": {
        "$ref": "#/components/schemas/Party"
      },
      "state": {
        "type": "string",
        "enum": [
          "accepted",
          "cancelled",
          "completed",
          "declined",
          "in_progress",
          "issued"
        ]
      },
      "milestones": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Milestone"
        }
      },
      "reason": {
        "type": "string",
        "description": "Motif — obligatoire au refus et à l'annulation."
      },
      "payload": {
        "$ref": "#/components/schemas/MissionPayload"
      },
      "binding": {
        "type": "boolean",
        "description": "Un ordre militaire : il ne se refuse pas, il se discute par un empêchement."
      },
      "impediments": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Impediment"
        },
        "description": "Les empêchements signalés, le dernier à la fin."
      },
      "arrival": {
        "$ref": "#/components/schemas/Arrival"
      },
      "radio": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RadioReport"
        },
        "description": "Les réponses de l'unité notées par un poste qui l'a eue à la radio."
      },
      "issuedAt": {
        "type": "string"
      },
      "acceptedAt": {
        "type": "string",
        "description": "Acceptation par le destinataire (ISO 8601) : avec l'émission et les\njalons, elle mesure les délais d'intervention. Absente tant que la\nmission n'est pas acceptée, et sur les missions d'avant qu'on la note."
      },
      "updatedAt": {
        "type": "string"
      },
      "seeded": {
        "type": "boolean",
        "description": "Fait partie du jeu de démonstration ; tombe au premier geste d'un opérateur."
      }
    },
    "required": [
      "id",
      "kind",
      "incidentId",
      "label",
      "from",
      "to",
      "state",
      "milestones",
      "payload",
      "issuedAt",
      "updatedAt"
    ]
  },
  "MissionView": {
    "description": "Une mission et ce que ce compte peut en faire, à l'instant.",
    "type": "object",
    "properties": {
      "gestures": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "accept",
            "cancel",
            "complete",
            "confirm_arrival",
            "decide",
            "decline",
            "impede",
            "milestone",
            "relay",
            "take"
          ]
        }
      },
      "nextAnswer": {
        "type": "string",
        "enum": [
          "accepted",
          "completed",
          "en_route",
          "on_site"
        ],
        "description": "Ce que l'unité a maintenant à dire, quand ce compte peut le noter pour elle (geste `relay`)."
      },
      "id": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "order",
          "resource_request",
          "task"
        ]
      },
      "incidentId": {
        "type": "string",
        "description": "Incident de rattachement : TOUTE mission est ancrée à un incident."
      },
      "label": {
        "type": "string"
      },
      "from": {
        "$ref": "#/components/schemas/Party"
      },
      "to": {
        "$ref": "#/components/schemas/Party"
      },
      "state": {
        "type": "string",
        "enum": [
          "accepted",
          "cancelled",
          "completed",
          "declined",
          "in_progress",
          "issued"
        ]
      },
      "milestones": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Milestone"
        }
      },
      "reason": {
        "type": "string",
        "description": "Motif — obligatoire au refus et à l'annulation."
      },
      "payload": {
        "$ref": "#/components/schemas/MissionPayload"
      },
      "binding": {
        "type": "boolean",
        "description": "Un ordre militaire : il ne se refuse pas, il se discute par un empêchement."
      },
      "impediments": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Impediment"
        },
        "description": "Les empêchements signalés, le dernier à la fin."
      },
      "arrival": {
        "$ref": "#/components/schemas/Arrival"
      },
      "radio": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RadioReport"
        },
        "description": "Les réponses de l'unité notées par un poste qui l'a eue à la radio."
      },
      "issuedAt": {
        "type": "string"
      },
      "acceptedAt": {
        "type": "string",
        "description": "Acceptation par le destinataire (ISO 8601) : avec l'émission et les\njalons, elle mesure les délais d'intervention. Absente tant que la\nmission n'est pas acceptée, et sur les missions d'avant qu'on la note."
      },
      "updatedAt": {
        "type": "string"
      },
      "seeded": {
        "type": "boolean",
        "description": "Fait partie du jeu de démonstration ; tombe au premier geste d'un opérateur."
      }
    },
    "required": [
      "gestures",
      "id",
      "kind",
      "incidentId",
      "label",
      "from",
      "to",
      "state",
      "milestones",
      "payload",
      "issuedAt",
      "updatedAt"
    ]
  },
  "MonthFact": {
    "description": "Un mois du calendrier, et les opérations déclarées par nature.",
    "type": "object",
    "properties": {
      "month": {
        "type": "string",
        "description": "« 2026-11 »."
      },
      "types": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string"
            },
            "operations": {
              "type": "number"
            }
          },
          "required": [
            "type",
            "operations"
          ]
        }
      }
    },
    "required": [
      "month",
      "types"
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
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ],
        "description": "Tenu par un militaire ou par un civil. Absent : celui de l'établissement de\nrattachement ; une morgue mobile est militaire, un autre site est civil."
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
      "lead": {
        "$ref": "#/components/schemas/EntityLead"
      },
      "validates": {
        "type": "boolean",
        "description": "Le compte qui lit valide-t-il l'identité et la remise des corps de ce site ? Posé à la lecture, jamais enregistré."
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
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
      "idAuthority": {
        "type": "string",
        "enum": [
          "forensic_police",
          "prosecutor"
        ],
        "description": "L'autorité qui a signé l'identité, et la référence de son acte (nom du signataire, numéro du procès-verbal)."
      },
      "idAuthorityRef": {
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
        "$ref": "#/components/schemas/BodyOrigin"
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
      },
      "namesHidden": {
        "type": "boolean",
        "description": "Le compte ne lit pas les noms : ils ne sont pas dans cette réponse (`names.ts`)."
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
  "MovementPosition": {
    "description": "La position du moment d'un mouvement en route, et d'où elle vient.",
    "type": "object",
    "properties": {
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2
      },
      "at": {
        "type": "string"
      },
      "source": {
        "type": "string",
        "enum": [
          "estimate",
          "report",
          "tracker"
        ],
        "description": "`tracker` : un boîtier ; `report` : un point de situation ; `estimate` : calculée à l'heure, le long de l'itinéraire suivi ou en ligne droite."
      }
    },
    "required": [
      "ll",
      "at",
      "source"
    ]
  },
  "MovementReading": {
    "type": "object",
    "properties": {
      "progress": {
        "type": "number",
        "description": "0 à 100 ; un mouvement en route plafonne à 99 tant que son arrivée n'est pas déclarée."
      },
      "progressBasis": {
        "type": "string",
        "enum": [
          "none",
          "position",
          "time"
        ],
        "description": "Sur quoi l'avancement repose : la distance restante, ou le temps écoulé."
      },
      "etaMin": {
        "type": "number",
        "description": "Minutes avant l'arrivée attendue (la durée prévue avant le départ, 0 une fois arrivé ou annulé)."
      },
      "delayMin": {
        "type": "number",
        "description": "Minutes de retard sur l'arrivée prévue au départ."
      },
      "overdue": {
        "type": "boolean",
        "description": "En route, l'heure d'arrivée attendue est passée."
      },
      "position": {
        "allOf": [
          {
            "$ref": "#/components/schemas/MovementPosition"
          }
        ],
        "nullable": true,
        "description": "En route seulement."
      }
    },
    "required": [
      "progress",
      "progressBasis",
      "etaMin",
      "delayMin",
      "overdue",
      "position"
    ]
  },
  "MovementVehicle": {
    "description": "Un véhicule d'un mouvement, tel que l'écran le nomme.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "plate": {
        "type": "string"
      },
      "kind": {
        "type": "string"
      },
      "unitName": {
        "type": "string"
      },
      "found": {
        "type": "boolean",
        "description": "Le véhicule est encore au parc (il a pu en être retiré depuis)."
      }
    },
    "required": [
      "id",
      "plate",
      "kind",
      "unitName",
      "found"
    ]
  },
  "MovementView": {
    "description": "Un mouvement tel que l'écran le reçoit : sans le marqueur de démonstration.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "`MV-n`, dans l'ordre d'inscription."
      },
      "incidentId": {
        "type": "string",
        "nullable": true,
        "description": "Sortie : l'incident pour lequel le matériel part, s'il y en a un."
      },
      "note": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "unitId": {
        "type": "string",
        "description": "Le parc dont le stock a varié : celui qui reçoit pour une entrée, celui qui envoie sinon."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "description": "D'où vient le matériel, tel qu'affiché."
      },
      "to": {
        "type": "string",
        "description": "Où il va, tel qu'affiché."
      },
      "qty": {
        "type": "number",
        "description": "Quantité déplacée, toujours positive (pour une correction : l'écart)."
      },
      "type": {
        "type": "string",
        "enum": [
          "adjust",
          "in",
          "out",
          "transfer"
        ]
      },
      "cause": {
        "type": "string",
        "enum": [
          "count",
          "created",
          "removed"
        ],
        "nullable": true,
        "description": "Correction seulement : sa cause. `null` pour les trois autres natures."
      },
      "itemId": {
        "type": "string",
        "description": "L'article dont le stock a varié (celui du parc de départ pour un transfert)."
      },
      "item": {
        "type": "string",
        "description": "Sa désignation au moment du mouvement (l'article peut changer de nom ou sortir du parc)."
      },
      "cat": {
        "type": "string"
      },
      "unitName": {
        "type": "string"
      },
      "delta": {
        "type": "number",
        "description": "Variation du stock de l'article, signée (+ entrée, − sortie et transfert, ± correction)."
      },
      "stockAfter": {
        "type": "number",
        "description": "Stock de l'article après le mouvement."
      },
      "toUnitId": {
        "type": "string",
        "nullable": true,
        "description": "Transfert : le parc qui reçoit."
      },
      "toUnitName": {
        "type": "string",
        "nullable": true
      },
      "toItemId": {
        "type": "string",
        "nullable": true,
        "description": "Transfert : l'article qui a reçu (créé s'il n'existait pas)."
      }
    },
    "required": [
      "id",
      "incidentId",
      "note",
      "at",
      "unitId",
      "by",
      "byName",
      "from",
      "to",
      "qty",
      "type",
      "cause",
      "itemId",
      "item",
      "cat",
      "unitName",
      "delta",
      "stockAfter",
      "toUnitId",
      "toUnitName",
      "toItemId"
    ]
  },
  "MyAccess": {
    "description": "Le compte de la session : son rôle, ses droits, et tout ce qu'il tient.",
    "type": "object",
    "properties": {
      "held": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HeldEntity"
        },
        "description": "Les entités du compte, nommées ; celle de la session est dans `scope`. Vide pour qui n'en tient pas."
      },
      "grade": {
        "type": "string",
        "description": "Le grade et l'arme, qui se lisent devant le nom."
      },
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
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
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
      "held",
      "sub",
      "username",
      "role",
      "permissions"
    ]
  },
  "MyTracker": {
    "description": "Le partage de position du compte connecté — `null` s'il n'en a déclaré aucun.",
    "type": "object",
    "properties": {
      "tracker": {
        "allOf": [
          {
            "$ref": "#/components/schemas/TrackerView"
          }
        ],
        "nullable": true
      }
    },
    "required": [
      "tracker"
    ]
  },
  "NeedAssignment": {
    "description": "Ce qui sert le besoin : l'unité engagée, ou le convoi.",
    "type": "object",
    "properties": {
      "unitId": {
        "type": "string",
        "description": "Vide quand c'est un convoi."
      },
      "unitName": {
        "type": "string",
        "description": "Nom de l'unité au moment de l'engagement."
      },
      "missionId": {
        "type": "string",
        "description": "L'ordre émis vers l'unité (mission « M-… ») ; vide pour un convoi."
      },
      "convoy": {
        "$ref": "#/components/schemas/NeedConvoy"
      },
      "etaAt": {
        "type": "string",
        "nullable": true,
        "description": "Quand il est attendu, si on l'a dit."
      },
      "arrivedAt": {
        "type": "string",
        "nullable": true,
        "description": "Arrivé sur place : la demande est satisfaite."
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "unitId",
      "unitName",
      "missionId",
      "etaAt",
      "arrivedAt",
      "at",
      "by",
      "byName"
    ]
  },
  "NeedConvoy": {
    "description": "Le convoi qui sert le besoin.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "« TR-<n> »."
      },
      "label": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "label"
    ]
  },
  "NeedEntity": {
    "description": "L'entité au nom de laquelle un responsable demande ; son nom est celui du moment de la demande.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/NeedEntityKind"
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "name"
    ]
  },
  "NeedEntityKind": {
    "description": "Les entités qui demandent en leur nom : celles qu'un compte responsable tient.",
    "type": "string",
    "enum": [
      "equipment",
      "field_hospital",
      "hospital",
      "morgue",
      "shelter",
      "unit"
    ]
  },
  "NeedEvent": {
    "description": "Un geste sur le besoin.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/NeedEventKind"
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "unitId": {
        "type": "string",
        "description": "Unité engagée (servi) ou dont l'ordre est tombé (revenu dans la file)."
      },
      "missionId": {
        "type": "string",
        "description": "L'ordre émis (servi) ou tombé (revenu dans la file)."
      },
      "convoy": {
        "$ref": "#/components/schemas/NeedConvoy"
      },
      "cause": {
        "type": "string",
        "enum": [
          "cancelled",
          "declined"
        ],
        "description": "Pourquoi le besoin est revenu dans la file."
      },
      "level": {
        "type": "string",
        "enum": [
          "coia",
          "far",
          "hospital",
          "pco",
          "pct"
        ],
        "description": "À qui la demande est transmise, ou qui IRIS alerte ; à la création, le premier niveau."
      },
      "note": {
        "type": "string",
        "description": "Motif : de l'engagement, du règlement, de l'annulation, ou du refus de l'unité."
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "NeedEventKind": {
    "description": "Nature d'un geste de l'historique.",
    "type": "string",
    "enum": [
      "alerted",
      "arrived",
      "cancelled",
      "created",
      "forwarded",
      "reopened",
      "served",
      "settled"
    ]
  },
  "NeedHospital": {
    "description": "L'hôpital de rattachement qui répond d'abord aux demandes de son hôpital de campagne.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "name"
    ]
  },
  "NeedKind": {
    "description": "Nature du besoin : vivres et matériel, évacuation sanitaire, moyens médicaux, unités, places d'abri. Elle désigne la cellule qui le traite.",
    "type": "string",
    "enum": [
      "evac",
      "logistics",
      "medical",
      "shelter",
      "unit"
    ]
  },
  "NeedSide": {
    "description": "Les deux côtés d'une demande (`shared/sides.ts`) : le PC FAR et le COIA\nservent un besoin avec des moyens militaires, le PC opérationnel avec des\nmoyens civils.",
    "type": "string",
    "enum": [
      "civil",
      "military"
    ]
  },
  "NeedStatus": {
    "description": "Où en est le besoin : dans la file, servi par une unité, réglé sans unité, annulé.",
    "type": "string",
    "enum": [
      "cancelled",
      "open",
      "served",
      "settled"
    ]
  },
  "NeedSupply": {
    "description": "L'article du stock d'un hôpital de campagne que la demande veut regarnir\n(ADR 0056) : c'est par lui que l'arrivée se note, une fois la réponse reçue.",
    "type": "object",
    "properties": {
      "itemId": {
        "type": "string"
      },
      "qty": {
        "type": "number"
      }
    },
    "required": [
      "itemId",
      "qty"
    ]
  },
  "NeedUrgency": {
    "description": "Urgence, de la plus forte à la plus faible.",
    "type": "string",
    "enum": [
      "high",
      "medium",
      "urgent"
    ]
  },
  "NeedView": {
    "description": "Un besoin tel que l'écran le reçoit : sans le marqueur de démonstration, avec la nature de son incident.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "hospital": {
            "$ref": "#/components/schemas/NeedHospital"
          },
          "id": {
            "type": "string",
            "description": "« REQ-<n> », attribué par le serveur."
          },
          "incidentId": {
            "type": "string"
          },
          "kind": {
            "$ref": "#/components/schemas/NeedKind"
          },
          "history": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/NeedEvent"
            },
            "description": "Gestes, du plus ancien au plus récent."
          },
          "status": {
            "$ref": "#/components/schemas/NeedStatus"
          },
          "createdAt": {
            "type": "string",
            "description": "Création (ISO 8601) et auteur."
          },
          "by": {
            "type": "string"
          },
          "byName": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string",
            "description": "Dernier geste (ISO 8601)."
          },
          "from": {
            "$ref": "#/components/schemas/NeedSide"
          },
          "to": {
            "$ref": "#/components/schemas/NeedSide"
          },
          "level": {
            "type": "string",
            "enum": [
              "coia",
              "far",
              "hospital",
              "pco",
              "pct"
            ],
            "description": "Le niveau où elle attend, ou celui qui y a répondu."
          },
          "since": {
            "type": "string",
            "description": "Depuis quand elle attend à ce niveau (ISO 8601)."
          },
          "alertedAt": {
            "type": "string",
            "nullable": true,
            "description": "Quand IRIS a alerté le niveau au-dessus, faute de réponse ; `null` sinon."
          },
          "origin": {
            "type": "string",
            "enum": [
              "coia",
              "far",
              "hospital",
              "pco",
              "pct"
            ],
            "description": "Le PC qui l'a inscrite ; absent pour la demande d'une entité."
          },
          "entity": {
            "$ref": "#/components/schemas/NeedEntity"
          },
          "supply": {
            "$ref": "#/components/schemas/NeedSupply"
          },
          "urgency": {
            "$ref": "#/components/schemas/NeedUrgency"
          },
          "label": {
            "type": "string",
            "description": "Ce qui est demandé, et où (« Évacuation 14 blessés graves — Douar Tnirt »)."
          },
          "target": {
            "type": "array",
            "items": {
              "type": "number"
            },
            "minItems": 2,
            "maxItems": 2,
            "description": "Où servir le besoin [longitude, latitude]."
          },
          "cancelNote": {
            "type": "string",
            "description": "Motif de l'annulation ; vide tant que le besoin n'est pas annulé."
          },
          "settleNote": {
            "type": "string",
            "description": "Comment le besoin a été réglé sans unité ; vide sinon."
          }
        },
        "required": [
          "id",
          "incidentId",
          "kind",
          "history",
          "status",
          "createdAt",
          "by",
          "byName",
          "updatedAt",
          "from",
          "to",
          "level",
          "since",
          "alertedAt",
          "urgency",
          "label",
          "target",
          "cancelNote",
          "settleNote"
        ]
      },
      {
        "type": "object",
        "properties": {
          "served": {
            "allOf": [
              {
                "$ref": "#/components/schemas/ServiceView"
              }
            ],
            "nullable": true
          },
          "canReceive": {
            "type": "boolean",
            "description": "Ce compte l'attendait, et peut dire que le convoi est arrivé."
          },
          "incidentType": {
            "type": "string",
            "description": "Nature de l'incident (séisme, crue…), d'où la recommandation tire les capacités attendues."
          },
          "cell": {
            "type": "string",
            "enum": [
              "logistics",
              "medical",
              "operations"
            ],
            "description": "La cellule qui la traite à son niveau, selon sa nature."
          },
          "alertAt": {
            "type": "string",
            "nullable": true,
            "description": "Quand IRIS alertera le niveau au-dessus si personne ne répond ; `null` si c'est fait, ou si elle n'attend plus."
          },
          "canAnswer": {
            "type": "boolean",
            "description": "Ce compte y répond : il la règle, la refuse ou la transmet."
          },
          "canWithdraw": {
            "type": "boolean",
            "description": "Ce compte peut la retirer : c'est la sienne, ou celle de son PC."
          },
          "canServe": {
            "type": "boolean",
            "description": "Ce compte peut y affecter une unité."
          },
          "forwardTo": {
            "type": "string",
            "enum": [
              "coia",
              "far",
              "hospital",
              "pco",
              "pct"
            ],
            "nullable": true,
            "description": "À qui ce compte peut la transmettre ; `null` s'il n'y répond pas, ou si personne n'est au-dessus."
          }
        },
        "required": [
          "served",
          "canReceive",
          "incidentType",
          "cell",
          "alertAt",
          "canAnswer",
          "canWithdraw",
          "canServe",
          "forwardTo"
        ]
      }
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
      },
      {
        "$ref": "#/components/schemas/MeansRequestedNotice"
      },
      {
        "$ref": "#/components/schemas/MeansAnsweredNotice"
      },
      {
        "$ref": "#/components/schemas/MeansOverdueNotice"
      },
      {
        "$ref": "#/components/schemas/OrderNotice"
      },
      {
        "$ref": "#/components/schemas/WorkOrderNotice"
      },
      {
        "$ref": "#/components/schemas/CommandNotice"
      },
      {
        "$ref": "#/components/schemas/SignalNotice"
      },
      {
        "$ref": "#/components/schemas/BedNotice"
      },
      {
        "$ref": "#/components/schemas/SitrepNotice"
      },
      {
        "$ref": "#/components/schemas/SitrepDueNotice"
      },
      {
        "$ref": "#/components/schemas/PointNotice"
      },
      {
        "$ref": "#/components/schemas/BriefingNotice"
      },
      {
        "$ref": "#/components/schemas/IcsNotice"
      },
      {
        "$ref": "#/components/schemas/ArrivalNotice"
      },
      {
        "$ref": "#/components/schemas/AlertLevelNotice"
      },
      {
        "$ref": "#/components/schemas/RelativeNotice"
      },
      {
        "$ref": "#/components/schemas/ReleaseNotice"
      },
      {
        "$ref": "#/components/schemas/TracingNotice"
      },
      {
        "$ref": "#/components/schemas/ConvoyNotice"
      },
      {
        "$ref": "#/components/schemas/HazardNotice"
      },
      {
        "$ref": "#/components/schemas/WatchNotice"
      },
      {
        "$ref": "#/components/schemas/PlanNotice"
      },
      {
        "$ref": "#/components/schemas/MeansNotice"
      },
      {
        "$ref": "#/components/schemas/BodyNotice"
      },
      {
        "$ref": "#/components/schemas/ExerciseNotice"
      },
      {
        "$ref": "#/components/schemas/ChannelInviteNotice"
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
  "OperationReview": {
    "description": "Une opération passée ou en cours, telle que le lecteur la voit.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "title": {
        "type": "string"
      },
      "type": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "declaredAt": {
        "type": "string"
      },
      "closed": {
        "type": "boolean"
      },
      "firstOnSite": {
        "type": "number",
        "nullable": true,
        "description": "Minutes de la déclaration à la première unité sur zone ; `null` : aucune arrivée notée."
      },
      "lasted": {
        "type": "number",
        "nullable": true,
        "description": "Minutes de la déclaration à la clôture ; `null` tant qu'elle court."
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
          }
        },
        "required": [
          "dead",
          "injured",
          "missing"
        ],
        "nullable": true
      },
      "lesson": {
        "type": "object",
        "properties": {
          "text": {
            "type": "string"
          },
          "byName": {
            "type": "string"
          }
        },
        "required": [
          "text",
          "byName"
        ],
        "nullable": true
      }
    },
    "required": [
      "id",
      "title",
      "type",
      "region",
      "declaredAt",
      "closed",
      "firstOnSite",
      "lasted",
      "casualties",
      "lesson"
    ]
  },
  "OrderNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "order"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "assigned",
          "declined",
          "done",
          "impeded",
          "maintained",
          "on_site",
          "received",
          "released",
          "taken",
          "withdrawn"
        ]
      },
      "missionId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "unitId": {
        "type": "string"
      },
      "unit": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "L'objet de l'ordre, le motif de l'empêchement, la consigne, ou l'incident qui prend l'unité."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "missionId",
      "incidentId",
      "unitId",
      "unit",
      "byName",
      "id",
      "at"
    ]
  },
  "OrderSummary": {
    "description": "Indicateurs agrégés alimentant les tuiles de l'écran « Bons de travail ».",
    "type": "object",
    "properties": {
      "total": {
        "type": "number"
      },
      "open": {
        "type": "number",
        "description": "Bons ni terminés, ni vérifiés, ni annulés."
      },
      "inProgress": {
        "type": "number"
      },
      "overdue": {
        "type": "number",
        "description": "Bons dont l'échéance est passée sans que le travail soit fini."
      },
      "byStatus": {
        "type": "object",
        "properties": {
          "done": {
            "type": "number"
          },
          "requested": {
            "type": "number"
          },
          "approved": {
            "type": "number"
          },
          "assigned": {
            "type": "number"
          },
          "inprogress": {
            "type": "number"
          },
          "verified": {
            "type": "number"
          },
          "cancelled": {
            "type": "number"
          }
        },
        "required": [
          "done",
          "requested",
          "approved",
          "assigned",
          "inprogress",
          "verified",
          "cancelled"
        ]
      }
    },
    "required": [
      "total",
      "open",
      "inProgress",
      "overdue",
      "byStatus"
    ]
  },
  "OrderView": {
    "description": "Un bon tel qu'il est servi : l'opération que le lecteur ne voit pas se tait.",
    "type": "object",
    "properties": {
      "incidentElsewhere": {
        "type": "boolean"
      },
      "unit": {
        "type": "string",
        "description": "Le nom de l'unité qui exécute, tel qu'au jour du bon."
      },
      "id": {
        "type": "string"
      },
      "created": {
        "type": "string",
        "description": "L'ouverture (ISO 8601) ; même réserve."
      },
      "incidentId": {
        "type": "string",
        "description": "Incident de rattachement, si le bon découle d'une opération."
      },
      "damageId": {
        "type": "string",
        "description": "La fiche de dommage que ce travail remet en état (ADR 0095)."
      },
      "status": {
        "type": "string",
        "enum": [
          "approved",
          "assigned",
          "cancelled",
          "done",
          "inprogress",
          "requested",
          "verified"
        ]
      },
      "unitId": {
        "type": "string",
        "description": "L'unité elle-même. Absente des seuls bons écrits avant l'ADR 0066."
      },
      "updatedAt": {
        "type": "string",
        "description": "Dernière modification (ISO 8601) — utile au tri et à la synchronisation."
      },
      "subject": {
        "type": "string"
      },
      "assignee": {
        "type": "string",
        "description": "Exécutant nommé, ou chaîne vide tant qu'aucun n'est désigné."
      },
      "priority": {
        "type": "string",
        "enum": [
          "high",
          "low",
          "medium",
          "urgent"
        ]
      },
      "sla": {
        "type": "string",
        "description": "L'échéance (ISO 8601). Un bon écrit avant l'ADR 0066 porte encore un texte libre."
      },
      "openedBy": {
        "type": "string",
        "description": "Matricule de celui qui a ouvert le bon."
      },
      "cancelReason": {
        "type": "string",
        "description": "Motif d'annulation, renseigné uniquement à l'annulation."
      },
      "returnReason": {
        "type": "string",
        "description": "Ce que la logistique a trouvé à reprendre au contrôle ; tombe quand le travail est rendu de nouveau."
      }
    },
    "required": [
      "unit",
      "id",
      "created",
      "status",
      "updatedAt",
      "subject",
      "assignee",
      "priority",
      "sla"
    ]
  },
  "OrsecActivation": {
    "description": "Le plan est-il déclenché, depuis quand, par qui.",
    "type": "object",
    "properties": {
      "active": {
        "type": "boolean"
      },
      "since": {
        "type": "string",
        "description": "Dernier changement d'état (ISO 8601) ; absent si le plan n'a jamais été déclenché."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "active"
    ]
  },
  "OrsecBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "activation": {
        "$ref": "#/components/schemas/OrsecActivation"
      },
      "organisation": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/OrsecPost"
        }
      },
      "duty": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/OrsecPost"
        }
      },
      "journal": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/OrsecEntry"
        },
        "description": "Main courante, la plus récente d'abord, limitée aux `JOURNAL_PAGE` dernières."
      },
      "journalTotal": {
        "type": "number",
        "description": "Entrées dans la main courante en tout."
      },
      "canRecord": {
        "type": "boolean",
        "description": "Le compte peut consigner une décision (`orsec:create`)."
      },
      "canManage": {
        "type": "boolean",
        "description": "Le compte peut déclencher ou lever le plan (`orsec:update`)."
      },
      "canOrganise": {
        "type": "boolean",
        "description": "Le compte peut tenir l'organigramme et la permanence (`orsec_roster:update`)."
      }
    },
    "required": [
      "activation",
      "organisation",
      "duty",
      "journal",
      "journalTotal",
      "canRecord",
      "canManage",
      "canOrganise"
    ]
  },
  "OrsecEntry": {
    "description": "Une entrée de la main courante.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "kind": {
        "$ref": "#/components/schemas/OrsecEntryKind"
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "author": {
        "type": "string",
        "description": "Matricule de l'auteur."
      },
      "authorName": {
        "type": "string",
        "description": "Nom de l'auteur au moment de l'entrée."
      },
      "text": {
        "type": "string",
        "description": "Texte de la décision ; pour un plan du registre, sa référence et son nom\n(« PL-9 · Plan Inondation ») ; vide pour le plan ORSEC (l'écran le nomme)."
      }
    },
    "required": [
      "id",
      "kind",
      "at",
      "author",
      "authorName",
      "text"
    ]
  },
  "OrsecEntryKind": {
    "description": "Nature d'une entrée de la main courante : une décision, le déclenchement ou la levée du plan ORSEC, ou ce que fait un plan du registre.",
    "type": "string",
    "enum": [
      "activation",
      "decision",
      "plan_action",
      "plan_action_undone",
      "plan_activation",
      "plan_stand_down",
      "stand_down"
    ]
  },
  "OrsecPost": {
    "description": "Une fonction tenue par une personne (organigramme ou permanence).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "role": {
        "type": "string",
        "description": "La fonction (« Directeur des opérations de secours »)."
      },
      "name": {
        "type": "string",
        "description": "Qui la tient (« Gén. R. Alaoui »), en texte libre."
      },
      "echelon": {
        "type": "string",
        "enum": [
          "coia",
          "far",
          "interieur",
          "pco",
          "pct",
          "wali"
        ],
        "description": "Où la placer dans la chaîne de commandement ; absent pour une fonction hors chaîne, et dans la permanence."
      }
    },
    "required": [
      "id",
      "role",
      "name"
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
        "type": "string",
        "description": "Le grade et l'arme, comme ils se lisent devant le nom : « Colonel d'infanterie »."
      },
      "roles": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "admin",
            "coia",
            "far_chef",
            "far_logistique",
            "far_operations",
            "far_planification",
            "interieur",
            "pco_communication",
            "pco_logistique",
            "pco_operations",
            "pco_secretariat",
            "pco_technique",
            "pct_chef",
            "pct_logistique",
            "pct_operations",
            "pct_securite",
            "place_arme",
            "resp_equipment",
            "resp_field_hospital",
            "resp_hospital",
            "resp_mobile_morgue",
            "resp_morgue",
            "resp_shelter",
            "resp_unit",
            "strategic",
            "superadmin",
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
  "ParkView": {
    "description": "Un parc, et si ce compte y inscrit : celui de l'autre côté se lit, sans se modifier.",
    "type": "object",
    "properties": {
      "held": {
        "type": "boolean"
      },
      "unitId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      }
    },
    "required": [
      "held",
      "unitId",
      "name"
    ]
  },
  "Party": {
    "description": "Partie prenante d'une mission. `entity` cantonne la boucle à une entité\nprécise (unité U2, hôpital H4…) et sert la portée ABAC : c'est ce champ qui\npermet de dire « cette mission est pour VOUS » sans interroger l'annuaire.",
    "type": "object",
    "properties": {
      "role": {
        "type": "string",
        "description": "Rôle attendu du côté concerné (ex. « resp_unit », « pct_chef »)."
      },
      "userId": {
        "type": "string",
        "description": "Matricule, quand la partie est une personne nommée."
      },
      "entity": {
        "type": "string",
        "description": "Entité concernée (identifiant d'unité, d'hôpital, d'abri, de morgue)."
      }
    },
    "required": [
      "role"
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
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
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
  "Peak": {
    "description": "Le constat qui fait le niveau d'un aléa : où, quand, combien.",
    "type": "object",
    "properties": {
      "date": {
        "type": "string",
        "description": "Le jour de la valeur la plus forte (AAAA-MM-JJ)."
      },
      "from": {
        "type": "string",
        "description": "Le premier jour où ce niveau est atteint : d'ici là, il faut être prêt."
      },
      "province": {
        "type": "string",
        "description": "La province concernée."
      },
      "site": {
        "type": "string",
        "description": "Le point de rivière ou l'épicentre, quand il y en a un."
      },
      "measure": {
        "type": "string",
        "enum": [
          "discharge",
          "fire",
          "gust",
          "intensity",
          "rain",
          "snow",
          "tmax",
          "tmin"
        ]
      },
      "value": {
        "type": "number",
        "nullable": true,
        "description": "`null` : la source donne un niveau sans le chiffre."
      },
      "unit": {
        "type": "string",
        "enum": [
          "m",
          "m3/s"
        ],
        "description": "L'unité d'un oued : débit ou hauteur. Les autres mesures ont la leur."
      }
    },
    "required": [
      "date",
      "from",
      "province",
      "measure",
      "value"
    ]
  },
  "PeopleCount": {
    "description": "Les personnes des listes nominatives, selon leur disponibilité.",
    "type": "object",
    "properties": {
      "available": {
        "type": "number"
      },
      "deployed": {
        "type": "number"
      },
      "rest": {
        "type": "number"
      },
      "unavailable": {
        "type": "number"
      }
    },
    "required": [
      "available",
      "deployed",
      "rest",
      "unavailable"
    ]
  },
  "PeopleDirectoryView": {
    "description": "La recherche du personnel.",
    "type": "object",
    "properties": {
      "people": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PersonCard"
        },
        "description": "Toutes les personnes que le compte peut lire, par nom."
      },
      "open": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        },
        "description": "Les engagements ouverts de personnes."
      },
      "restricted": {
        "type": "boolean",
        "description": "Le compte ne lit que son entité (Responsable Unité)."
      },
      "canAssign": {
        "type": "boolean"
      },
      "canRelease": {
        "type": "boolean"
      },
      "reliefHours": {
        "type": "number",
        "description": "Seuil de relève, en heures."
      },
      "incidents": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IncidentFacts"
        },
        "description": "Les incidents ouverts que le compte voit (destinations d'un engagement)."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HolderFacts"
        },
        "description": "Les entités de la station (nommer, filtrer)."
      }
    },
    "required": [
      "people",
      "open",
      "restricted",
      "canAssign",
      "canRelease",
      "reliefHours",
      "incidents",
      "holders"
    ]
  },
  "PermissionName": {
    "description": "Une permission (`fonctionnalité:action`).",
    "type": "string",
    "enum": [
      "alert_level:archive",
      "alert_level:create",
      "alert_level:delete",
      "alert_level:update",
      "alert_level:view",
      "analytics:archive",
      "analytics:create",
      "analytics:delete",
      "analytics:update",
      "analytics:view",
      "assignments:archive",
      "assignments:create",
      "assignments:delete",
      "assignments:update",
      "assignments:view",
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
      "closure:archive",
      "closure:create",
      "closure:delete",
      "closure:update",
      "closure:view",
      "command:archive",
      "command:create",
      "command:delete",
      "command:update",
      "command:view",
      "comms:archive",
      "comms:create",
      "comms:delete",
      "comms:update",
      "comms:view",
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
      "exercises:archive",
      "exercises:create",
      "exercises:delete",
      "exercises:update",
      "exercises:view",
      "field_deployment:archive",
      "field_deployment:create",
      "field_deployment:delete",
      "field_deployment:update",
      "field_deployment:view",
      "flash:archive",
      "flash:create",
      "flash:delete",
      "flash:update",
      "flash:view",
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
      "identities:archive",
      "identities:create",
      "identities:delete",
      "identities:update",
      "identities:view",
      "incidents:archive",
      "incidents:create",
      "incidents:delete",
      "incidents:update",
      "incidents:view",
      "logbook:archive",
      "logbook:create",
      "logbook:delete",
      "logbook:update",
      "logbook:view",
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
      "morgue_deployment:archive",
      "morgue_deployment:create",
      "morgue_deployment:delete",
      "morgue_deployment:update",
      "morgue_deployment:view",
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
      "orsec_roster:archive",
      "orsec_roster:create",
      "orsec_roster:delete",
      "orsec_roster:update",
      "orsec_roster:view",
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
      "relatives:archive",
      "relatives:create",
      "relatives:delete",
      "relatives:update",
      "relatives:view",
      "releases:archive",
      "releases:create",
      "releases:delete",
      "releases:update",
      "releases:view",
      "reports:archive",
      "reports:create",
      "reports:delete",
      "reports:update",
      "reports:view",
      "scenarios:archive",
      "scenarios:create",
      "scenarios:delete",
      "scenarios:update",
      "scenarios:view",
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
      "signals:archive",
      "signals:create",
      "signals:delete",
      "signals:update",
      "signals:view",
      "sketches:archive",
      "sketches:create",
      "sketches:delete",
      "sketches:update",
      "sketches:view",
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
      "tracings:archive",
      "tracings:create",
      "tracings:delete",
      "tracings:update",
      "tracings:view",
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
      "unit_assignments:archive",
      "unit_assignments:create",
      "unit_assignments:delete",
      "unit_assignments:update",
      "unit_assignments:view",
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
  "Person": {
    "description": "Un compte tel que l'écran le nomme.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "initials": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "role": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      }
    },
    "required": [
      "matricule",
      "nom",
      "initials",
      "role",
      "side"
    ]
  },
  "PersonCard": {
    "description": "Une personne de la station (sans son historique).",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string"
      },
      "grade": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      },
      "category": {
        "$ref": "#/components/schemas/PersonCategoryName"
      },
      "fonction": {
        "type": "string"
      },
      "spec": {
        "type": "string"
      },
      "skills": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "phone": {
        "type": "string"
      },
      "status": {
        "$ref": "#/components/schemas/PersonStatusName"
      },
      "id": {
        "type": "string"
      },
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "holderName": {
        "type": "string"
      },
      "holderCity": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "engagement": {
        "allOf": [
          {
            "$ref": "#/components/schemas/CardEngagementFacts"
          }
        ],
        "nullable": true
      }
    },
    "required": [
      "matricule",
      "grade",
      "nom",
      "category",
      "fonction",
      "spec",
      "skills",
      "phone",
      "status",
      "id",
      "holderKind",
      "holderId",
      "holderName",
      "holderCity",
      "note",
      "createdAt",
      "updatedAt",
      "engagement"
    ]
  },
  "PersonCategoryName": {
    "type": "string",
    "enum": [
      "command",
      "forensic",
      "logistics",
      "medical",
      "paramedical",
      "rescue",
      "social",
      "support",
      "technical"
    ]
  },
  "PersonProfileView": {
    "description": "La fiche d'une personne : elle, son histoire, ses engagements.",
    "type": "object",
    "properties": {
      "person": {
        "allOf": [
          {
            "$ref": "#/components/schemas/PersonCard"
          },
          {
            "type": "object",
            "properties": {
              "history": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/CardEvent"
                }
              }
            },
            "required": [
              "history"
            ]
          }
        ]
      },
      "engagements": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        },
        "description": "Ses engagements, du plus récent au plus ancien."
      },
      "canAssign": {
        "type": "boolean"
      },
      "canRelease": {
        "type": "boolean"
      },
      "reliefHours": {
        "type": "number"
      }
    },
    "required": [
      "person",
      "engagements",
      "canAssign",
      "canRelease",
      "reliefHours"
    ]
  },
  "PersonStatusName": {
    "type": "string",
    "enum": [
      "available",
      "deployed",
      "rest",
      "unavailable"
    ]
  },
  "PlanActionView": {
    "description": "Une action telle que l'écran la reçoit : faite ou non, pour quand, et si le compte peut la cocher.",
    "type": "object",
    "properties": {
      "done": {
        "type": "object",
        "properties": {
          "at": {
            "type": "string"
          },
          "by": {
            "type": "string"
          },
          "byName": {
            "type": "string"
          }
        },
        "required": [
          "at",
          "by",
          "byName"
        ],
        "nullable": true,
        "description": "Faite, depuis le déclenchement en cours ; null sinon."
      },
      "dueAt": {
        "type": "string",
        "nullable": true,
        "description": "L'heure à tenir ; null tant que le plan n'est pas déclenché."
      },
      "mayDo": {
        "type": "boolean",
        "description": "Le compte tient la fonction qui s'en charge, ou la main courante."
      },
      "id": {
        "type": "string",
        "description": "« A-<n> », propre au plan."
      },
      "text": {
        "type": "string"
      },
      "owner": {
        "type": "string",
        "enum": [
          "admin",
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
          "wali"
        ],
        "description": "La fonction qui s'en charge."
      },
      "delay": {
        "type": "number",
        "description": "Minutes après le déclenchement ; 0 : tout de suite."
      }
    },
    "required": [
      "done",
      "dueAt",
      "mayDo",
      "id",
      "text",
      "owner",
      "delay"
    ]
  },
  "PlanEvent": {
    "description": "Un geste sur le plan.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/PlanEventKind"
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "active",
          "draft",
          "expired",
          "review"
        ],
        "description": "État pris (création, changement d'état)."
      },
      "fields": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanField"
        },
        "description": "Champs modifiés (modification)."
      },
      "version": {
        "type": "string",
        "description": "Version après le geste (création, modification de la version)."
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération visée (déclenchement)."
      },
      "done": {
        "type": "number",
        "description": "Actions faites, sur le total (levée)."
      },
      "total": {
        "type": "number"
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "PlanEventKind": {
    "description": "Nature d'un geste de l'historique.",
    "type": "string",
    "enum": [
      "created",
      "edited",
      "status",
      "stood_down",
      "triggered"
    ]
  },
  "PlanField": {
    "description": "Champs du contenu d'un plan.",
    "type": "string",
    "enum": [
      "actions",
      "hazards",
      "name",
      "note",
      "reviewBy",
      "scope",
      "version"
    ]
  },
  "PlanNotice": {
    "description": "Un plan d'urgence vous fait agir, ou se lève : combien d'actions vous reviennent (ADR 0084).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "plan"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "stood_down",
          "triggered"
        ]
      },
      "planId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "tasks": {
        "type": "number",
        "description": "Les actions de la fonction au déclenchement ; celles qui restaient à la levée."
      },
      "incidentId": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "planId",
      "name",
      "tasks",
      "byName",
      "id",
      "at"
    ]
  },
  "PlanRef": {
    "description": "Un plan en vigueur qui couvre l'aléa d'une région.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "triggered": {
        "type": "boolean"
      }
    },
    "required": [
      "id",
      "name",
      "triggered"
    ]
  },
  "PlanStatus": {
    "description": "Où en est le plan : brouillon, en révision, en vigueur, expiré.",
    "type": "string",
    "enum": [
      "active",
      "draft",
      "expired",
      "review"
    ]
  },
  "PlanTriggerView": {
    "description": "Le déclenchement tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "since": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération visée, quand le compte la voit."
      },
      "incidentTitle": {
        "type": "string"
      },
      "incidentElsewhere": {
        "type": "boolean",
        "description": "Le plan vise une opération que le compte ne voit pas."
      }
    },
    "required": [
      "since",
      "by",
      "byName"
    ]
  },
  "PlanView": {
    "description": "Un plan tel que l'écran le reçoit (sans le marqueur de démonstration).",
    "type": "object",
    "properties": {
      "actions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanActionView"
        }
      },
      "triggered": {
        "allOf": [
          {
            "$ref": "#/components/schemas/PlanTriggerView"
          }
        ],
        "nullable": true
      },
      "within": {
        "type": "boolean",
        "description": "Le plan se décide au niveau du compte : dans sa région, ou partout pour un compte national."
      },
      "id": {
        "type": "string",
        "description": "« PL-<n> », attribué par le serveur."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanEvent"
        },
        "description": "Gestes, du plus ancien au plus récent."
      },
      "note": {
        "type": "string",
        "description": "Note libre : objet, référence du document, service pilote ; peut être vide."
      },
      "status": {
        "$ref": "#/components/schemas/PlanStatus"
      },
      "updatedAt": {
        "type": "string",
        "description": "Dernier geste (ISO 8601)."
      },
      "name": {
        "type": "string"
      },
      "place": {
        "type": "string",
        "description": "Le lieu visé, s'il est plus précis qu'une région (« Bassin de l'Ourika ») ; peut être vide."
      },
      "hazards": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "cold",
            "epidemic",
            "fire",
            "flood",
            "heat",
            "nrbc",
            "quake",
            "rain",
            "wind"
          ]
        },
        "description": "Les aléas que le plan couvre ; vide : un plan de soutien (évacuation, transport)."
      },
      "national": {
        "type": "boolean",
        "description": "Il vaut pour tout le pays."
      },
      "regions": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les régions couvertes ; vide quand il est national, ou quand le territoire reste à préciser."
      },
      "version": {
        "type": "string",
        "description": "Version du document (« v4.2 »)."
      },
      "reviewBy": {
        "type": "string",
        "nullable": true,
        "description": "Le jour où il doit avoir été revu (AAAA-MM-JJ) ; null : pas d'échéance."
      }
    },
    "required": [
      "actions",
      "triggered",
      "within",
      "id",
      "history",
      "note",
      "status",
      "updatedAt",
      "name",
      "place",
      "hazards",
      "national",
      "regions",
      "version",
      "reviewBy"
    ]
  },
  "PlansRegisterView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "plans": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanView"
        },
        "description": "Les plans : déclenchés d'abord, puis en vigueur, en révision, brouillons, expirés ; par nom."
      },
      "canCreate": {
        "type": "boolean",
        "description": "Le compte peut inscrire un plan (`plans:create`)."
      },
      "canEdit": {
        "type": "boolean",
        "description": "Le compte peut rédiger un plan et le soumettre à révision (`plans:update`)."
      },
      "canEnforce": {
        "type": "boolean",
        "description": "Le compte peut mettre un plan en vigueur et l'en retirer (`plans:archive`)."
      },
      "canCommand": {
        "type": "boolean",
        "description": "Le compte peut déclencher un plan en vigueur et le lever (`orsec:update`)."
      },
      "canDelete": {
        "type": "boolean",
        "description": "Le compte peut retirer un plan (`plans:delete`, Super Administrateur)."
      }
    },
    "required": [
      "plans",
      "canCreate",
      "canEdit",
      "canEnforce",
      "canCommand",
      "canDelete"
    ]
  },
  "PlumeLevel": {
    "description": "Sévérité d'une zone du panache (pilote la couleur côté carte).",
    "type": "string",
    "enum": [
      "danger",
      "protection",
      "vigilance"
    ]
  },
  "PlumeView": {
    "description": "Panache servi au poste : le résultat du calcul, ses zones rendues en\nFeatureCollection GeoJSON — le contrat de la source MapLibre `nrbc-plume`.",
    "type": "object",
    "properties": {
      "fc": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string",
            "enum": [
              "FeatureCollection"
            ]
          },
          "features": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "type": {
                  "type": "string",
                  "enum": [
                    "Feature"
                  ]
                },
                "properties": {
                  "$ref": "#/components/schemas/PlumeZoneProps"
                },
                "geometry": {
                  "type": "object",
                  "properties": {
                    "type": {
                      "type": "string",
                      "enum": [
                        "Polygon"
                      ]
                    },
                    "coordinates": {
                      "type": "array",
                      "items": {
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
            }
          }
        },
        "required": [
          "type",
          "features"
        ]
      },
      "wind": {
        "allOf": [
          {
            "$ref": "#/components/schemas/PlumeWind"
          }
        ],
        "nullable": true,
        "description": "Vent du pas retenu — absent si la prévision est indisponible."
      },
      "incidentId": {
        "type": "string",
        "nullable": true,
        "description": "L'incident dont c'est le panache ; `null` : une hypothèse."
      },
      "substance": {
        "allOf": [
          {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "un": {
                "type": "string",
                "description": "Numéro ONU (étiquette orange des transports de matières dangereuses).\n\nOPTIONNEL depuis le lot N-3d : 1 361 produits du référentiel n'en ont pas\n— ils ne voyagent pas sous régime ADR mais restent dangereux, et une\nbibliothèque de consultation n'a aucune raison de les taire."
              },
              "ergGuide": {
                "type": "string",
                "description": "Guide orange ERG correspondant (consignes d'intervention)."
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
              "ergVerified": {
                "type": "boolean",
                "description": "`true` = distances relevées sur la fiche CAMEO Chemicals (NOAA) alignée\nERG 2024. `false` = ordres de grandeur d'éditions antérieures, à confirmer\nsur la table 1 de l'ERG 2024 avant tout emploi opérationnel — l'UI\nl'affiche."
              }
            },
            "required": [
              "id",
              "ergGuide",
              "labels",
              "ergVerified"
            ]
          },
          {
            "type": "object",
            "properties": {
              "hasErgDistances": {
                "type": "boolean"
              }
            },
            "required": [
              "hasErgDistances"
            ]
          }
        ],
        "nullable": true
      },
      "spill": {
        "type": "string",
        "enum": [
          "large",
          "small"
        ]
      },
      "hour": {
        "type": "number",
        "description": "Échéance : H+0 … H+6 (heures de prévision)."
      },
      "models": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "atp45",
            "erg"
          ]
        }
      },
      "generatedAt": {
        "type": "string"
      }
    },
    "required": [
      "fc",
      "wind",
      "incidentId",
      "substance",
      "spill",
      "hour",
      "models",
      "generatedAt"
    ]
  },
  "PlumeWind": {
    "description": "Vent retenu pour un pas horaire du panache.",
    "type": "object",
    "properties": {
      "speedKmh": {
        "type": "number",
        "description": "Vitesse à 10 m, km/h."
      },
      "fromDeg": {
        "type": "number",
        "description": "Direction MÉTÉO (d'où vient le vent), degrés depuis le nord."
      },
      "time": {
        "type": "string",
        "nullable": true,
        "description": "Heure UTC du pas de prévision utilisé (ISO) ; `null` : le vent est celui d'une hypothèse, pas d'une prévision."
      },
      "isDay": {
        "type": "boolean",
        "description": "Jour (7 h–19 h locales) ou nuit — choisit la distance ERG applicable."
      }
    },
    "required": [
      "speedKmh",
      "fromDeg",
      "time",
      "isDay"
    ]
  },
  "PlumeZoneProps": {
    "description": "Propriétés portées par chaque Feature GeoJSON du panache.",
    "type": "object",
    "properties": {
      "model": {
        "type": "string",
        "enum": [
          "atp45",
          "erg"
        ]
      },
      "level": {
        "$ref": "#/components/schemas/PlumeLevel"
      },
      "kind": {
        "type": "string",
        "enum": [
          "circle",
          "square",
          "wedge"
        ]
      },
      "radiusKm": {
        "type": "number",
        "nullable": true
      },
      "reachKm": {
        "type": "number",
        "nullable": true
      },
      "lowWind": {
        "type": "boolean",
        "description": "Nappe d'AXE sous le seuil de vent : la carte la trace en tireté, ce n'est pas un périmètre."
      }
    },
    "required": [
      "model",
      "level",
      "kind",
      "radiusKm",
      "reachKm",
      "lowWind"
    ]
  },
  "PointNotice": {
    "description": "Le PC qui conduit a publié une synthèse (COIA) ou un point de situation (autorités civiles).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "point"
        ]
      },
      "pointId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "audience": {
        "type": "string",
        "enum": [
          "civil",
          "coia"
        ]
      },
      "state": {
        "type": "string",
        "enum": [
          "nominal",
          "overwhelmed",
          "strained"
        ]
      },
      "desk": {
        "type": "string",
        "enum": [
          "pco"
        ],
        "description": "Publié par le PC opérationnel, aucun PC FAR ne conduisant l'opération (ADR 0064)."
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "pointId",
      "incidentId",
      "titre",
      "audience",
      "state",
      "byName",
      "id",
      "at"
    ]
  },
  "PointView": {
    "description": "Un point tel que l'écran le reçoit (sans le marqueur de démonstration).",
    "type": "object",
    "properties": {
      "number": {
        "type": "number"
      },
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "actions": {
        "type": "string",
        "description": "Ce qui est en cours."
      },
      "state": {
        "type": "string",
        "enum": [
          "nominal",
          "overwhelmed",
          "strained"
        ],
        "description": "Où en est l'opération, en un mot : maîtrisée, tendue, débordée."
      },
      "byRole": {
        "type": "string"
      },
      "audience": {
        "type": "string",
        "enum": [
          "civil",
          "coia"
        ]
      },
      "situation": {
        "type": "string"
      },
      "asks": {
        "type": "string",
        "description": "Au COIA, ce qui manque ; aux autorités civiles, ce qu'on attend d'elles."
      },
      "nextAt": {
        "type": "string",
        "description": "Heure du prochain point (ISO 8601)."
      },
      "figures": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        },
        "description": "Les chiffres d'IRIS à cette heure-là."
      },
      "desk": {
        "type": "string",
        "enum": [
          "pco"
        ],
        "description": "Écrit par le PC opérationnel, aucun PC FAR ne conduisant l'opération."
      }
    },
    "required": [
      "number",
      "id",
      "incidentId",
      "at",
      "by",
      "byName",
      "state",
      "byRole",
      "audience",
      "situation",
      "figures"
    ]
  },
  "PointsBoardView": {
    "type": "object",
    "properties": {
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PointView"
        },
        "description": "Du plus récent au plus ancien."
      },
      "writesFor": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les opérations pour lesquelles ce compte écrit un point."
      }
    },
    "required": [
      "points",
      "writesFor"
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
  "ProjectedPoint": {
    "description": "Un point projeté et sa fourchette.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "value": {
        "type": "number"
      },
      "low": {
        "type": "number"
      },
      "high": {
        "type": "number"
      }
    },
    "required": [
      "at",
      "value",
      "low",
      "high"
    ]
  },
  "Projection": {
    "type": "object",
    "properties": {
      "total": {
        "type": "number",
        "description": "Capacité et occupation au dernier relevé."
      },
      "used": {
        "type": "number"
      },
      "perHour": {
        "type": "number",
        "description": "Rythme mesuré : unités prises (ou rendues) par heure, au dixième."
      },
      "basisHours": {
        "type": "number",
        "description": "Heures de relevés dont vient ce rythme."
      },
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ProjectedPoint"
        }
      },
      "fullAt": {
        "type": "string",
        "nullable": true,
        "description": "Heure à laquelle la capacité serait pleine, si c'est avant 24 heures ; déjà pleine : l'heure du dernier relevé."
      }
    },
    "required": [
      "total",
      "used",
      "perHour",
      "basisHours",
      "points",
      "fullAt"
    ]
  },
  "ProjectionsView": {
    "description": "Les projections (`GET /anticipation/projections`) ; une série fermée au compte est absente.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "aheadHours": {
        "type": "number"
      },
      "series": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CapacityProjection"
        }
      }
    },
    "required": [
      "at",
      "aheadHours",
      "series"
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
  "ProvinceForecast": {
    "description": "La prévision d'une province, jour par jour.",
    "type": "object",
    "properties": {
      "province": {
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
      "days": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/DayWeather"
        }
      },
      "levels": {
        "$ref": "#/components/schemas/DayLevels"
      }
    },
    "required": [
      "province",
      "ll",
      "days",
      "levels"
    ]
  },
  "ProvinceIntensity": {
    "description": "L'intensité estimée au chef-lieu d'une province.",
    "type": "object",
    "properties": {
      "province": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "km": {
        "type": "number"
      },
      "intensity": {
        "type": "number"
      }
    },
    "required": [
      "province",
      "region",
      "km",
      "intensity"
    ]
  },
  "ProvinceOutlook": {
    "description": "Une province sur sept jours : ce que la carte dessine.",
    "type": "object",
    "properties": {
      "province": {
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
      "days": {
        "$ref": "#/components/schemas/DayLevels"
      },
      "alerts": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "hazard": {
              "type": "string",
              "enum": [
                "cold",
                "fire",
                "flood",
                "heat",
                "quake",
                "rain",
                "wind"
              ]
            },
            "days": {
              "$ref": "#/components/schemas/DayLevels"
            }
          },
          "required": [
            "hazard",
            "days"
          ]
        },
        "description": "Les seuls aléas au-dessus du vert."
      }
    },
    "required": [
      "province",
      "region",
      "ll",
      "days",
      "alerts"
    ]
  },
  "QuakeImpactView": {
    "description": "Ce qu'un séisme a pu toucher, et ce qui peut suivre (`GET /anticipation/quakes/:id`).",
    "type": "object",
    "properties": {
      "quake": {
        "$ref": "#/components/schemas/QuakeRow"
      },
      "reach": {
        "type": "object",
        "properties": {
          "felt": {
            "type": "number"
          },
          "damage": {
            "type": "number"
          }
        },
        "required": [
          "felt",
          "damage"
        ],
        "description": "Jusqu'où l'intensité estimée atteint le degré IV (largement ressenti) et le degré VI (premiers dégâts), en kilomètres."
      },
      "provinces": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ProvinceIntensity"
        }
      },
      "sites": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ExposedSite"
        },
        "description": "Les moyens où l'intensité estimée atteint le degré IV, du plus exposé au moins exposé. Une catégorie fermée au compte est absente de `kinds`."
      },
      "kinds": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SiteKind"
        }
      },
      "aftershocks": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/AftershockOdds"
        }
      },
      "operations": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "km": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "title",
            "km"
          ]
        },
        "description": "Les opérations ouvertes à moins de 150 km."
      },
      "plans": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/PlanRef"
        },
        "description": "Les plans séisme en vigueur dans la région ; absents quand le compte ne lit pas les plans."
      }
    },
    "required": [
      "quake",
      "reach",
      "provinces",
      "sites",
      "kinds",
      "aftershocks",
      "operations"
    ]
  },
  "QuakeRow": {
    "description": "Un séisme suivi, rapporté au territoire.",
    "type": "object",
    "properties": {
      "province": {
        "type": "string",
        "description": "Le chef-lieu le plus proche, sa distance et l'intensité qui y est estimée."
      },
      "region": {
        "type": "string"
      },
      "km": {
        "type": "number"
      },
      "intensity": {
        "type": "number"
      },
      "id": {
        "type": "string"
      },
      "time": {
        "type": "string",
        "description": "Heure d'origine (ISO 8601)."
      },
      "mag": {
        "type": "number"
      },
      "depth": {
        "type": "number",
        "description": "Profondeur en kilomètres."
      },
      "place": {
        "type": "string",
        "description": "Lieu nommé par la source."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "[lng, lat]"
      }
    },
    "required": [
      "province",
      "region",
      "km",
      "intensity",
      "id",
      "time",
      "mag",
      "depth",
      "place",
      "ll"
    ]
  },
  "QuakesView": {
    "description": "Les séismes du Maroc et de ses abords (`GET /anticipation/quakes`).",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "feed": {
        "$ref": "#/components/schemas/FeedState"
      },
      "windowDays": {
        "type": "number"
      },
      "quakes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/QuakeRow"
        },
        "description": "Du plus récent au plus ancien."
      }
    },
    "required": [
      "at",
      "feed",
      "windowDays",
      "quakes"
    ]
  },
  "RadioReport": {
    "description": "Une réponse reçue par radio, et le poste qui l'a notée.",
    "type": "object",
    "properties": {
      "step": {
        "type": "string",
        "enum": [
          "accepted",
          "completed",
          "en_route",
          "on_site"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      }
    },
    "required": [
      "step",
      "at",
      "by"
    ]
  },
  "ReachKind": {
    "type": "string",
    "enum": [
      "city",
      "hospital",
      "province",
      "shelter",
      "unit"
    ]
  },
  "ReadableReading": {
    "description": "Un relevé tel qu'un compte le lit : les séries qui lui sont ouvertes.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "at": {
            "type": "string"
          }
        },
        "required": [
          "at"
        ]
      },
      {
        "type": "object",
        "properties": {
          "beds": {
            "$ref": "#/components/schemas/Load"
          },
          "icu": {
            "$ref": "#/components/schemas/Load"
          },
          "field": {
            "$ref": "#/components/schemas/Load"
          },
          "shelters": {
            "$ref": "#/components/schemas/Load"
          },
          "morgues": {
            "$ref": "#/components/schemas/Load"
          },
          "units": {
            "$ref": "#/components/schemas/UnitStrength"
          },
          "people": {
            "$ref": "#/components/schemas/PeopleCount"
          },
          "vehicles": {
            "$ref": "#/components/schemas/VehicleCount"
          }
        }
      }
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
  "RecurringFact": {
    "description": "Ce qui s'est produit dans une région, d'une même nature.",
    "type": "object",
    "properties": {
      "region": {
        "type": "string"
      },
      "type": {
        "type": "string",
        "description": "Identifiant du type d'incident."
      },
      "operations": {
        "type": "number"
      },
      "last": {
        "type": "string",
        "description": "La dernière déclaration (ISO 8601)."
      }
    },
    "required": [
      "region",
      "type",
      "operations",
      "last"
    ]
  },
  "Reference": {
    "description": "Données de référence (`GET /reference`) : provinces et villes.",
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
      }
    },
    "required": [
      "provinces",
      "cities"
    ]
  },
  "RegionForecastView": {
    "description": "La prévision détaillée d'une région (`GET /anticipation/forecast`).",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "days": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "feeds": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FeedState"
        }
      },
      "thresholds": {
        "$ref": "#/components/schemas/WatchThresholds"
      },
      "outlook": {
        "$ref": "#/components/schemas/RegionOutlook"
      },
      "provinces": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ProvinceForecast"
        }
      },
      "rivers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RiverForecast"
        }
      }
    },
    "required": [
      "at",
      "region",
      "days",
      "feeds",
      "thresholds",
      "outlook",
      "provinces",
      "rivers"
    ]
  },
  "RegionMeans": {
    "description": "Les moyens d'une région. Une part fermée au compte est absente.",
    "type": "object",
    "properties": {
      "hospitals": {
        "type": "object",
        "properties": {
          "sites": {
            "type": "number",
            "description": "Établissements de la région."
          },
          "declared": {
            "type": "number",
            "description": "Ceux qui ont déclaré leur occupation : eux seuls sont comptés dans les lits."
          },
          "beds": {
            "type": "number"
          },
          "free": {
            "type": "number"
          }
        },
        "required": [
          "sites",
          "declared",
          "beds",
          "free"
        ]
      },
      "shelters": {
        "type": "object",
        "properties": {
          "sites": {
            "type": "number"
          },
          "places": {
            "type": "number"
          },
          "free": {
            "type": "number"
          }
        },
        "required": [
          "sites",
          "places",
          "free"
        ]
      },
      "units": {
        "type": "object",
        "properties": {
          "total": {
            "type": "number"
          },
          "ready": {
            "type": "number",
            "description": "Unités prêtes, et leur effectif."
          },
          "readyMen": {
            "type": "number"
          }
        },
        "required": [
          "total",
          "ready",
          "readyMen"
        ]
      }
    }
  },
  "RegionOutlook": {
    "description": "Une région sur sept jours.",
    "type": "object",
    "properties": {
      "region": {
        "type": "string"
      },
      "population": {
        "type": "number",
        "description": "Population légale de 2024."
      },
      "level": {
        "type": "number",
        "enum": [
          2,
          1,
          3,
          4
        ],
        "nullable": true
      },
      "days": {
        "$ref": "#/components/schemas/DayLevels"
      },
      "hazards": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HazardOutlook"
        }
      }
    },
    "required": [
      "region",
      "population",
      "level",
      "days",
      "hazards"
    ]
  },
  "RegionWatch": {
    "description": "Une région : sa vigilance, ses moyens, les plans qui couvrent ses aléas.",
    "type": "object",
    "properties": {
      "means": {
        "$ref": "#/components/schemas/RegionMeans"
      },
      "cover": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "hazard": {
              "type": "string",
              "enum": [
                "cold",
                "fire",
                "flood",
                "heat",
                "quake",
                "rain",
                "wind"
              ]
            },
            "plans": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PlanRef"
              }
            }
          },
          "required": [
            "hazard",
            "plans"
          ]
        },
        "description": "Par aléa au-dessus du vert ; absent quand le compte ne lit pas les plans."
      },
      "region": {
        "type": "string"
      },
      "population": {
        "type": "number",
        "description": "Population légale de 2024."
      },
      "level": {
        "type": "number",
        "enum": [
          2,
          1,
          3,
          4
        ],
        "nullable": true
      },
      "days": {
        "$ref": "#/components/schemas/DayLevels"
      },
      "hazards": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HazardOutlook"
        }
      }
    },
    "required": [
      "means",
      "region",
      "population",
      "level",
      "days",
      "hazards"
    ]
  },
  "RelativeNotice": {
    "description": "La recherche d'un proche : une nouvelle piste, ou ce qu'est devenue la personne reconnue (ADR 0051).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "relative"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "hit",
          "outcome"
        ]
      },
      "requestId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "sought": {
        "type": "string",
        "description": "La personne cherchée."
      },
      "place": {
        "type": "string",
        "description": "Où la piste mène : un abri, un hôpital, une morgue, un lieu."
      },
      "state": {
        "type": "string",
        "enum": [
          "dead",
          "injured",
          "left",
          "missing",
          "sheltered"
        ]
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "requestId",
      "incidentId",
      "sought",
      "place",
      "state",
      "id",
      "at"
    ]
  },
  "RelativeRequestView": {
    "type": "object",
    "properties": {
      "hits": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HitView"
        },
        "description": "Ce que les registres proposent aujourd'hui, le plus proche d'abord ; vide une fois la demande fermée."
      },
      "match": {
        "allOf": [
          {
            "$ref": "#/components/schemas/Signature"
          },
          {
            "type": "object",
            "properties": {
              "trace": {
                "$ref": "#/components/schemas/Trace"
              },
              "at": {
                "type": "string"
              }
            },
            "required": [
              "trace",
              "at"
            ]
          },
          {
            "type": "object",
            "properties": {
              "conclusive": {
                "type": "boolean",
                "description": "Sait-on ce qu'elle est devenue ? Non pour une disparue, ni pour un mort dont l'identité n'est pas signée."
              },
              "lost": {
                "type": "boolean",
                "description": "Le registre ne la porte plus : ce qu'on lit est ce qui avait été reconnu."
              }
            },
            "required": [
              "conclusive"
            ]
          }
        ],
        "description": "La personne reconnue, telle que les registres la connaissent maintenant."
      },
      "id": {
        "type": "string",
        "description": "« RP-<n> », attribué par le serveur."
      },
      "closed": {
        "allOf": [
          {
            "$ref": "#/components/schemas/Signature"
          },
          {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              },
              "how": {
                "type": "string",
                "enum": [
                  "found_by_family",
                  "informed",
                  "mistake",
                  "withdrawn"
                ]
              },
              "note": {
                "type": "string"
              }
            },
            "required": [
              "at",
              "how"
            ]
          }
        ]
      },
      "incidentId": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "stage": {
        "$ref": "#/components/schemas/RequestStage"
      },
      "caller": {
        "$ref": "#/components/schemas/Caller"
      },
      "sought": {
        "$ref": "#/components/schemas/Sought"
      },
      "calls": {
        "type": "array",
        "items": {
          "allOf": [
            {
              "$ref": "#/components/schemas/Signature"
            },
            {
              "type": "object",
              "properties": {
                "at": {
                  "type": "string"
                },
                "result": {
                  "type": "string",
                  "enum": [
                    "no_answer",
                    "reached"
                  ]
                },
                "note": {
                  "type": "string"
                }
              },
              "required": [
                "at",
                "result"
              ]
            }
          ]
        }
      }
    },
    "required": [
      "hits",
      "id",
      "incidentId",
      "at",
      "by",
      "byName",
      "updatedAt",
      "stage",
      "caller",
      "sought",
      "calls"
    ]
  },
  "RelativesBoardView": {
    "type": "object",
    "properties": {
      "requests": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RelativeRequestView"
        },
        "description": "Les demandes ouvertes d'abord, puis les fermées ; la plus récente en tête."
      },
      "opensFor": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les opérations pour lesquelles ce compte inscrit une demande."
      },
      "canKeep": {
        "type": "boolean"
      }
    },
    "required": [
      "requests",
      "opensFor",
      "canKeep"
    ]
  },
  "ReleaseDesk": {
    "description": "Qui vérifie pour les militaires : le PC FAR de l'opération, ou le COIA tant qu'aucun n'est en place.",
    "type": "string",
    "enum": [
      "coia",
      "far"
    ]
  },
  "ReleaseNotice": {
    "description": "Un communiqué de presse : c'est votre tour, il vous revient, ou il est diffusé (ADR 0055).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "release"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "approval",
          "approved",
          "check",
          "out",
          "returned"
        ]
      },
      "releaseId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "titre": {
        "type": "string",
        "description": "Le titre du communiqué."
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "Le motif d'un renvoi."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "releaseId",
      "incidentId",
      "titre",
      "byName",
      "id",
      "at"
    ]
  },
  "ReleaseStep": {
    "type": "object",
    "properties": {
      "step": {
        "type": "string",
        "enum": [
          "approved",
          "checked",
          "dropped",
          "out",
          "recalled",
          "returned",
          "sent"
        ]
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "note": {
        "type": "string",
        "description": "Le motif d'un renvoi ou d'un abandon."
      }
    },
    "required": [
      "step",
      "by",
      "byName",
      "byRole",
      "at"
    ]
  },
  "ReleaseView": {
    "description": "Un communiqué tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "may": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "approve",
            "check",
            "correct",
            "drop",
            "edit",
            "issue",
            "recall",
            "return",
            "send"
          ]
        },
        "description": "Ce que ce compte peut en faire maintenant."
      },
      "awaitsMe": {
        "type": "boolean",
        "description": "Il attend ce compte, ou ses pairs : le vérifier, l'approuver, le reprendre après un renvoi, le diffuser."
      },
      "desk": {
        "$ref": "#/components/schemas/ReleaseDesk"
      },
      "hiddenName": {
        "type": "string",
        "description": "Pour un lecteur militaire : le moyen que ce texte nomme et que les autorités civiles ne voient pas."
      },
      "number": {
        "type": "number"
      },
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "version": {
        "type": "number",
        "description": "Augmente à chaque modification : on approuve le texte qu'on a lu, pas le suivant."
      },
      "title": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      },
      "text": {
        "type": "string"
      },
      "stage": {
        "type": "string",
        "enum": [
          "approval",
          "approved",
          "check",
          "draft",
          "dropped",
          "out"
        ]
      },
      "askCheck": {
        "type": "boolean",
        "description": "La Cellule communication veut que les militaires lisent, même si IRIS n'y trouve rien."
      },
      "checkFor": {
        "type": "string",
        "enum": [
          "asked",
          "military"
        ],
        "description": "Pourquoi ce texte passe, ou est passé, par les militaires ; absent, il va droit au Wali."
      },
      "corrects": {
        "type": "string",
        "description": "Le communiqué diffusé que celui-ci rectifie."
      },
      "outlets": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "agency",
            "broadcast",
            "local",
            "online"
          ]
        }
      },
      "editedAt": {
        "type": "string"
      },
      "steps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ReleaseStep"
        }
      }
    },
    "required": [
      "may",
      "awaitsMe",
      "desk",
      "number",
      "id",
      "incidentId",
      "at",
      "by",
      "byName",
      "version",
      "title",
      "byRole",
      "text",
      "stage",
      "askCheck",
      "editedAt",
      "steps"
    ]
  },
  "ReleasesBoardView": {
    "type": "object",
    "properties": {
      "releases": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ReleaseView"
        },
        "description": "Du plus récent au plus ancien."
      },
      "writesFor": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les opérations pour lesquelles ce compte rédige."
      }
    },
    "required": [
      "releases",
      "writesFor"
    ]
  },
  "RequestStage": {
    "type": "string",
    "enum": [
      "closed",
      "located",
      "searching"
    ]
  },
  "Responsible": {
    "description": "Qui tient quoi : le titulaire d'une entité — son responsable désigné\n(ADR 0035) ou, à défaut, le compte qui lui est rattaché (hôpital, unité,\nabri, morgue, parc) — ou d'un poste déployé sur un incident (`kind: \"incident\"`,\n`entityId` = identifiant de l'incident). Sert la fiche d'une entité et la\ncarte, qui montrent le titulaire et son état de connexion — l'état, lui,\nvient du flux de présence, jamais d'ici.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "equipment",
          "field_hospital",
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
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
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
  "RiverForecast": {
    "description": "Un oued de la région et ses seuils.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "site": {
        "type": "string"
      },
      "province": {
        "type": "string"
      },
      "unit": {
        "type": "string",
        "enum": [
          "m",
          "m3/s",
          "unknown"
        ]
      },
      "steps": {
        "allOf": [
          {
            "$ref": "#/components/schemas/RiverSteps"
          }
        ],
        "nullable": true
      },
      "days": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "date": {
              "type": "string"
            },
            "value": {
              "type": "number"
            },
            "level": {
              "type": "number",
              "enum": [
                2,
                1,
                3,
                4
              ],
              "nullable": true
            }
          },
          "required": [
            "date",
            "value",
            "level"
          ]
        }
      }
    },
    "required": [
      "id",
      "site",
      "province",
      "unit",
      "steps",
      "days"
    ]
  },
  "RiverSteps": {
    "description": "Seuils propres à un point de rivière, dans l'unité de sa série.",
    "type": "object",
    "properties": {
      "yellow": {
        "type": "number"
      },
      "orange": {
        "type": "number"
      },
      "red": {
        "type": "number",
        "nullable": true
      }
    },
    "required": [
      "yellow",
      "orange",
      "red"
    ]
  },
  "RoadBar": {
    "description": "Un barrage fermé ou une zone interdite sur la route d'un convoi.",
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
          "perimeter",
          "roadblock"
        ]
      },
      "state": {
        "type": "string",
        "enum": [
          "active",
          "planned"
        ],
        "description": "Prévu, il barrera la route ; en place, il la barre."
      }
    },
    "required": [
      "id",
      "name",
      "kind",
      "state"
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
          "coia",
          "far_chef",
          "far_logistique",
          "far_operations",
          "far_planification",
          "interieur",
          "pco_communication",
          "pco_logistique",
          "pco_operations",
          "pco_secretariat",
          "pco_technique",
          "pct_chef",
          "pct_logistique",
          "pct_operations",
          "pct_securite",
          "place_arme",
          "resp_equipment",
          "resp_field_hospital",
          "resp_hospital",
          "resp_mobile_morgue",
          "resp_morgue",
          "resp_shelter",
          "resp_unit",
          "strategic",
          "superadmin",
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
      "coia": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "strategic": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "place_arme": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "far_chef": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "far_planification": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "far_operations": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "far_logistique": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pct_chef": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pct_securite": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pct_operations": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pct_logistique": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "interieur": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "wali": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pco_secretariat": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pco_operations": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pco_logistique": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pco_technique": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "pco_communication": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_hospital": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_field_hospital": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_shelter": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_morgue": {
        "$ref": "#/components/schemas/RoleFeatureSet"
      },
      "resp_mobile_morgue": {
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
      "coia",
      "strategic",
      "place_arme",
      "far_chef",
      "far_planification",
      "far_operations",
      "far_logistique",
      "pct_chef",
      "pct_securite",
      "pct_operations",
      "pct_logistique",
      "interieur",
      "wali",
      "pco_secretariat",
      "pco_operations",
      "pco_logistique",
      "pco_technique",
      "pco_communication",
      "resp_hospital",
      "resp_field_hospital",
      "resp_shelter",
      "resp_morgue",
      "resp_mobile_morgue",
      "resp_unit",
      "resp_equipment"
    ]
  },
  "RosterEvent": {
    "description": "Un geste sur une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "added",
          "changed",
          "engaged",
          "released",
          "status",
          "transferred"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "from": {
        "type": "string",
        "description": "`status`, `released` : la disponibilité ou l'état d'avant et d'après."
      },
      "to": {
        "type": "string"
      },
      "fromName": {
        "type": "string",
        "description": "`transferred` : les noms des entités de départ et d'arrivée."
      },
      "toName": {
        "type": "string"
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "`changed` : les champs modifiés."
      },
      "incidentId": {
        "type": "string",
        "description": "`engaged`, `released` : l'incident."
      },
      "incidentLabel": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "ScenarioEvent": {
    "description": "Un geste sur le scénario.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/ScenarioEventKind"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "archived",
          "computed",
          "draft",
          "used"
        ]
      },
      "fields": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioField"
        }
      },
      "model": {
        "type": "string",
        "enum": [
          "allen-2012",
          "atp45",
          "bakun-wentworth",
          "erg",
          "front",
          "inertial",
          "okada-swe",
          "rothermel",
          "runoff"
        ]
      },
      "link": {
        "$ref": "#/components/schemas/ScenarioLink"
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "ScenarioEventKind": {
    "type": "string",
    "enum": [
      "computed",
      "created",
      "edited",
      "lesson",
      "linked",
      "status"
    ]
  },
  "ScenarioField": {
    "description": "Champs du contenu d'un scénario.",
    "type": "string",
    "enum": [
      "hazard",
      "name",
      "note",
      "params",
      "place",
      "toll"
    ]
  },
  "ScenarioFigure": {
    "description": "Un chiffre du résultat : sa clé (l'écran l'écrit dans sa langue), sa valeur, son unité.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "En minuscules et tirets bas : `radius_vii`, `flooded_km2`."
      },
      "value": {
        "type": "number"
      },
      "unit": {
        "type": "string",
        "enum": [
          "",
          "deg",
          "ems",
          "h",
          "hm3",
          "km",
          "km2",
          "kmh",
          "m",
          "m3s",
          "min",
          "people",
          "provinces"
        ]
      }
    },
    "required": [
      "key",
      "value",
      "unit"
    ]
  },
  "ScenarioLesson": {
    "description": "La leçon écrite à la fin.",
    "type": "object",
    "properties": {
      "text": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "text",
      "at",
      "by",
      "byName"
    ]
  },
  "ScenarioLink": {
    "description": "Ce que le scénario a fait écrire.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "exercise",
          "plan"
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
      "id",
      "label"
    ]
  },
  "ScenarioParams": {
    "description": "Les paramètres du modèle, à plat. Chaque aléa exige les siens (voir\n`requiredParams`) ; les autres sont absents, jamais à zéro.",
    "type": "object",
    "properties": {
      "magnitude": {
        "type": "number"
      },
      "depthKm": {
        "type": "number"
      },
      "night": {
        "type": "boolean",
        "description": "De nuit. Pour un séisme, les gens sont chez eux : l'exposition change, pas\nle calcul. Pour un panache, l'air est stable et le nuage porte plus loin :\nla table des distances a une colonne pour la nuit."
      },
      "substanceId": {
        "type": "string",
        "description": "Fiche de la bibliothèque des substances, quand elle en vient : c'est elle qui donne les distances de l'ERG."
      },
      "substanceName": {
        "type": "string"
      },
      "spill": {
        "type": "string",
        "enum": [
          "large",
          "small"
        ]
      },
      "windKmh": {
        "type": "number"
      },
      "windFromDeg": {
        "type": "number",
        "description": "Direction D'OÙ vient le vent, en degrés (0 = nord)."
      },
      "fuel": {
        "type": "string",
        "enum": [
          "crops",
          "forest",
          "grass",
          "litter",
          "litter_loose",
          "maquis",
          "matorral",
          "savanna",
          "scrub",
          "understory"
        ]
      },
      "tempC": {
        "type": "number"
      },
      "humidityPct": {
        "type": "number"
      },
      "livePct": {
        "type": "number",
        "description": "Eau dans la végétation vivante (% de la masse sèche)."
      },
      "source": {
        "type": "string",
        "enum": [
          "dam",
          "lake",
          "river"
        ]
      },
      "flow": {
        "type": "number",
        "description": "Crue de rivière : débit de pointe (m³/s)."
      },
      "durationH": {
        "type": "number",
        "description": "Crue de rivière, déversement : le temps que dure l'apport (heures)."
      },
      "volumeHm3": {
        "type": "number",
        "description": "Déversement, rupture de barrage : le volume relâché (hm³, millions de m³)."
      },
      "damHeightM": {
        "type": "number",
        "description": "Rupture de barrage : la hauteur d'eau derrière l'ouvrage (m)."
      },
      "fault": {
        "type": "string",
        "enum": [
          "custom",
          "cwf",
          "gbf",
          "hsf",
          "mpf",
          "pbf"
        ],
        "description": "La faille qui rompt ; `custom` : un séisme libre, décrit par ce qui suit."
      },
      "mechanism": {
        "type": "string",
        "enum": [
          "normal",
          "reverse",
          "strike"
        ]
      },
      "strikeDeg": {
        "type": "number",
        "description": "Azimut de la faille (degrés, 0 = nord) ; elle plonge à droite de cet azimut."
      },
      "dipDeg": {
        "type": "number",
        "description": "Pendage du plan de faille (degrés sous l'horizontale)."
      },
      "topKm": {
        "type": "number",
        "description": "Profondeur du haut de la faille sous le fond de la mer (km)."
      },
      "srcLng": {
        "type": "number",
        "description": "L'épicentre d'un séisme libre."
      },
      "srcLat": {
        "type": "number"
      },
      "horizonH": {
        "type": "number"
      }
    }
  },
  "ScenarioPlace": {
    "description": "Le lieu du scénario : le point, et la province qui le porte.",
    "type": "object",
    "properties": {
      "label": {
        "type": "string",
        "description": "Ce qu'on en dit en clair (« Barrage Lalla Takerkoust »)."
      },
      "province": {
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
        "maxItems": 2,
        "description": "[lng, lat]"
      }
    },
    "required": [
      "label",
      "province",
      "region",
      "ll"
    ]
  },
  "ScenarioReach": {
    "description": "Ce que le phénomène atteint : quoi, et au bout de combien de temps.",
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/ReachKind"
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "minutes": {
        "type": "number",
        "nullable": true,
        "description": "Minutes après le départ ; `null` quand le modèle ne date pas son effet (intensité d'un séisme)."
      },
      "value": {
        "type": "number",
        "description": "La valeur atteinte alors, avec son unité (lame d'eau, intensité, distance)."
      },
      "unit": {
        "type": "string",
        "enum": [
          "",
          "deg",
          "ems",
          "h",
          "hm3",
          "km",
          "km2",
          "kmh",
          "m",
          "m3s",
          "min",
          "people",
          "provinces"
        ]
      }
    },
    "required": [
      "kind",
      "id",
      "name",
      "minutes"
    ]
  },
  "ScenarioResult": {
    "description": "Le résultat enregistré d'un calcul.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "model": {
        "type": "string",
        "enum": [
          "allen-2012",
          "atp45",
          "bakun-wentworth",
          "erg",
          "front",
          "inertial",
          "okada-swe",
          "rothermel",
          "runoff"
        ]
      },
      "figures": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioFigure"
        }
      },
      "reached": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioReach"
        }
      },
      "zones": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioZone"
        }
      },
      "exposed": {
        "type": "number",
        "nullable": true,
        "description": "Population exposée, quand le modèle sait la dire ; `null` sinon."
      }
    },
    "required": [
      "at",
      "by",
      "byName",
      "model",
      "figures",
      "reached",
      "zones",
      "exposed"
    ]
  },
  "ScenarioToll": {
    "description": "Le bilan POSÉ par l'auteur : ce que le scénario demande à la station.\n`urgent` est compris dans `injured` (urgences absolues, triage rouge).",
    "type": "object",
    "properties": {
      "injured": {
        "type": "number"
      },
      "urgent": {
        "type": "number"
      },
      "dead": {
        "type": "number"
      },
      "sheltered": {
        "type": "number",
        "description": "Personnes à héberger."
      },
      "units": {
        "type": "number",
        "description": "Unités à engager, telles que l'auteur les estime."
      }
    },
    "required": [
      "injured",
      "urgent",
      "dead",
      "sheltered",
      "units"
    ]
  },
  "ScenarioView": {
    "description": "Un scénario tel que l'écran le reçoit : sa fiche, son épreuve, ce qu'on peut en faire.",
    "type": "object",
    "properties": {
      "trial": {
        "$ref": "#/components/schemas/Trial"
      },
      "mayWrite": {
        "type": "boolean",
        "description": "Ce compte peut modifier cette fiche (droit d'écriture et bonne région)."
      },
      "reopensAs": {
        "type": "string",
        "enum": [
          "archived",
          "computed",
          "draft",
          "used"
        ],
        "description": "L'état que le scénario reprendrait en sortant de l'archive."
      },
      "id": {
        "type": "string",
        "description": "« SIM-<n> », attribué par le serveur."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioEvent"
        }
      },
      "note": {
        "type": "string",
        "description": "Note libre : l'intention du scénario, sa source, l'exercice visé."
      },
      "status": {
        "type": "string",
        "enum": [
          "archived",
          "computed",
          "draft",
          "used"
        ]
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "place": {
        "$ref": "#/components/schemas/ScenarioPlace"
      },
      "createdBy": {
        "type": "string"
      },
      "hazard": {
        "type": "string",
        "enum": [
          "fire",
          "flood",
          "plume",
          "quake",
          "tsunami"
        ]
      },
      "params": {
        "$ref": "#/components/schemas/ScenarioParams"
      },
      "toll": {
        "$ref": "#/components/schemas/ScenarioToll"
      },
      "result": {
        "allOf": [
          {
            "$ref": "#/components/schemas/ScenarioResult"
          }
        ],
        "nullable": true,
        "description": "Le dernier résultat enregistré ; `null` tant qu'il n'a pas été calculé."
      },
      "lesson": {
        "allOf": [
          {
            "$ref": "#/components/schemas/ScenarioLesson"
          }
        ],
        "nullable": true
      },
      "links": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioLink"
        }
      },
      "createdByName": {
        "type": "string"
      }
    },
    "required": [
      "trial",
      "mayWrite",
      "reopensAs",
      "id",
      "history",
      "note",
      "status",
      "createdAt",
      "updatedAt",
      "name",
      "place",
      "createdBy",
      "hazard",
      "params",
      "toll",
      "result",
      "lesson",
      "links",
      "createdByName"
    ]
  },
  "ScenarioZone": {
    "description": "Un contour du phénomène, simplifié pour la fiche.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "« danger », « protection », « vigilance », « flooded », « burnt »."
      },
      "ring": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "minItems": 2,
          "maxItems": 2
        },
        "description": "Anneau fermé [lng, lat]."
      },
      "km2": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "ring"
    ]
  },
  "ScenariosRegisterView": {
    "description": "Le registre tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "scenarios": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ScenarioView"
        }
      },
      "canCreate": {
        "type": "boolean"
      },
      "canDelete": {
        "type": "boolean"
      },
      "region": {
        "type": "string",
        "nullable": true,
        "description": "La région du compte, quand elle borne ce qu'il peut jouer."
      }
    },
    "required": [
      "scenarios",
      "canCreate",
      "canDelete",
      "region"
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
  "ServiceView": {
    "description": "Ce qui sert la demande, et où il en est.",
    "allOf": [
      {
        "$ref": "#/components/schemas/NeedAssignment"
      },
      {
        "type": "object",
        "properties": {
          "step": {
            "type": "string",
            "enum": [
              "arrived",
              "moving",
              "waiting"
            ]
          }
        },
        "required": [
          "step"
        ]
      }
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
          "hybride",
          "tentes"
        ],
        "description": "Typologie : camp de tentes, bâtiment en dur, ou les deux (hybride,\nADR 0054). Absent sur les abris enregistrés avant la typologie — lus\ncomme « en dur, nature inconnue »."
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ],
        "description": "Tenu par un militaire ou par un civil ; absent = civil. Un abri militaire se cache aux civils comme tout moyen militaire."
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
        "description": "Camp de tentes ou hybride : la capacité en découle (tentes × personnes par\ntente). `perTent` manque quand un plan composé mêle plusieurs tentes."
      },
      "perTent": {
        "type": "number"
      },
      "hardCapacity": {
        "type": "number",
        "description": "Hybride : les places du bâtiment ; le reste de la capacité est sous tente."
      },
      "capacity": {
        "type": "number"
      },
      "layout": {
        "$ref": "#/components/schemas/ShelterLayout"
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
      "needItems": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "chauffage",
            "couvertures",
            "eau",
            "eclairage",
            "enfance",
            "medical",
            "personnel",
            "psy",
            "sanitaires",
            "tentes",
            "vetements",
            "vivres"
          ]
        },
        "description": "Besoins choisis dans la liste (ADR 0035), dans l'ordre de la liste."
      },
      "needs": {
        "type": "string",
        "description": "Ce que la liste ne dit pas, en clair (« — » sinon)."
      },
      "lead": {
        "$ref": "#/components/schemas/EntityLead"
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident dont l'abri accueille les sinistrés (ADR 0036). Absent pour un\nabri hors opération (permanent, pré-positionné). Un lecteur qui ne voit\npas cet incident reçoit `incidentElsewhere` à la place (ADR 0032)."
      },
      "incidentElsewhere": {
        "type": "boolean",
        "description": "L'abri sert un incident hors de la portée du lecteur : son identifiant est tu."
      },
      "adults": {
        "type": "number"
      },
      "children": {
        "type": "number"
      },
      "elderly": {
        "type": "number"
      },
      "seeded": {
        "type": "boolean",
        "description": "Ligne semée par le code (référentiel ou démonstration) et jamais modifiée\ndepuis — voir `Incident.seeded`. Le premier changement d'un opérateur la\nretire : la ligne est alors la sienne, et une montée de version du seed\nne la remplace plus."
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
  "ShelterLayout": {
    "description": "Le plan tel qu'il est gardé, avec qui l'a composé et quand.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "w": {
        "type": "number",
        "description": "Le terrain clos, en mètres : d'est en ouest, du nord au sud."
      },
      "d": {
        "type": "number"
      },
      "gateX": {
        "type": "number",
        "description": "Le portail, sur le côté sud."
      },
      "parts": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ShelterPart"
        }
      }
    },
    "required": [
      "at",
      "by",
      "w",
      "d",
      "gateX",
      "parts"
    ]
  },
  "ShelterPart": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "Repère du composant dans ce plan (« p12 »)."
      },
      "type": {
        "type": "string",
        "enum": [
          "children",
          "dorm",
          "hall",
          "kitchen",
          "mast",
          "medical",
          "parking",
          "pitch",
          "reception",
          "road",
          "store",
          "tents",
          "toilets",
          "tree",
          "water",
          "wing"
        ]
      },
      "x": {
        "type": "number",
        "description": "Centre, en mètres depuis le centre du terrain : x vers l'est, z vers le sud."
      },
      "z": {
        "type": "number"
      },
      "rot": {
        "type": "number",
        "description": "Rotation en degrés, par pas de 15 ; à 0 la façade regarde le sud, à 90 l'est."
      },
      "count": {
        "type": "number",
        "description": "Tentes du bloc, cabines, véhicules."
      },
      "perTent": {
        "type": "number",
        "description": "Bloc de tentes : personnes par tente."
      },
      "rows": {
        "type": "number",
        "description": "Bloc de tentes : une rangée, ou deux face à face."
      },
      "rooms": {
        "type": "number",
        "description": "Bâtiment : salles par niveau, niveaux."
      },
      "levels": {
        "type": "number"
      },
      "beds": {
        "type": "number",
        "description": "Bâtiment ou grande salle : places."
      },
      "tanks": {
        "type": "number",
        "description": "Point d'eau : réservoirs, volume de chacun en m³, robinets."
      },
      "tankM3": {
        "type": "number"
      },
      "taps": {
        "type": "number"
      },
      "w": {
        "type": "number",
        "description": "Voie : longueur et largeur."
      },
      "d": {
        "type": "number"
      }
    },
    "required": [
      "id",
      "type",
      "x",
      "z",
      "rot"
    ]
  },
  "SignalApplied": {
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
  "SignalDecision": {
    "type": "object",
    "properties": {
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "note": {
        "type": "string"
      }
    },
    "required": [
      "by",
      "byName",
      "at"
    ]
  },
  "SignalNotice": {
    "description": "Un signalement à confirmer, ou la réponse à celui qu'on a envoyé.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "signal"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "attached",
          "confirmed",
          "received",
          "rejected"
        ]
      },
      "signalId": {
        "type": "string"
      },
      "titre": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident ouvert, ou celui auquel il est rattaché."
      },
      "note": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "signalId",
      "titre",
      "region",
      "byName",
      "id",
      "at"
    ]
  },
  "SignalView": {
    "description": "Un signalement tel que l'écran le reçoit (sans le marqueur de démonstration).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident ouvert, ou celui auquel le signalement est rattaché."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "[lng, lat]"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "type": {
        "type": "string",
        "description": "Identifiant d'un type du catalogue des incidents."
      },
      "place": {
        "type": "string"
      },
      "source": {
        "type": "string",
        "enum": [
          "partner",
          "seen",
          "told"
        ]
      },
      "decision": {
        "$ref": "#/components/schemas/SignalDecision"
      },
      "state": {
        "type": "string",
        "enum": [
          "attached",
          "confirmed",
          "pending",
          "rejected"
        ]
      },
      "title": {
        "type": "string"
      },
      "desc": {
        "type": "string"
      },
      "sev": {
        "type": "string",
        "enum": [
          "high",
          "low",
          "medium"
        ]
      },
      "region": {
        "type": "string"
      },
      "byRole": {
        "type": "string",
        "description": "Rôle tenu par celui qui signale."
      }
    },
    "required": [
      "id",
      "ll",
      "at",
      "by",
      "byName",
      "type",
      "place",
      "source",
      "state",
      "title",
      "desc",
      "sev",
      "region",
      "byRole"
    ]
  },
  "SignalsBoardView": {
    "type": "object",
    "properties": {
      "signals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SignalView"
        },
        "description": "Ceux à trancher d'abord, puis les plus récents."
      },
      "canSend": {
        "type": "boolean",
        "description": "Le compte peut signaler (`signals:create`)."
      },
      "canDecide": {
        "type": "boolean",
        "description": "Le compte peut confirmer, rattacher ou écarter (`signals:update`)."
      }
    },
    "required": [
      "signals",
      "canSend",
      "canDecide"
    ]
  },
  "Signature": {
    "type": "object",
    "properties": {
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "by",
      "byName"
    ]
  },
  "SiteKind": {
    "type": "string",
    "enum": [
      "hospital",
      "shelter",
      "unit"
    ]
  },
  "SiteRef": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital"
        ]
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "nom"
    ]
  },
  "SitrepDueNotice": {
    "description": "Un compte rendu se fait attendre : celui qui conduit relance le responsable (ADR 0075).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "sitrep_due"
        ]
      },
      "nom": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "nom",
      "byName",
      "id",
      "at"
    ]
  },
  "SitrepList": {
    "description": "Comptes rendus, du plus récent au plus ancien, et la cadence attendue.",
    "type": "object",
    "properties": {
      "sitreps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SitrepView"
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
  "SitrepNotice": {
    "description": "Un responsable vient de rendre compte : aux postes qui conduisent l'opération qu'il sert.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "sitrep"
        ]
      },
      "sitrepId": {
        "type": "string"
      },
      "nom": {
        "type": "string",
        "description": "L'entité qui rend compte."
      },
      "state": {
        "type": "string",
        "enum": [
          "nominal",
          "overwhelmed",
          "strained"
        ]
      },
      "byName": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "Les besoins écrits par le responsable."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "sitrepId",
      "nom",
      "state",
      "byName",
      "id",
      "at"
    ]
  },
  "SitrepReminder": {
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "againAt": {
        "type": "string",
        "description": "À partir de quand l'entité peut être relancée de nouveau (ISO 8601)."
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "againAt",
      "byName"
    ]
  },
  "SitrepView": {
    "description": "Un compte rendu tel que l'écran le reçoit : l'entité a un nom et un côté, son auteur un nom.",
    "type": "object",
    "properties": {
      "nom": {
        "type": "string"
      },
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "byName": {
        "type": "string"
      },
      "number": {
        "type": "number",
        "description": "Numéro d'ordre — un compte rendu publié est immuable et numéroté."
      },
      "id": {
        "type": "string"
      },
      "entityKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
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
      "entityId": {
        "type": "string"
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
      "incidentIds": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les opérations que l'entité servait en rendant compte."
      },
      "publishedAt": {
        "type": "string"
      }
    },
    "required": [
      "nom",
      "side",
      "byName",
      "number",
      "id",
      "entityKind",
      "state",
      "entityId",
      "author",
      "publishedAt"
    ]
  },
  "SketchActor": {
    "type": "object",
    "properties": {
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      }
    },
    "required": [
      "by",
      "byName",
      "byRole"
    ]
  },
  "SketchSide": {
    "type": "string",
    "enum": [
      "civil",
      "military"
    ]
  },
  "SketchView": {
    "description": "Un croquis tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "mine": {
        "type": "boolean",
        "description": "Ce compte l'a dessiné."
      },
      "may": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "edit",
            "erase"
          ]
        },
        "description": "Ce que ce compte peut en faire."
      },
      "id": {
        "type": "string",
        "description": "`CRQ-n`."
      },
      "incidentId": {
        "type": "string",
        "description": "L'opération qu'il concerne."
      },
      "kind": {
        "type": "string",
        "enum": [
          "arrow",
          "circle",
          "line",
          "point",
          "text",
          "zone"
        ]
      },
      "note": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "edited": {
        "allOf": [
          {
            "$ref": "#/components/schemas/SketchActor"
          },
          {
            "type": "object",
            "properties": {
              "at": {
                "type": "string"
              }
            },
            "required": [
              "at"
            ]
          }
        ],
        "description": "Qui l'a changé en dernier, et quand."
      },
      "label": {
        "type": "string",
        "description": "Le nom écrit à côté ; le texte lui-même pour un texte posé."
      },
      "side": {
        "$ref": "#/components/schemas/SketchSide"
      },
      "byRole": {
        "type": "string"
      },
      "audience": {
        "type": "string",
        "enum": [
          "all",
          "me",
          "side"
        ]
      },
      "color": {
        "type": "string",
        "enum": [
          "black",
          "blue",
          "green",
          "orange",
          "red",
          "violet"
        ]
      },
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/LngLat"
        },
        "description": "Le point, le centre du cercle, le trait ou le contour."
      },
      "radiusM": {
        "type": "number",
        "description": "Le rayon d'un cercle, en mètres."
      }
    },
    "required": [
      "mine",
      "may",
      "id",
      "kind",
      "at",
      "by",
      "byName",
      "label",
      "side",
      "byRole",
      "audience",
      "color",
      "points"
    ]
  },
  "SketchesBoardView": {
    "type": "object",
    "properties": {
      "sketches": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SketchView"
        },
        "description": "Du plus récent au plus ancien."
      },
      "draws": {
        "type": "boolean",
        "description": "Ce compte dessine."
      }
    },
    "required": [
      "sketches",
      "draws"
    ]
  },
  "Sought": {
    "type": "object",
    "properties": {
      "lastName": {
        "type": "string"
      },
      "firstName": {
        "type": "string"
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m"
        ]
      },
      "age": {
        "type": "number"
      },
      "lastSeen": {
        "type": "string",
        "description": "Où la personne a été vue pour la dernière fois, en clair."
      },
      "marks": {
        "type": "string",
        "description": "Ce qui aide à la reconnaître : vêtement, cicatrice, téléphone porté."
      }
    },
    "required": [
      "lastName"
    ]
  },
  "Spread": {
    "description": "Un délai, tel qu'on le lit : ce que fait un cas sur deux, et ce que dépasse un cas sur dix.",
    "type": "object",
    "properties": {
      "samples": {
        "type": "number",
        "description": "Nombre de mesures."
      },
      "median": {
        "type": "number",
        "description": "Un cas sur deux prend moins (min)."
      },
      "slow": {
        "type": "number",
        "description": "Neuf cas sur dix prennent moins (min) ; en dessous de dix mesures, le plus long."
      }
    },
    "required": [
      "samples",
      "median",
      "slow"
    ]
  },
  "StandingItem": {
    "description": "Une chose que l'opération tient encore, telle que l'écran la reçoit.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "arriving",
          "body",
          "convoy",
          "equipment",
          "evacuating",
          "field_hospital",
          "homeless",
          "morgue",
          "people",
          "plan",
          "planned_tracing",
          "request",
          "shelter",
          "tracing",
          "tracker",
          "triage_point",
          "unit",
          "vehicles",
          "work_order",
          "work_to_check",
          "wounded"
        ]
      },
      "fate": {
        "type": "string",
        "enum": [
          "blocks",
          "ends",
          "stays"
        ]
      },
      "id": {
        "type": "string",
        "description": "L'unité, l'abri, la demande… ; pour des personnes ou du matériel, l'entité qui les prête."
      },
      "label": {
        "type": "string"
      },
      "count": {
        "type": "number",
        "description": "Combien : blessés en attente, personnes engagées, hébergés… Absent quand la chose compte pour une."
      },
      "beforeFarEnds": {
        "type": "boolean",
        "description": "Le PC FAR doit la régler avant de se retirer : personne ne pourrait plus le faire après lui."
      }
    },
    "required": [
      "kind",
      "fate",
      "id",
      "label"
    ]
  },
  "Steps": {
    "description": "À partir de quelle valeur le niveau devient jaune, orange, rouge.",
    "type": "object",
    "properties": {
      "yellow": {
        "type": "number"
      },
      "orange": {
        "type": "number"
      },
      "red": {
        "type": "number"
      },
      "falling": {
        "type": "boolean",
        "description": "Le danger croît quand la valeur baisse (le froid)."
      }
    },
    "required": [
      "yellow",
      "orange",
      "red"
    ]
  },
  "StockEntry": {
    "description": "Un article de parc avec ce qui en est engagé.",
    "type": "object",
    "properties": {
      "engaged": {
        "type": "number",
        "description": "Quantité actuellement sortie pour des incidents (engagements ouverts)."
      },
      "id": {
        "type": "string"
      },
      "desig": {
        "type": "string"
      },
      "cat": {
        "type": "string"
      },
      "cond": {
        "type": "string"
      },
      "unitId": {
        "type": "string"
      },
      "unitName": {
        "type": "string"
      },
      "stock": {
        "type": "number"
      },
      "threshold": {
        "type": "number"
      }
    },
    "required": [
      "engaged",
      "id",
      "desig",
      "cat",
      "cond",
      "unitId",
      "unitName",
      "stock",
      "threshold"
    ]
  },
  "StockItemView": {
    "description": "Un article, tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "level": {
        "type": "string",
        "enum": [
          "low",
          "ok",
          "out"
        ]
      },
      "usedDay": {
        "type": "number",
        "description": "Consommé par les soins depuis 24 heures."
      },
      "unit": {
        "type": "string",
        "enum": [
          "bag",
          "bottle",
          "box",
          "dose",
          "litre",
          "piece",
          "ration"
        ]
      },
      "low": {
        "type": "number",
        "description": "Le seuil : en dessous, l'article manque. Zéro : on ne le surveille pas."
      },
      "id": {
        "type": "string",
        "description": "`ART-n`."
      },
      "updatedAt": {
        "type": "string"
      },
      "qty": {
        "type": "number"
      },
      "name": {
        "type": "string"
      },
      "family": {
        "type": "string",
        "enum": [
          "blood",
          "dressing",
          "drugs",
          "oxygen",
          "sterile",
          "supplies"
        ]
      },
      "updatedByName": {
        "type": "string"
      }
    },
    "required": [
      "level",
      "usedDay",
      "unit",
      "low",
      "id",
      "updatedAt",
      "qty",
      "name",
      "family",
      "updatedByName"
    ]
  },
  "StockSlipKind": {
    "type": "string",
    "enum": [
      "count",
      "in",
      "opened",
      "sent",
      "used"
    ]
  },
  "StockSlipRow": {
    "description": "Une ligne de bon : l'article tel qu'il se nommait alors.",
    "type": "object",
    "properties": {
      "itemId": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "unit": {
        "type": "string",
        "enum": [
          "bag",
          "bottle",
          "box",
          "dose",
          "litre",
          "piece",
          "ration"
        ]
      },
      "delta": {
        "type": "number",
        "description": "Variation signée."
      },
      "after": {
        "type": "number"
      }
    },
    "required": [
      "itemId",
      "name",
      "unit",
      "delta",
      "after"
    ]
  },
  "StockSlipView": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "`BS-n`."
      },
      "kind": {
        "$ref": "#/components/schemas/StockSlipKind"
      },
      "note": {
        "type": "string"
      },
      "at": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "place": {
        "type": "string",
        "description": "Reçu : d'où ; cédé : où. Vide sinon."
      },
      "needId": {
        "type": "string",
        "nullable": true,
        "description": "La demande que cette arrivée referme."
      },
      "rows": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/StockSlipRow"
        }
      }
    },
    "required": [
      "id",
      "kind",
      "note",
      "at",
      "byName",
      "place",
      "needId",
      "rows"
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
        "type": "string",
        "description": "Heure « HH:MM » du rattachement, à l'heure du serveur. Voir `createdAt`."
      },
      "createdAt": {
        "type": "string",
        "description": "Instant du rattachement (ISO) — absent des lignes écrites avant ce champ."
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
  "Substance": {
    "description": "Substance chimique du catalogue (source : table 1 de l'ERG 2024).",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "un": {
        "type": "string",
        "description": "Numéro ONU (étiquette orange des transports de matières dangereuses).\n\nOPTIONNEL depuis le lot N-3d : 1 361 produits du référentiel n'en ont pas\n— ils ne voyagent pas sous régime ADR mais restent dangereux, et une\nbibliothèque de consultation n'a aucune raison de les taire."
      },
      "cas": {
        "type": "string",
        "description": "Numéro CAS — clé de recherche dans les bases chimiques."
      },
      "ergGuide": {
        "type": "string",
        "description": "Guide orange ERG correspondant (consignes d'intervention)."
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
      "synonyms": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Synonymes et noms commerciaux — la recherche doit les trouver."
      },
      "hazardClass": {
        "type": "string",
        "description": "Classe de danger ADR (pilote le pictogramme, lot N-1)."
      },
      "state": {
        "type": "string",
        "enum": [
          "gas",
          "liquid"
        ],
        "description": "État physique au rejet — pilote le symbole et le vocabulaire de l'UI."
      },
      "small": {
        "$ref": "#/components/schemas/ErgDistances"
      },
      "large": {
        "$ref": "#/components/schemas/ErgDistances"
      },
      "sheet": {
        "$ref": "#/components/schemas/SubstanceSheet"
      },
      "sheetVerified": {
        "type": "boolean",
        "description": "La FICHE a-t-elle été confrontée à la fiche CAMEO Chemicals (NOAA) ?\n\nDistinct de `ergVerified`, qui ne porte que sur les distances. Une fiche\njuste n'implique pas des distances justes, et l'inverse non plus."
      },
      "ergVerified": {
        "type": "boolean",
        "description": "`true` = distances relevées sur la fiche CAMEO Chemicals (NOAA) alignée\nERG 2024. `false` = ordres de grandeur d'éditions antérieures, à confirmer\nsur la table 1 de l'ERG 2024 avant tout emploi opérationnel — l'UI\nl'affiche."
      }
    },
    "required": [
      "id",
      "ergGuide",
      "labels",
      "state",
      "ergVerified"
    ]
  },
  "SubstanceLibrary": {
    "description": "Bibliothèque consultable : la page demandée, le compte réel, l'index A–Z et la provenance.",
    "type": "object",
    "properties": {
      "substances": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/SubstanceSummary"
        }
      },
      "matched": {
        "type": "number",
        "description": "Nombre d'entrées CORRESPONDANTES, avant le plafond de `limit`."
      },
      "index": {
        "type": "object",
        "properties": {},
        "additionalProperties": {
          "type": "number"
        },
        "description": "Effectif par lettre sur TOUTE la bibliothèque — alimente l'index A–Z."
      },
      "provenance": {
        "allOf": [
          {
            "type": "object",
            "properties": {
              "total": {
                "type": "number"
              },
              "ergVerified": {
                "type": "number"
              },
              "withErgDistances": {
                "type": "number"
              },
              "sheetVerified": {
                "type": "number"
              },
              "withSheet": {
                "type": "number"
              }
            },
            "required": [
              "total",
              "ergVerified",
              "withErgDistances",
              "sheetVerified",
              "withSheet"
            ]
          },
          {
            "type": "object",
            "properties": {
              "origins": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "source": {
                      "type": "string"
                    },
                    "retrievedAt": {
                      "type": "string"
                    },
                    "authorization": {
                      "type": "string"
                    },
                    "count": {
                      "type": "number"
                    }
                  },
                  "required": [
                    "source",
                    "retrievedAt",
                    "authorization",
                    "count"
                  ]
                },
                "nullable": true
              }
            },
            "required": [
              "origins"
            ]
          }
        ]
      }
    },
    "required": [
      "substances",
      "matched",
      "index",
      "provenance"
    ]
  },
  "SubstanceList": {
    "description": "Catalogue des substances, tel que `GET /nrbc/substances` le sert.",
    "type": "object",
    "properties": {
      "substances": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Substance"
        }
      }
    },
    "required": [
      "substances"
    ]
  },
  "SubstanceSheet": {
    "description": "Fiche opérationnelle d'une substance — dimension « CAMEO Chemicals » (lot N-3).\n\nL'ERG donne des DISTANCES ; CAMEO Chemicals donne le COMPORTEMENT : à quoi\nressemble le produit, où va son nuage, ce qu'il fait aux poumons, ce qu'il\nfait au contact de l'eau. Ce sont deux jeux de données distincts, et les\nconfondre conduirait à croire qu'une fiche vérifiée vaut distance vérifiée.\n\nTous les champs sont en français : ils sont lus par l'intervenant, pas par une\nmachine.",
    "type": "object",
    "properties": {
      "appearance": {
        "type": "string",
        "description": "Aspect et odeur — la reconnaissance sur zone commence par là."
      },
      "vaporDensity": {
        "type": "number",
        "description": "Densité de vapeur rapportée à l'air.\n`> 1` : le nuage rampe et s'accumule dans les points bas, les caves, les\nfosses. `< 1` : il s'élève. Ce seul chiffre change le sens d'évacuation."
      },
      "boilingPointC": {
        "type": "number"
      },
      "behaviour": {
        "type": "string",
        "description": "Comportement au rejet — ce que l'intervenant doit anticiper."
      },
      "health": {
        "type": "string"
      },
      "fire": {
        "type": "string"
      },
      "reactivity": {
        "type": "string",
        "description": "Réactivité et incompatibilités — l'eau en est souvent une."
      },
      "ppe": {
        "type": "string",
        "description": "Protection individuelle minimale."
      },
      "firstAid": {
        "type": "string",
        "description": "Conduite à tenir devant une victime — le geste, pas la théorie."
      },
      "fireFighting": {
        "type": "string",
        "description": "Lutte contre l'incendie : agents, précautions, ce qu'il ne faut pas faire."
      },
      "nonFireResponse": {
        "type": "string",
        "description": "Intervention hors incendie : endiguement, absorption, décontamination."
      },
      "profile": {
        "type": "string",
        "description": "Profil chimique — comportement détaillé, produits de décomposition."
      },
      "specialHazards": {
        "type": "string",
        "description": "Dangers particuliers signalés hors des rubriques précédentes."
      },
      "isolationAdvice": {
        "type": "string",
        "description": "Consignes d'isolement et d'évacuation rédigées (distinctes des distances ERG)."
      },
      "idlhPpm": {
        "type": "number",
        "description": "Seuil IDLH en ppm (NIOSH) — « immédiatement dangereux pour la vie ou la\nsanté ». Sert à qualifier une mesure de terrain, pas à poser un périmètre."
      },
      "flashPointC": {
        "type": "number",
        "description": "Point d'éclair en °C, quand la source n'est pas la NFPA."
      }
    },
    "required": [
      "appearance",
      "behaviour",
      "health",
      "fire",
      "reactivity",
      "ppe"
    ]
  },
  "SubstanceSummary": {
    "description": "Ce que la LISTE transporte : tout sauf la fiche, qui pèse trop.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "small": {
            "$ref": "#/components/schemas/ErgDistances"
          },
          "large": {
            "$ref": "#/components/schemas/ErgDistances"
          },
          "un": {
            "type": "string",
            "description": "Numéro ONU (étiquette orange des transports de matières dangereuses).\n\nOPTIONNEL depuis le lot N-3d : 1 361 produits du référentiel n'en ont pas\n— ils ne voyagent pas sous régime ADR mais restent dangereux, et une\nbibliothèque de consultation n'a aucune raison de les taire."
          },
          "ergGuide": {
            "type": "string",
            "description": "Guide orange ERG correspondant (consignes d'intervention)."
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
          "ergVerified": {
            "type": "boolean",
            "description": "`true` = distances relevées sur la fiche CAMEO Chemicals (NOAA) alignée\nERG 2024. `false` = ordres de grandeur d'éditions antérieures, à confirmer\nsur la table 1 de l'ERG 2024 avant tout emploi opérationnel — l'UI\nl'affiche."
          },
          "state": {
            "type": "string",
            "enum": [
              "gas",
              "liquid"
            ],
            "description": "État physique au rejet — pilote le symbole et le vocabulaire de l'UI."
          },
          "cas": {
            "type": "string",
            "description": "Numéro CAS — clé de recherche dans les bases chimiques."
          },
          "synonyms": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "Synonymes et noms commerciaux — la recherche doit les trouver."
          },
          "hazardClass": {
            "type": "string",
            "description": "Classe de danger ADR (pilote le pictogramme, lot N-1)."
          },
          "sheetVerified": {
            "type": "boolean",
            "description": "La FICHE a-t-elle été confrontée à la fiche CAMEO Chemicals (NOAA) ?\n\nDistinct de `ergVerified`, qui ne porte que sur les distances. Une fiche\njuste n'implique pas des distances justes, et l'inverse non plus."
          }
        },
        "required": [
          "id",
          "ergGuide",
          "labels",
          "ergVerified",
          "state"
        ]
      },
      {
        "type": "object",
        "properties": {
          "hasSheet": {
            "type": "boolean"
          }
        },
        "required": [
          "hasSheet"
        ]
      }
    ]
  },
  "TacticalPost": {
    "description": "Un PC tactique : un par zone, quand le chef du PC FAR le décide.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "« PCT-1 », dans l'incident."
      },
      "zone": {
        "type": "string",
        "description": "Sa zone d'action ; vide : tout l'incident."
      },
      "installed": {
        "$ref": "#/components/schemas/CommandAct"
      },
      "seats": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/CommandSeat"
        }
      }
    },
    "required": [
      "id",
      "zone",
      "installed",
      "seats"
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
  "Toll": {
    "description": "Bilan lu : cinq natures disjointes et leur somme.",
    "type": "object",
    "properties": {
      "dead": {
        "type": "number"
      },
      "injured": {
        "type": "number"
      },
      "infected": {
        "type": "number"
      },
      "contaminated": {
        "type": "number"
      },
      "missing": {
        "type": "number"
      },
      "total": {
        "type": "number"
      }
    },
    "required": [
      "dead",
      "injured",
      "infected",
      "contaminated",
      "missing",
      "total"
    ]
  },
  "Trace": {
    "description": "Une trace d'une personne ou d'une famille dans les registres d'IRIS.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "description": "Stable d'une lecture à l'autre : `family:FA-12`, `victim:VIC-3`, `record:MR-4`."
      },
      "source": {
        "type": "string",
        "enum": [
          "field",
          "hospital",
          "morgue",
          "shelter"
        ]
      },
      "state": {
        "type": "string",
        "enum": [
          "dead",
          "injured",
          "left",
          "missing",
          "sheltered"
        ]
      },
      "name": {
        "type": "string",
        "description": "Le nom tel que le registre l'écrit."
      },
      "place": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "description": "L'abri, l'hôpital ou la morgue ; à défaut le lieu, en clair."
      },
      "to": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "home",
              "hospital",
              "other",
              "relatives",
              "shelter"
            ]
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "kind"
        ],
        "description": "Une famille partie de l'abri : où elle allait."
      },
      "incidentId": {
        "type": "string"
      },
      "people": {
        "type": "number",
        "description": "Une famille : combien de personnes."
      },
      "age": {
        "type": "number"
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m",
          "unknown"
        ]
      },
      "signed": {
        "type": "boolean",
        "description": "Un mort : son identité est signée par une autorité."
      },
      "military": {
        "type": "boolean",
        "description": "Un militaire : son unité et le PC FAR suivent aussi sa famille."
      },
      "reference": {
        "type": "string",
        "description": "Le numéro du dossier, pour la morgue et l'hôpital."
      },
      "at": {
        "type": "string",
        "description": "Dernier changement (ISO 8601)."
      }
    },
    "required": [
      "key",
      "source",
      "state",
      "name",
      "place",
      "at"
    ]
  },
  "TraceHit": {
    "type": "object",
    "properties": {
      "closeness": {
        "type": "string",
        "enum": [
          "exact",
          "family",
          "near"
        ]
      },
      "key": {
        "type": "string",
        "description": "Stable d'une lecture à l'autre : `family:FA-12`, `victim:VIC-3`, `record:MR-4`."
      },
      "source": {
        "type": "string",
        "enum": [
          "field",
          "hospital",
          "morgue",
          "shelter"
        ]
      },
      "state": {
        "type": "string",
        "enum": [
          "dead",
          "injured",
          "left",
          "missing",
          "sheltered"
        ]
      },
      "name": {
        "type": "string",
        "description": "Le nom tel que le registre l'écrit."
      },
      "place": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "name"
        ],
        "description": "L'abri, l'hôpital ou la morgue ; à défaut le lieu, en clair."
      },
      "to": {
        "type": "object",
        "properties": {
          "kind": {
            "type": "string",
            "enum": [
              "home",
              "hospital",
              "other",
              "relatives",
              "shelter"
            ]
          },
          "name": {
            "type": "string"
          }
        },
        "required": [
          "kind"
        ],
        "description": "Une famille partie de l'abri : où elle allait."
      },
      "incidentId": {
        "type": "string"
      },
      "people": {
        "type": "number",
        "description": "Une famille : combien de personnes."
      },
      "age": {
        "type": "number"
      },
      "sex": {
        "type": "string",
        "enum": [
          "f",
          "m",
          "unknown"
        ]
      },
      "signed": {
        "type": "boolean",
        "description": "Un mort : son identité est signée par une autorité."
      },
      "military": {
        "type": "boolean",
        "description": "Un militaire : son unité et le PC FAR suivent aussi sa famille."
      },
      "reference": {
        "type": "string",
        "description": "Le numéro du dossier, pour la morgue et l'hôpital."
      },
      "at": {
        "type": "string",
        "description": "Dernier changement (ISO 8601)."
      }
    },
    "required": [
      "closeness",
      "key",
      "source",
      "state",
      "name",
      "place",
      "at"
    ]
  },
  "TracedRoad": {
    "description": "Un itinéraire tracé sur la carte de l'opération (ADR 0057), tel qu'un convoi le suit.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "state": {
        "type": "string",
        "enum": [
          "active",
          "lifted",
          "planned"
        ]
      }
    },
    "required": [
      "id",
      "name",
      "state"
    ]
  },
  "TracingHolder": {
    "description": "L'unité qui tient le tracé, telle que le lecteur a le droit de la connaître.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "Absent quand c'est une unité militaire que ce compte ne voit pas."
      },
      "name": {
        "type": "string"
      },
      "gone": {
        "type": "boolean",
        "description": "L'unité a quitté l'opération : plus personne ne le tient."
      }
    },
    "required": [
      "gone"
    ]
  },
  "TracingNotice": {
    "description": "Un périmètre, un barrage ou un itinéraire : à mettre en place, en place, déplacé ou levé (ADR 0057).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "tracing"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "active",
          "lifted",
          "moved",
          "planned"
        ]
      },
      "tracingId": {
        "type": "string"
      },
      "incidentId": {
        "type": "string"
      },
      "shape": {
        "type": "string",
        "enum": [
          "perimeter",
          "roadblock",
          "route"
        ]
      },
      "rule": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "La raison d'une levée, ou la remarque du tracé."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "tracingId",
      "incidentId",
      "shape",
      "rule",
      "name",
      "byName",
      "id",
      "at"
    ]
  },
  "TracingStep": {
    "type": "object",
    "properties": {
      "step": {
        "type": "string",
        "enum": [
          "active",
          "drawn",
          "lifted",
          "moved"
        ]
      },
      "at": {
        "type": "string"
      },
      "note": {
        "type": "string",
        "description": "Pourquoi le tracé est levé, si on l'a dit."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "byRole": {
        "type": "string"
      }
    },
    "required": [
      "step",
      "at",
      "by",
      "byName",
      "byRole"
    ]
  },
  "TracingView": {
    "description": "Un tracé tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "km": {
        "type": "number",
        "description": "La longueur d'un itinéraire."
      },
      "areaKm2": {
        "type": "number",
        "description": "La surface d'un périmètre."
      },
      "unit": {
        "$ref": "#/components/schemas/TracingHolder"
      },
      "may": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "edit",
            "erase",
            "lift",
            "place"
          ]
        },
        "description": "Ce que ce compte peut en faire maintenant."
      },
      "id": {
        "type": "string",
        "description": "`TRC-n`."
      },
      "incidentId": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": [
          "perimeter",
          "roadblock",
          "route"
        ]
      },
      "note": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "state": {
        "type": "string",
        "enum": [
          "active",
          "lifted",
          "planned"
        ]
      },
      "desk": {
        "type": "string",
        "enum": [
          "far",
          "pco",
          "pct"
        ]
      },
      "steps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TracingStep"
        },
        "description": "Du plus ancien au plus récent."
      },
      "points": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "minItems": 2,
          "maxItems": 2
        },
        "description": "Le contour, le centre du cercle, le barrage, ou les points de passage."
      },
      "radiusM": {
        "type": "number",
        "description": "Le rayon d'un périmètre tracé en cercle, en mètres."
      },
      "line": {
        "type": "array",
        "items": {
          "type": "array",
          "items": {
            "type": "number"
          },
          "minItems": 2,
          "maxItems": 2
        },
        "description": "La route suivie entre les points de passage, quand elle est connue."
      },
      "rule": {
        "type": "string",
        "enum": [
          "closed",
          "detour",
          "evacuate",
          "evacuation",
          "forbidden",
          "rescue"
        ]
      }
    },
    "required": [
      "may",
      "id",
      "incidentId",
      "kind",
      "name",
      "state",
      "desk",
      "steps",
      "points",
      "rule"
    ]
  },
  "TracingsBoardView": {
    "type": "object",
    "properties": {
      "tracings": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TracingView"
        },
        "description": "Du plus récent au plus ancien."
      },
      "drawsFor": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les opérations pour lesquelles ce compte trace."
      }
    },
    "required": [
      "tracings",
      "drawsFor"
    ]
  },
  "TrackedAircraft": {
    "description": "Un aéronef inscrit à la surveillance par un opérateur.",
    "type": "object",
    "properties": {
      "id": {
        "type": "string"
      },
      "code": {
        "type": "string",
        "description": "Code saisi, normalisé (majuscules, sans espaces ni tirets)."
      },
      "codeKind": {
        "$ref": "#/components/schemas/AircraftCodeKind"
      },
      "icao24": {
        "type": "string",
        "description": "Adresse OACI 24 bits, quand elle est connue (minuscules).\n\nRenseignée d'office si le code saisi EST une adresse OACI, sinon laissée à\nl'opérateur. C'est le seul appariement sans ambiguïté : dès qu'elle existe,\nelle prime sur l'indicatif et le squawk."
      },
      "label": {
        "type": "string",
        "description": "Libellé lisible affiché sur la carte (ex. « Canadair 01 »)."
      },
      "role": {
        "$ref": "#/components/schemas/AircraftRole"
      },
      "incidentId": {
        "type": "string",
        "description": "Incident auquel l'appareil est rattaché, si engagé."
      },
      "archived": {
        "type": "boolean",
        "description": "Un appareil archivé n'est plus interrogé ni affiché."
      },
      "addedAt": {
        "type": "string",
        "description": "ISO 8601."
      },
      "addedBy": {
        "type": "string",
        "description": "Identifiant de l'opérateur qui l'a inscrit (traçabilité)."
      }
    },
    "required": [
      "id",
      "code",
      "codeKind",
      "label",
      "role",
      "archived",
      "addedAt",
      "addedBy"
    ]
  },
  "TrackedAircraftState": {
    "description": "Un appareil inscrit, enrichi de sa position si le flux l'a vu.",
    "type": "object",
    "properties": {
      "aircraft": {
        "$ref": "#/components/schemas/TrackedAircraft"
      },
      "position": {
        "allOf": [
          {
            "$ref": "#/components/schemas/AircraftPosition"
          }
        ],
        "nullable": true
      },
      "status": {
        "$ref": "#/components/schemas/TrackingStatus"
      }
    },
    "required": [
      "aircraft",
      "position",
      "status"
    ]
  },
  "TrackerFix": {
    "description": "Une position relevée par un traceur, telle qu'ARGOS la conserve.",
    "type": "object",
    "properties": {
      "at": {
        "type": "number",
        "description": "Millisecondes UTC — l'horodatage du BOÎTIER, pas celui de la réception."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "[lng, lat] en degrés."
      },
      "speedKmh": {
        "type": "number"
      },
      "headingDeg": {
        "type": "number"
      },
      "altitudeM": {
        "type": "number"
      },
      "satellites": {
        "type": "number"
      },
      "priority": {
        "$ref": "#/components/schemas/AvlPriority"
      }
    },
    "required": [
      "at",
      "ll",
      "speedKmh",
      "headingDeg",
      "altitudeM",
      "satellites",
      "priority"
    ]
  },
  "TrackerSource": {
    "description": "D'où viennent les positions.\n - `device` : un boîtier FMC920 sur le réseau, identifié par son IMEI à la\n   poignée de main TCP (ADR 0008) ;\n - `app`    : le compte d'un personnel partage la position de son téléphone\n   depuis l'application ; seul CE compte peut verser ses positions, et un\n   compte n'a qu'un partage (ADR 0008, révision).",
    "type": "string",
    "enum": [
      "app",
      "device"
    ]
  },
  "TrackerTarget": {
    "type": "object",
    "properties": {
      "kind": {
        "$ref": "#/components/schemas/TrackerTargetKind"
      },
      "id": {
        "type": "string",
        "description": "Identifiant du moyen dans son propre registre (U1, VEH-12, matricule…)."
      }
    },
    "required": [
      "kind",
      "id"
    ]
  },
  "TrackerTargetKind": {
    "description": "Ce qu'un traceur équipe.\n\nLe rattachement est TYPÉ plutôt que d'être un identifiant nu : ARGOS suit des\nunités, des véhicules et des personnels, et un boîtier posé sur une ambulance\nne se lit pas comme un boîtier porté par un chef de détachement. Le type dit\ncomment interpréter la trace.",
    "type": "string",
    "enum": [
      "equipment",
      "personnel",
      "unit",
      "vehicle"
    ]
  },
  "TrackerView": {
    "description": "Un traceur tel qu'un poste le lit.",
    "type": "object",
    "properties": {
      "side": {
        "type": "string",
        "enum": [
          "civil",
          "military"
        ]
      },
      "means": {
        "type": "object",
        "properties": {
          "label": {
            "type": "string",
            "description": "« 7e Régiment Aéroporté », « 12345-A-6 », « Adj. K. Slimani »."
          },
          "detail": {
            "type": "string",
            "description": "La ville de l'unité, le modèle du véhicule, la fonction de la personne, la catégorie de l'article."
          },
          "holderKind": {
            "type": "string",
            "enum": [
              "field_hospital",
              "hospital",
              "morgue",
              "shelter",
              "unit"
            ]
          },
          "holderId": {
            "type": "string"
          },
          "holderName": {
            "type": "string"
          }
        },
        "required": [
          "label",
          "detail",
          "holderKind",
          "holderId",
          "holderName"
        ],
        "nullable": true,
        "description": "Le moyen équipé ; `null` s'il n'y en a pas, ou si son registre ne le connaît plus (`target` reste)."
      },
      "incidentElsewhere": {
        "type": "boolean",
        "description": "L'opération est hors de la portée du lecteur : `incidentId` la tait."
      },
      "incidentFollowed": {
        "type": "boolean",
        "description": "L'opération n'est pas dite du traceur : c'est celle où le moyen est engagé, et elle le suivra."
      },
      "id": {
        "type": "string"
      },
      "incidentId": {
        "type": "string",
        "nullable": true,
        "description": "Opération sur laquelle le moyen est engagé, quand on la dit ; sinon, celle où son registre l'engage."
      },
      "createdAt": {
        "type": "string"
      },
      "label": {
        "type": "string",
        "description": "Nom d'usage : « Ambulance 04 », « VLTT Cne Alami »."
      },
      "target": {
        "allOf": [
          {
            "$ref": "#/components/schemas/TrackerTarget"
          }
        ],
        "nullable": true
      },
      "imei": {
        "type": "string",
        "description": "IMEI à 15 chiffres — la seule identité que le boîtier présente. Pour un\npartage par l'application : la clé `app:<matricule>`, qu'aucun boîtier ne\npeut présenter."
      },
      "source": {
        "$ref": "#/components/schemas/TrackerSource"
      },
      "account": {
        "type": "string",
        "description": "Partage par l'application : le compte (matricule) qui partage sa position."
      },
      "archived": {
        "type": "boolean",
        "description": "Traceur retiré du service sans être effacé : il cesse d'être admis à la\npoignée de main et sort des cartes, mais son historique reste lisible."
      },
      "createdBy": {
        "type": "string"
      },
      "last": {
        "allOf": [
          {
            "$ref": "#/components/schemas/TrackerFix"
          }
        ],
        "nullable": true,
        "description": "Dernière position EXPLOITABLE reçue, ou `null` si le boîtier n'a jamais eu de fix."
      },
      "lastSeenAt": {
        "type": "string",
        "nullable": true,
        "description": "Dernier contact, fix ou non. Distinct de `last` à dessein : un boîtier peut\némettre fidèlement depuis un sous-sol sans jamais se localiser. Confondre\nles deux ferait passer un boîtier vivant pour un boîtier muet."
      },
      "trail": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TrackerFix"
        },
        "description": "Trace récente, du plus ancien au plus récent. Bornée — voir TRAIL_MAX."
      }
    },
    "required": [
      "side",
      "means",
      "id",
      "incidentId",
      "createdAt",
      "label",
      "target",
      "imei",
      "source",
      "archived",
      "createdBy",
      "last",
      "lastSeenAt",
      "trail"
    ]
  },
  "TrackingStatus": {
    "description": "État de suivi d'un appareil inscrit.",
    "type": "string",
    "enum": [
      "airborne",
      "ground",
      "no_signal"
    ]
  },
  "TransportBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "movements": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TransportMovement"
        },
        "description": "Les mouvements des incidents que le compte voit : en route d'abord, puis prévus, puis arrivés et annulés."
      },
      "canCreate": {
        "type": "boolean",
        "description": "Le compte peut inscrire un mouvement (`dispatch:create`)."
      },
      "canEdit": {
        "type": "boolean",
        "description": "Le compte peut modifier, faire partir, suivre, annuler (`dispatch:update`)."
      },
      "fleet": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FleetVehicle"
        },
        "description": "Les véhicules nommés des unités, pour composer un mouvement (vide sans droit d'écriture ou sans lecture de l'équipement)."
      }
    },
    "required": [
      "movements",
      "canCreate",
      "canEdit",
      "fleet"
    ]
  },
  "TransportEvent": {
    "description": "Un geste sur une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "arrived",
          "cancelled",
          "changed",
          "created",
          "departed",
          "report"
        ]
      },
      "at": {
        "type": "string"
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "fields": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "`changed` : les champs modifiés."
      },
      "note": {
        "type": "string",
        "description": "`report`, `cancelled` : l'observation ou le motif."
      },
      "etaMin": {
        "type": "number",
        "description": "`report` : le temps restant annoncé, en minutes."
      },
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "description": "`report` : la position annoncée."
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "TransportLoad": {
    "description": "Du matériel pris dans un parc pour ce convoi : il est engagé sur l'opération (`AF-n`).",
    "type": "object",
    "properties": {
      "engagementId": {
        "type": "string"
      },
      "itemId": {
        "type": "string",
        "description": "L'article du parc (`EQ-n`)."
      },
      "label": {
        "type": "string"
      },
      "qty": {
        "type": "number"
      },
      "unitId": {
        "type": "string",
        "description": "L'unité dont il sort."
      },
      "unitName": {
        "type": "string"
      }
    },
    "required": [
      "engagementId",
      "itemId",
      "label",
      "qty",
      "unitId",
      "unitName"
    ]
  },
  "TransportMovement": {
    "description": "Un mouvement tel que l'écran le reçoit : sans le marqueur de démonstration, avec ce qui se calcule à la lecture.",
    "allOf": [
      {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "description": "`TR-n`."
          },
          "incidentId": {
            "type": "string"
          },
          "kind": {
            "type": "string",
            "enum": [
              "logistics",
              "medevac",
              "other",
              "rescue",
              "supply"
            ]
          },
          "history": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/TransportEvent"
            }
          },
          "note": {
            "type": "string"
          },
          "status": {
            "type": "string",
            "enum": [
              "arrived",
              "cancelled",
              "en_route",
              "planned"
            ]
          },
          "createdAt": {
            "type": "string"
          },
          "updatedAt": {
            "type": "string"
          },
          "origin": {
            "$ref": "#/components/schemas/TransportPlace"
          },
          "label": {
            "type": "string"
          },
          "cancelNote": {
            "type": "string"
          },
          "needId": {
            "type": "string",
            "description": "La demande à laquelle il répond (`REQ-n`)."
          },
          "side": {
            "type": "string",
            "enum": [
              "civil",
              "military"
            ],
            "description": "Qui l'a inscrit ; absent : les militaires."
          },
          "means": {
            "type": "string",
            "description": "Moyens en clair (ce que le parc des unités ne nomme pas : hélicoptère, camions loués…)."
          },
          "loads": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/TransportLoad"
            },
            "description": "Le matériel pris dans les parcs pour lui."
          },
          "vehicleIds": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "description": "Véhicules nommés (`VH-n`) du parc des unités."
          },
          "destination": {
            "$ref": "#/components/schemas/TransportPlace"
          },
          "routeId": {
            "type": "string",
            "description": "L'itinéraire suivi (`TRC-n`), quand il est connu."
          },
          "cargo": {
            "type": "string"
          },
          "durationMin": {
            "type": "number",
            "description": "Durée de trajet prévue, en minutes."
          },
          "departAt": {
            "type": "string",
            "nullable": true,
            "description": "Heure du départ, `null` avant."
          },
          "plannedEtaAt": {
            "type": "string",
            "nullable": true,
            "description": "Heure d'arrivée prévue au départ (départ + durée) : la référence du retard."
          },
          "etaAt": {
            "type": "string",
            "nullable": true,
            "description": "Heure d'arrivée attendue, revue par les points de situation."
          },
          "arrivedAt": {
            "type": "string",
            "nullable": true
          },
          "cancelledAt": {
            "type": "string",
            "nullable": true
          },
          "lastReport": {
            "allOf": [
              {
                "$ref": "#/components/schemas/TransportReport"
              }
            ],
            "nullable": true
          }
        },
        "required": [
          "id",
          "incidentId",
          "kind",
          "history",
          "note",
          "status",
          "createdAt",
          "updatedAt",
          "origin",
          "label",
          "cancelNote",
          "means",
          "vehicleIds",
          "destination",
          "cargo",
          "durationMin",
          "departAt",
          "plannedEtaAt",
          "etaAt",
          "arrivedAt",
          "cancelledAt",
          "lastReport"
        ]
      },
      {
        "$ref": "#/components/schemas/MovementReading"
      },
      {
        "type": "object",
        "properties": {
          "canConduct": {
            "type": "boolean",
            "description": "Ce compte le conduit : il le modifie, le fait partir, le suit, l'annule. Chaque côté conduit ses convois."
          },
          "canReceive": {
            "type": "boolean",
            "description": "Ce compte peut en déclarer l'arrivée : il le conduit, ou c'est à lui qu'il vient."
          },
          "discreet": {
            "type": "boolean",
            "description": "Son départ et ses moyens sont tus : il vient des militaires, pour un civil."
          },
          "incidentTitle": {
            "type": "string",
            "description": "Titre de l'incident."
          },
          "vehicles": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/MovementVehicle"
            }
          },
          "route": {
            "$ref": "#/components/schemas/TracedRoad"
          },
          "road": {
            "type": "array",
            "items": {
              "type": "array",
              "items": {
                "type": "number"
              },
              "minItems": 2,
              "maxItems": 2
            },
            "description": "Le chemin à dessiner, du départ à la destination par cet itinéraire ; vide sans itinéraire ouvert."
          },
          "bars": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/RoadBar"
            },
            "description": "Ce qui barre la route devant lui, en place d'abord (ADR 0073)."
          }
        },
        "required": [
          "canConduct",
          "canReceive",
          "discreet",
          "incidentTitle",
          "vehicles",
          "road",
          "bars"
        ]
      }
    ]
  },
  "TransportPlace": {
    "description": "Un lieu nommé et sa position [longitude, latitude].",
    "type": "object",
    "properties": {
      "label": {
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
      "label",
      "ll"
    ]
  },
  "TransportReport": {
    "description": "Le dernier point de situation déclaré.",
    "type": "object",
    "properties": {
      "ll": {
        "type": "array",
        "items": {
          "type": "number"
        },
        "minItems": 2,
        "maxItems": 2,
        "nullable": true,
        "description": "Position déclarée, `null` si le point n'en donnait pas."
      },
      "at": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      }
    },
    "required": [
      "ll",
      "at",
      "byName"
    ]
  },
  "TriageBoardView": {
    "description": "Ce que l'écran reçoit.",
    "type": "object",
    "properties": {
      "points": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriagePointView"
        },
        "description": "Les points de tri : ouverts d'abord, puis dans l'ordre de leur ouverture."
      },
      "victims": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriageVictimView"
        },
        "description": "Les fiches, dans l'ordre où elles demandent l'attention : sur site, en\névacuation, admises, laissées libres, confiées à une morgue ; puis rouge, jaune, vert, noir ;\npuis la plus anciennement triée d'abord."
      },
      "opensFor": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriagePlace"
        },
        "description": "Ce que le compte peut servir en ouvrant un point ; vide, il n'en ouvre pas."
      },
      "canDelete": {
        "type": "boolean",
        "description": "Le compte peut retirer une fiche ou un point vide (`triage:delete`, Super Administrateur)."
      }
    },
    "required": [
      "points",
      "victims",
      "opensFor",
      "canDelete"
    ]
  },
  "TriageColor": {
    "description": "Catégorie START : urgence absolue, urgence relative, blessé léger, décédé.",
    "type": "string",
    "enum": [
      "black",
      "green",
      "red",
      "yellow"
    ]
  },
  "TriageEvent": {
    "description": "Un geste sur une fiche.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "bed_asked",
          "bed_cancelled",
          "bed_refused",
          "bed_reserved",
          "moved",
          "retriaged",
          "tagged"
        ]
      },
      "at": {
        "type": "string",
        "description": "Horodatage serveur (ISO 8601)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "color": {
        "type": "string",
        "enum": [
          "black",
          "green",
          "red",
          "yellow"
        ],
        "description": "Catégorie posée (enregistrement, nouveau tri)."
      },
      "stage": {
        "type": "string",
        "enum": [
          "evacuating",
          "hospital",
          "morgue",
          "released",
          "site"
        ],
        "description": "Étape prise (déplacement)."
      },
      "destination": {
        "type": "string",
        "description": "L'établissement visé, demandé ou rejoint."
      },
      "reason": {
        "type": "string",
        "description": "Pourquoi un établissement ne peut pas recevoir."
      }
    },
    "required": [
      "kind",
      "at",
      "by",
      "byName"
    ]
  },
  "TriageGesture": {
    "description": "Ce qu'un compte peut faire d'une fiche.",
    "type": "string",
    "enum": [
      "admit",
      "answer_bed",
      "arrive",
      "ask_bed",
      "cancel_bed",
      "depart",
      "entrust",
      "release",
      "retriage",
      "return"
    ]
  },
  "TriagePlace": {
    "description": "Un incident ouvert, ou l'hôpital de campagne du compte.",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "incident"
        ]
      },
      "id": {
        "type": "string"
      },
      "nom": {
        "type": "string"
      }
    },
    "required": [
      "kind",
      "id",
      "nom"
    ]
  },
  "TriagePointView": {
    "description": "Un point de tri tel que l'écran le reçoit.",
    "type": "object",
    "properties": {
      "serves": {
        "type": "string",
        "description": "Le nom de l'incident servi, ou de l'hôpital de campagne dont il trie les arrivées."
      },
      "canKeep": {
        "type": "boolean",
        "description": "Le compte tient ce point : il y enregistre des victimes, le renomme, le ferme."
      },
      "id": {
        "type": "string",
        "description": "« TP-<n> », attribué par le serveur."
      },
      "incidentId": {
        "type": "string",
        "description": "L'incident que le point sert. Absent sur les points d'avant l'ADR 0048."
      },
      "open": {
        "type": "boolean",
        "description": "On y enregistre des victimes tant qu'il est ouvert."
      },
      "createdAt": {
        "type": "string",
        "description": "Ouverture (ISO 8601, heure du serveur)."
      },
      "by": {
        "type": "string"
      },
      "byName": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string",
        "description": "Dernier geste sur le point (ISO 8601)."
      },
      "name": {
        "type": "string"
      },
      "fieldHospitalId": {
        "type": "string",
        "description": "L'hôpital de campagne dont le point trie les arrivées."
      }
    },
    "required": [
      "canKeep",
      "id",
      "open",
      "createdAt",
      "by",
      "byName",
      "updatedAt",
      "name"
    ]
  },
  "TriageStage": {
    "description": "Où en est la victime : sur site, en évacuation, admise à l'hôpital, laissée libre ; morte, confiée à une morgue.",
    "type": "string",
    "enum": [
      "evacuating",
      "hospital",
      "morgue",
      "released",
      "site"
    ]
  },
  "TriageVictimView": {
    "description": "Une fiche telle que l'écran la reçoit.",
    "type": "object",
    "properties": {
      "pointName": {
        "type": "string",
        "description": "Où elle a été triée : le point lui-même peut être hors de la portée du lecteur."
      },
      "incidentId": {
        "type": "string"
      },
      "gestures": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriageGesture"
        }
      },
      "military": {
        "type": "boolean",
        "description": "La victime est un militaire : elle va d'abord vers un hôpital militaire."
      },
      "id": {
        "type": "string",
        "description": "« TV-<n> », attribué par le serveur."
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TriageEvent"
        },
        "description": "Gestes, du plus ancien au plus récent."
      },
      "note": {
        "type": "string",
        "description": "Observation libre (lésions, gestes faits) ; peut être vide."
      },
      "updatedAt": {
        "type": "string",
        "description": "Dernier geste (ISO 8601)."
      },
      "body": {
        "$ref": "#/components/schemas/EntrustedBody"
      },
      "bed": {
        "$ref": "#/components/schemas/BedRequest"
      },
      "stage": {
        "$ref": "#/components/schemas/TriageStage"
      },
      "color": {
        "$ref": "#/components/schemas/TriageColor"
      },
      "destination": {
        "type": "string",
        "description": "Où elle est évacuée ou admise ; vide tant qu'elle est sur site."
      },
      "tag": {
        "type": "string",
        "description": "Numéro de l'étiquette accrochée sur la victime (unique)."
      },
      "pointId": {
        "type": "string",
        "description": "Le point de tri où la victime a été enregistrée."
      },
      "specialty": {
        "type": "string",
        "description": "Le service dont elle a besoin (clé des spécialités de soins)."
      },
      "refusals": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/BedRefusal"
        },
        "description": "Les établissements qui ont refusé, du plus ancien au plus récent."
      },
      "admitted": {
        "$ref": "#/components/schemas/SiteRef"
      },
      "triagedAt": {
        "type": "string",
        "description": "Premier tri (ISO 8601, heure du serveur)."
      }
    },
    "required": [
      "pointName",
      "gestures",
      "id",
      "history",
      "note",
      "updatedAt",
      "stage",
      "color",
      "destination",
      "tag",
      "pointId",
      "triagedAt"
    ]
  },
  "Trial": {
    "description": "Ce que l'épreuve rend : une ligne par besoin, et ce qui n'a pas pu être lu.",
    "type": "object",
    "properties": {
      "lines": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TrialLine"
        }
      },
      "unread": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/MeansKind"
        },
        "description": "Registres que le compte ne lit pas : leurs lignes sont absentes, pas à zéro."
      }
    },
    "required": [
      "lines",
      "unread"
    ]
  },
  "TrialElsewhere": {
    "description": "Une autre région qui a de quoi répondre à un besoin que la première ne couvre pas.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "enum": [
          "beds",
          "intensive",
          "morgue",
          "shelter",
          "units"
        ]
      },
      "region": {
        "type": "string"
      },
      "free": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "region",
      "free"
    ]
  },
  "TrialHolder": {
    "description": "Un moyen de la région qui répond à un besoin : lequel, et ce qu'il a de libre.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "enum": [
          "beds",
          "intensive",
          "morgue",
          "shelter",
          "units"
        ]
      },
      "kind": {
        "$ref": "#/components/schemas/MeansKind"
      },
      "id": {
        "type": "string"
      },
      "name": {
        "type": "string"
      },
      "town": {
        "type": "string",
        "description": "Sa ville, quand sa fiche la porte."
      },
      "free": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "kind",
      "id",
      "name",
      "free"
    ]
  },
  "TrialLine": {
    "description": "Une ligne de l'épreuve : ce qu'il faut, ce qu'il y a, ce qui manque.",
    "type": "object",
    "properties": {
      "key": {
        "type": "string",
        "enum": [
          "beds",
          "intensive",
          "morgue",
          "shelter",
          "units"
        ]
      },
      "need": {
        "type": "number",
        "description": "Ce que le bilan posé demande."
      },
      "region": {
        "type": "number",
        "description": "Disponible dans la région du scénario."
      },
      "country": {
        "type": "number",
        "description": "Disponible dans tout le pays (région comprise)."
      },
      "gapRegion": {
        "type": "number",
        "description": "Ce qui manque dans la région, puis dans le pays ; 0 quand rien ne manque."
      },
      "gapCountry": {
        "type": "number"
      },
      "counted": {
        "type": "number",
        "description": "Entités comptées, et entités qui n'ont rien déclaré."
      },
      "silent": {
        "type": "number"
      }
    },
    "required": [
      "key",
      "need",
      "region",
      "country",
      "gapRegion",
      "gapCountry",
      "counted",
      "silent"
    ]
  },
  "TrialReport": {
    "description": "Une épreuve posée hors de toute fiche (ADR 0107) : le bilan face aux moyens,\npuis où ils sont. `holders` nomme, pour chaque besoin demandé, les moyens de\nla région qui y répondent, les mieux pourvus d'abord ; `elsewhere` nomme,\npour chaque besoin que la région ne couvre pas, les régions qui en ont le plus.",
    "type": "object",
    "properties": {
      "region": {
        "type": "string"
      },
      "toll": {
        "$ref": "#/components/schemas/ScenarioToll"
      },
      "trial": {
        "$ref": "#/components/schemas/Trial"
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TrialHolder"
        }
      },
      "elsewhere": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/TrialElsewhere"
        }
      },
      "partial": {
        "type": "boolean",
        "description": "Le compte ne voit pas tous les moyens (un civil ne lit pas les moyens\nmilitaires, ADR 0041) : « le pays » est alors ce que LUI en voit, et l'écran le dit."
      }
    },
    "required": [
      "region",
      "toll",
      "trial",
      "holders",
      "elsewhere",
      "partial"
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
      "capabilities": {
        "type": "array",
        "items": {
          "type": "string",
          "enum": [
            "aeroporte",
            "eau",
            "genie",
            "hydraulique",
            "logistique",
            "medical",
            "nrbc",
            "sar",
            "transmissions"
          ]
        },
        "description": "Ce que l'unité sait faire ; absent tant que personne ne l'a déclaré."
      },
      "corps": {
        "type": "string",
        "enum": [
          "dgsn",
          "fa",
          "far",
          "gr",
          "pc"
        ],
        "description": "Corps d'appartenance (FAR, Gendarmerie Royale, DGSN, Protection Civile, Forces auxiliaires) ; absent tant qu'il n'est pas déclaré."
      },
      "lead": {
        "$ref": "#/components/schemas/EntityLead"
      },
      "region": {
        "type": "string",
        "description": "Région administrative, déduite de la ville ou de la position par le serveur ; jamais saisie."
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
  "UnitStrength": {
    "description": "L'effectif des unités selon leur disponibilité.",
    "type": "object",
    "properties": {
      "ready": {
        "type": "number"
      },
      "standby": {
        "type": "number"
      },
      "deployed": {
        "type": "number"
      }
    },
    "required": [
      "ready",
      "standby",
      "deployed"
    ]
  },
  "UpdatedProfile": {
    "description": "Ce que rend la mise à jour de son propre profil : le nom enregistré et la photo.",
    "type": "object",
    "properties": {
      "nom": {
        "type": "string",
        "description": "Nom affiché (« Prénom Nom »), comme dans le profil."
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
  "VehicleCard": {
    "description": "Un véhicule de la station (sans son historique).",
    "type": "object",
    "properties": {
      "plate": {
        "type": "string"
      },
      "kind": {
        "$ref": "#/components/schemas/VehicleKindName"
      },
      "model": {
        "type": "string"
      },
      "status": {
        "$ref": "#/components/schemas/VehicleStatusName"
      },
      "id": {
        "type": "string"
      },
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "holderName": {
        "type": "string"
      },
      "holderCity": {
        "type": "string"
      },
      "note": {
        "type": "string"
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "engagement": {
        "allOf": [
          {
            "$ref": "#/components/schemas/CardEngagementFacts"
          }
        ],
        "nullable": true
      }
    },
    "required": [
      "plate",
      "kind",
      "model",
      "status",
      "id",
      "holderKind",
      "holderId",
      "holderName",
      "holderCity",
      "note",
      "createdAt",
      "updatedAt",
      "engagement"
    ]
  },
  "VehicleCount": {
    "description": "Les véhicules des parcs, selon leur état.",
    "type": "object",
    "properties": {
      "available": {
        "type": "number"
      },
      "engaged": {
        "type": "number"
      },
      "maintenance": {
        "type": "number"
      },
      "out_of_service": {
        "type": "number"
      }
    },
    "required": [
      "available",
      "engaged",
      "maintenance",
      "out_of_service"
    ]
  },
  "VehicleKindName": {
    "type": "string",
    "enum": [
      "ambulance",
      "boat",
      "bus",
      "engineering",
      "helicopter",
      "light",
      "medical",
      "other",
      "tanker",
      "truck"
    ]
  },
  "VehicleProfileView": {
    "description": "La fiche d'un véhicule : lui, son histoire, ses engagements.",
    "type": "object",
    "properties": {
      "vehicle": {
        "allOf": [
          {
            "$ref": "#/components/schemas/VehicleCard"
          },
          {
            "type": "object",
            "properties": {
              "history": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/CardEvent"
                }
              }
            },
            "required": [
              "history"
            ]
          }
        ]
      },
      "engagements": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/EngagementView"
        }
      },
      "canAssign": {
        "type": "boolean"
      },
      "canRelease": {
        "type": "boolean"
      },
      "reliefHours": {
        "type": "number"
      }
    },
    "required": [
      "vehicle",
      "engagements",
      "canAssign",
      "canRelease",
      "reliefHours"
    ]
  },
  "VehicleStatusName": {
    "type": "string",
    "enum": [
      "available",
      "engaged",
      "maintenance",
      "out_of_service"
    ]
  },
  "VehicleView": {
    "type": "object",
    "properties": {
      "id": {
        "type": "string",
        "description": "`VH-n`."
      },
      "kind": {
        "type": "string",
        "enum": [
          "ambulance",
          "boat",
          "bus",
          "engineering",
          "helicopter",
          "light",
          "medical",
          "other",
          "tanker",
          "truck"
        ]
      },
      "history": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RosterEvent"
        }
      },
      "note": {
        "type": "string"
      },
      "status": {
        "type": "string",
        "enum": [
          "available",
          "engaged",
          "maintenance",
          "out_of_service"
        ]
      },
      "createdAt": {
        "type": "string"
      },
      "updatedAt": {
        "type": "string"
      },
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "engagement": {
        "allOf": [
          {
            "$ref": "#/components/schemas/CardEngagement"
          }
        ],
        "nullable": true,
        "description": "Engagement en cours ; `null` quand la fiche est libre."
      },
      "plate": {
        "type": "string"
      },
      "model": {
        "type": "string"
      }
    },
    "required": [
      "id",
      "kind",
      "history",
      "note",
      "status",
      "createdAt",
      "updatedAt",
      "holderKind",
      "holderId",
      "engagement",
      "plate",
      "model"
    ]
  },
  "VehiclesView": {
    "description": "Le parc de véhicules d'une entité.",
    "type": "object",
    "properties": {
      "holderKind": {
        "type": "string",
        "enum": [
          "field_hospital",
          "hospital",
          "morgue",
          "shelter",
          "unit"
        ]
      },
      "holderId": {
        "type": "string"
      },
      "holderName": {
        "type": "string"
      },
      "vehicles": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VehicleView"
        },
        "description": "Par état (engagés d'abord), puis par immatriculation."
      },
      "holders": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/HolderRef"
        }
      },
      "canAdd": {
        "type": "boolean"
      },
      "canEdit": {
        "type": "boolean"
      },
      "canRemove": {
        "type": "boolean"
      }
    },
    "required": [
      "holderKind",
      "holderId",
      "holderName",
      "vehicles",
      "holders",
      "canAdd",
      "canEdit",
      "canRemove"
    ]
  },
  "VoiceBoardView": {
    "description": "Ce que `GET /comms/voice` sert : les salles où l'on parle en ce moment et qui y est, et de quoi s'y relier.",
    "type": "object",
    "properties": {
      "rooms": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VoiceRoomView"
        }
      },
      "iceServers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IceServer"
        },
        "description": "Serveurs d'aide à la traversée du réseau (STUN/TURN) ; vide sur un réseau local."
      },
      "maxPerRoom": {
        "type": "number"
      }
    },
    "required": [
      "rooms",
      "iceServers",
      "maxPerRoom"
    ]
  },
  "VoiceJoined": {
    "description": "Ce que rend l'entrée dans une salle : les présents (soi compris) et de quoi se relier à eux.",
    "type": "object",
    "properties": {
      "session": {
        "type": "string",
        "description": "La session retenue, celle à laquelle les messages de mise en relation seront adressés."
      },
      "iceServers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/IceServer"
        }
      },
      "maxPerRoom": {
        "type": "number"
      },
      "channelId": {
        "type": "string"
      },
      "participants": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VoiceParticipant"
        }
      }
    },
    "required": [
      "session",
      "iceServers",
      "maxPerRoom",
      "channelId",
      "participants"
    ]
  },
  "VoiceParticipant": {
    "description": "Un participant d'une salle vocale.",
    "type": "object",
    "properties": {
      "matricule": {
        "type": "string",
        "description": "Matricule du compte."
      },
      "name": {
        "type": "string",
        "description": "Nom affiché (grade et nom)."
      },
      "initials": {
        "type": "string",
        "description": "Initiales du nom, sans le grade (« Cdt. Alami Hassan » → AH)."
      },
      "session": {
        "type": "string",
        "description": "L'onglet qui participe."
      },
      "muted": {
        "type": "boolean",
        "description": "Micro coupé, déclaré par le participant."
      },
      "joinedAt": {
        "type": "string",
        "description": "ISO 8601, heure du serveur."
      }
    },
    "required": [
      "matricule",
      "name",
      "initials",
      "session",
      "muted",
      "joinedAt"
    ]
  },
  "VoiceRoomView": {
    "description": "Une salle et ses participants.",
    "type": "object",
    "properties": {
      "channelId": {
        "type": "string"
      },
      "participants": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/VoiceParticipant"
        }
      }
    },
    "required": [
      "channelId",
      "participants"
    ]
  },
  "WatchChange": {
    "description": "Un niveau a changé dans une région.",
    "type": "object",
    "properties": {
      "at": {
        "type": "string",
        "description": "Heure du constat (ISO 8601)."
      },
      "region": {
        "type": "string"
      },
      "hazard": {
        "type": "string",
        "enum": [
          "cold",
          "fire",
          "flood",
          "heat",
          "quake",
          "rain",
          "wind"
        ]
      },
      "from": {
        "$ref": "#/components/schemas/WatchLevel"
      },
      "to": {
        "$ref": "#/components/schemas/WatchLevel"
      },
      "date": {
        "type": "string",
        "description": "Le jour attendu et la province, quand le niveau n'est pas vert."
      },
      "province": {
        "type": "string"
      }
    },
    "required": [
      "at",
      "region",
      "hazard",
      "from",
      "to"
    ]
  },
  "WatchLevel": {
    "description": "Vigilance : 1 vert, 2 jaune, 3 orange, 4 rouge.",
    "type": "number",
    "enum": [
      2,
      1,
      3,
      4
    ]
  },
  "WatchNotice": {
    "description": "La vigie voit monter un ou plusieurs aléas en orange ou en rouge dans une région (ADR 0083).",
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "watch"
        ]
      },
      "region": {
        "type": "string"
      },
      "level": {
        "type": "number",
        "description": "Le plus haut niveau atteint : 3 orange, 4 rouge."
      },
      "hazards": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "hazard": {
              "type": "string"
            },
            "level": {
              "type": "number"
            },
            "date": {
              "type": "string"
            },
            "province": {
              "type": "string"
            }
          },
          "required": [
            "hazard",
            "level",
            "date",
            "province"
          ]
        }
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "region",
      "level",
      "hazards",
      "id",
      "at"
    ]
  },
  "WatchThresholds": {
    "description": "Les seuils de la station, par mesure. Ceux d'un oued sont portés par son point.",
    "type": "object",
    "properties": {
      "rain": {
        "$ref": "#/components/schemas/Steps"
      },
      "gust": {
        "$ref": "#/components/schemas/Steps"
      },
      "tmax": {
        "$ref": "#/components/schemas/Steps"
      },
      "tmin": {
        "$ref": "#/components/schemas/Steps"
      },
      "snow": {
        "$ref": "#/components/schemas/Steps"
      },
      "intensity": {
        "$ref": "#/components/schemas/Steps"
      },
      "fire": {
        "$ref": "#/components/schemas/Steps"
      }
    },
    "required": [
      "rain",
      "gust",
      "tmax",
      "tmin",
      "snow",
      "intensity",
      "fire"
    ]
  },
  "WatchView": {
    "description": "Le tableau de vigilance (`GET /anticipation/watch`).",
    "type": "object",
    "properties": {
      "at": {
        "type": "string"
      },
      "days": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les jours couverts (AAAA-MM-JJ), aujourd'hui en tête."
      },
      "feeds": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/FeedState"
        }
      },
      "thresholds": {
        "$ref": "#/components/schemas/WatchThresholds"
      },
      "regions": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/RegionWatch"
        },
        "description": "De la plus exposée à la moins exposée."
      },
      "provinces": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/ProvinceOutlook"
        }
      },
      "gaps": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/Gap"
        },
        "description": "Ce qui manque aux régions menacées, du plus urgent au moins urgent."
      },
      "changes": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/WatchChange"
        },
        "description": "Les derniers changements de niveau, du plus récent au plus ancien."
      }
    },
    "required": [
      "at",
      "days",
      "feeds",
      "thresholds",
      "regions",
      "provinces",
      "gaps",
      "changes"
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
  "WorkOrderNotice": {
    "type": "object",
    "properties": {
      "kind": {
        "type": "string",
        "enum": [
          "work_order"
        ]
      },
      "step": {
        "type": "string",
        "enum": [
          "approved",
          "cancelled",
          "changed",
          "done",
          "given",
          "late",
          "requested",
          "returned",
          "withdrawn"
        ]
      },
      "orderId": {
        "type": "string"
      },
      "subject": {
        "type": "string"
      },
      "unit": {
        "type": "string"
      },
      "byName": {
        "type": "string",
        "description": "Vide quand c'est l'heure qui a passé."
      },
      "note": {
        "type": "string",
        "description": "Le motif d'un renvoi ou d'une annulation."
      },
      "id": {
        "type": "string"
      },
      "at": {
        "type": "string",
        "description": "ISO 8601."
      },
      "about": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "description": "Les entités que l'alerte regarde, la plus concernée d'abord : un compte qui\nen tient deux passe à la bonne en l'ouvrant (ADR 0058)."
      }
    },
    "required": [
      "kind",
      "step",
      "orderId",
      "subject",
      "unit",
      "byName",
      "id",
      "at"
    ]
  }
};
