import { refusedInExercise } from "@/modules/exercises/domain/refusals";

describe("Ce qui ne se fait pas depuis un exercice", () => {
  it.each([
    ["GET", "/api/exercises"],
    ["POST", "/api/exercises/EX-1/close/"],
    ["POST", "/api/auth/login"],
    ["POST", "/api/auth/dev-token"],
    ["POST", "/API/Auth/Change-Password"],
    ["PATCH", "/api/auth/profile"],
    ["POST", "/api/iam/users"],
    ["GET", "/api/iam/users/u1/temp-code"],
    ["PUT", "/api/iam/role-features/coia/map"],
    ["PUT", "/api/flags/map"],
  ])("%s %s : dans le réel seulement", (method, path) => expect(refusedInExercise(method, path)).toBe(true));

  it.each([
    ["GET", "/api/iam/me"],
    ["GET", "/api/iam/users"],
    ["GET", "/api/iam/role-features"],
    ["GET", "/api/flags"],
    ["GET", "/api/auth/profile"],
    ["POST", "/api/auth/select-role"],
    ["POST", "/api/auth/logout"],
    ["POST", "/api/incidents"],
    ["POST", "/api/comms/channels/c1/messages"],
  ])("%s %s : dans l'exercice aussi", (method, path) => expect(refusedInExercise(method, path)).toBe(false));
});
