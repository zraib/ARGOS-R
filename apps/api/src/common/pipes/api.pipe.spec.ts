import "reflect-metadata";
import { UpdateShelterDto } from "@/modules/domain/dto";
import { UpdateProfileDto } from "@/modules/iam/dto";
import { NewTracingDto } from "@/modules/tracings/http/dto";
import { ApiPipe } from "@/common/pipes/api.pipe";

const pipe = new ApiPipe();
const read = (metatype: new () => object, body: object) => pipe.transform(body, { type: "body", metatype });

describe("Le corps d'une demande", () => {
  it("un champ facultatif s'omet : nul, il est refusé et nommé", async () => {
    await expect(read(UpdateShelterDto, { incidentId: null })).rejects.toMatchObject({ response: { message: [expect.stringContaining("incidentId")] } });
    await expect(read(NewTracingDto, { incidentId: "INC-1", kind: "perimeter", name: "Zone", points: [[-7, 33]], radiusM: null })).rejects.toMatchObject({ status: 400 });
    await expect(read(UpdateShelterDto, { incidentId: "" })).resolves.toEqual({ incidentId: "" });
  });

  it("un champ que le contrat dit nul l'accepte : retirer sa photo", async () => {
    await expect(read(UpdateProfileDto, { photo: null })).resolves.toEqual({ photo: null });
  });
});
