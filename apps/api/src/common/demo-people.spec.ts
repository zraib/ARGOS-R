import { DEMO_PEOPLE } from "@/common/demo-people";
import { accountName } from "@/modules/iam/account-name";
import { UsersService } from "@/modules/iam/users.service";

const COMPTES: Record<keyof typeof DEMO_PEOPLE, string> = {
  coia: "a.berrami",
  etatMajor: "r.idrissi",
  farChef: "t.mansouri",
  farPlanification: "d.rami",
  farOperations: "b.haddad",
  farLogistique: "f.alaoui",
  pctChef: "m.kettani",
  pctSecurite: "h.amrani",
  pctOperations: "z.lahlou",
  pctLogistique: "y.sabri",
  placeArmes: "p.casa",
  wali: "w.marrakech",
  secretariat: "a.naciri",
  pcoOperations: "o.chraibi",
  pcoCommunication: "i.ouazzani",
  abri: "r.tahiri",
  hopitalCampagne: "n.zerouali",
};

describe("ceux qui signent la démonstration", () => {
  const users = new UsersService();
  it.each(Object.entries(COMPTES))("%s est le titulaire du compte %s", (fonction, matricule) => {
    expect(DEMO_PEOPLE[fonction as keyof typeof DEMO_PEOPLE]).toBe(accountName(users, matricule));
  });
});
