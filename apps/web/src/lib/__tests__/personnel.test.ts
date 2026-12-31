import { describe, expect, it } from "vitest";
import { filterPersonnel, personnelFromDirectory, personnelFromUsers, type ManagedUser } from "@/lib/personnel";
import type { Contact, Responsible } from "@/lib/types";

const user = (matricule: string, nom: string, extra: Partial<ManagedUser> = {}): ManagedUser => ({
  id: matricule, matricule, nom, roles: ["pct_chef"], status: "active", activatedByAdmin: true, hasTempCode: false,
  online: false, builtin: false, createdBy: "admin", createdAt: "2026-01-01T00:00:00Z", lastLogin: null, resetRequestedAt: null,
  ...extra,
});

const responsables: Responsible[] = [
  { kind: "incident", entityId: "INC-0042", role: "pct_chef", matricule: "B200", nom: "Bennani" },
  { kind: "unit", entityId: "U1", role: "resp_unit", matricule: "C300", nom: "Chraibi" },
];

describe("écran Personnel — comptes réels", () => {
  it("prend le déploiement de l'affectation du compte, sinon des titulaires servis", () => {
    const rows = personnelFromUsers(
      [
        user("A100", "Alaoui", { assignments: { incident: "INC-0007" }, online: true }),
        user("B200", "Bennani"),
        user("C300", "Chraibi", { roles: ["resp_unit"], status: "inactive" }),
      ],
      responsables,
    );
    expect(rows.map((r) => [r.matricule, r.deployedOn])).toEqual([
      ["A100", "INC-0007"],
      ["B200", "INC-0042"],
      ["C300", null],
    ]);
    expect(rows[0].online).toBe(true);
    expect(rows[2].active).toBe(false);
    expect(rows[2].holds).toEqual([{ kind: "unit", entityId: "U1" }]);
    expect(rows[1].grade).toBe("—");
  });

  it("depuis l'annuaire : présence lue sur le flux temps réel, statut inconnu", () => {
    const dir: Contact[] = [{ matricule: "B200", nom: "Bennani", initials: "BB", role: "pct_chef", side: "military", roles: ["pct_chef"] }];
    const [r] = personnelFromDirectory(dir, responsables, new Set(["B200"]));
    expect(r.deployedOn).toBe("INC-0042");
    expect(r.online).toBe(true);
    expect(r.active).toBeNull();
    expect(personnelFromDirectory(dir, [], null)[0].online).toBeNull();
  });

  it("sans source, aucune ligne", () => {
    expect(personnelFromUsers([], responsables)).toEqual([]);
    expect(personnelFromDirectory([], responsables, null)).toEqual([]);
  });

  it("filtre par déploiement et par recherche", () => {
    const rows = personnelFromUsers([user("A100", "Alaoui"), user("B200", "Bennani")], responsables);
    expect(filterPersonnel(rows, "", "deployed").map((r) => r.matricule)).toEqual(["B200"]);
    expect(filterPersonnel(rows, "", "not_deployed").map((r) => r.matricule)).toEqual(["A100"]);
    expect(filterPersonnel(rows, "inc-0042", "all").map((r) => r.matricule)).toEqual(["B200"]);
  });
});
