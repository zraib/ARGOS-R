import { describe, expect, it } from "vitest";
import { formatWhen, isToday, tpl } from "@/lib/i18n/format";

describe("tpl — gabarits de dictionnaire", () => {
  it("remplace chaque marqueur, autant de fois qu'il apparaît", () => {
    expect(tpl("{n} lits · {n} unités · {p}%", { n: 12, p: 40 })).toBe("12 lits · 12 unités · 40%");
  });
  it("laisse visible un marqueur sans valeur plutôt que de le masquer", () => {
    expect(tpl("Saturation à {t}", {})).toBe("Saturation à {t}");
  });
});

describe("formatWhen — l'heure aujourd'hui, le jour et l'heure sinon", () => {
  const now = new Date(2026, 11, 15, 13, 0);
  it("n'affiche que l'heure pour un instant du jour", () => {
    expect(formatWhen(new Date(2026, 11, 15, 7, 12), "fr", now)).toBe("07:12");
    expect(isToday(new Date(2026, 11, 14, 23, 59), now)).toBe(false);
  });
  it("ajoute le jour, puis l'année quand elle change", () => {
    expect(formatWhen(new Date(2026, 11, 13, 7, 12), "fr", now)).toMatch(/^13 déc\.?,? .*07:12$/);
    expect(formatWhen(new Date(2025, 11, 13, 7, 12), "fr", now)).toMatch(/2025/);
    expect(formatWhen("illisible", "fr", now)).toBe("—");
  });
});
