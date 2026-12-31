import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/clipboard";

/** Un poste joint en HTTP sur le réseau local : pas de presse-papiers, mais la copie d'une sélection. */
function lanStation(execCommand: () => boolean) {
  const field = { value: "", style: { cssText: "" }, setAttribute: vi.fn(), select: vi.fn(), remove: vi.fn() };
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", { activeElement: null, body: { appendChild: vi.fn() }, createElement: () => field, execCommand });
  return field;
}

afterEach(() => vi.unstubAllGlobals());

describe("Copier un texte", () => {
  it("passe par le presse-papiers du navigateur quand il existe", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyText("A7X2")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("A7X2");
  });

  it("copie quand même sans HTTPS, et ne laisse rien dans la page", async () => {
    const field = lanStation(() => true);
    await expect(copyText("A7X2")).resolves.toBe(true);
    expect(field.value).toBe("A7X2");
    expect(field.select).toHaveBeenCalled();
    expect(field.remove).toHaveBeenCalled();
  });

  it("dit que la copie a échoué", async () => {
    lanStation(() => false);
    await expect(copyText("A7X2")).resolves.toBe(false);
  });
});
