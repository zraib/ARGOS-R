// ============================================================================
// IRIS — le départ d'un exercice « avec nos moyens »
//
// Une photo de ce que la station tient : unités, hôpitaux, abris, morgues,
// matériel, personnel, véhicules, plans. Et rien de ce qui s'y passe : ni
// incident, ni victime, ni corps, ni famille, ni message. Tout ce qui était
// engagé est rendu, prêt à l'être de nouveau. Un nom de blessé ou de mort ne
// sort jamais du réel.
//
// Les états arrivent tels que leurs modules les enregistrent ; on n'y touche
// que ce qui dit un engagement. La marque « donnée de démonstration » tombe :
// dans l'exercice, ces moyens sont ceux de la station.
// ============================================================================

type Row = Record<string, unknown>;

const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((x): x is Row => typeof x === "object" && x !== null) : []);

function without(row: Row, ...keys: string[]): Row {
  const out = { ...row };
  for (const k of ["seeded", ...keys]) delete out[k];
  return out;
}

/** Les moyens : chaque entité garde sa fiche, aucune n'est engagée. */
export function restedDomain(domain: Row): Row {
  return {
    ...domain,
    demo: false,
    units: rows(domain.units).map((u) => ({ ...without(u), dispo: u.dispo === "deployed" ? "ready" : u.dispo })),
    hospitals: rows(domain.hospitals).map((h) => without(h, "reserved")),
    wards: rows(domain.wards).map((w) => without(w)),
    shelters: rows(domain.shelters).map((s) => ({ ...without(s, "incidentId", "incidentElsewhere"), occupants: 0, adults: 0, children: 0, elderly: 0, needs: "", needItems: [] })),
    morgues: rows(domain.morgues).map((m) => ({ ...without(m), deployment: null })),
    equipment: rows(domain.equipment).map((e) => without(e)),
    incidents: [],
    victims: [],
    mortuaryRecords: [],
    posts: [],
    feed: [],
  };
}

/** Le personnel et les véhicules : libérés, sans l'historique de leurs engagements. */
export function restedRoster(roster: Row): Row {
  const card = (c: Row, engaged: string): Row => ({ ...without(c), engagement: null, status: c.engagement || c.status === engaged ? "available" : c.status, history: [] });
  return { ...roster, members: rows(roster.members).map((m) => card(m, "deployed")), vehicles: rows(roster.vehicles).map((v) => card(v, "engaged")) };
}

/** Les hôpitaux de campagne restent montés, vides, sans opération servie. */
export function restedFieldHospitals(state: Row): Row {
  return { ...state, hospitals: rows(state.hospitals).map((f) => ({ ...without(f, "incidentId"), occ: 0, history: [] })) };
}

/** Leur stock est celui du moment ; ses bons, eux, racontent le réel. */
export function restedFieldStock(state: Row): Row {
  return { ...state, items: rows(state.items).map((i) => without(i)), slips: [] };
}

/** Les plans sont là, aucun n'est déclenché. */
export function restedPlans(state: Row): Row {
  return { ...state, items: rows(state.items).map((p) => ({ ...without(p), triggered: null })) };
}
