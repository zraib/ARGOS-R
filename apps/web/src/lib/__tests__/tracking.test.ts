import { describe, expect, it } from "vitest";
import { trackMarkerHTML } from "@/lib/map/markers";
import { MAP_GOLD, MAP_PAPER, MAP_STATE } from "@/lib/map/palette";
import { ON_MAP_MS, STALE_MS, contactAge, isStale, motionOf, onMap, trackedName, type Located, type Tracker, type TrackerFix } from "@/lib/tracking/tracker";

const base: Tracker = { id: "trk-1", imei: "356307042441013", source: "device", side: "military", label: "Amb 04", target: null, means: null, incidentId: null, archived: false, createdBy: "x", createdAt: "", last: null, lastSeenAt: null, trail: [] };
const NOW = 1_800_000_000_000;
const fix = (ageMs: number, speedKmh = 0): TrackerFix => ({ at: NOW - ageMs, ll: [-7.9, 31.6], speedKmh, headingDeg: 90, altitudeM: 0, satellites: 9, priority: "low" });
const at = (ageMs: number, speedKmh = 0, over: Partial<Tracker> = {}) => ({ ...base, ...over, last: fix(ageMs, speedKmh) }) as Located;

describe("traceurs — muet ou vivant", () => {
  it("jamais vu → muet ; archivé → jamais muet", () => {
    expect(isStale(base)).toBe(true);
    expect(isStale({ ...base, archived: true })).toBe(false);
  });
  it("un téléphone dont le partage est arrêté n'est pas muet", () => {
    expect(isStale({ ...base, source: "app", account: "n.fassi" })).toBe(false);
  });
  it("le seuil est 15 minutes, pas une minute de plus", () => {
    const recent = new Date(Date.now() - STALE_MS + 60_000).toISOString();
    const vieux = new Date(Date.now() - STALE_MS - 60_000).toISOString();
    expect(isStale({ ...base, lastSeenAt: recent })).toBe(false);
    expect(isStale({ ...base, lastSeenAt: vieux })).toBe(true);
  });
  it("l'ancienneté se lit en s / min / h / j", () => {
    const il_y_a = (ms: number) => ({ ...base, lastSeenAt: new Date(Date.now() - ms).toISOString() });
    expect(contactAge(il_y_a(30_000))).toMatch(/^\d+ s$/);
    expect(contactAge(il_y_a(5 * 60_000))).toBe("5 min");
    expect(contactAge(il_y_a(3 * 3_600_000))).toBe("3 h");
    expect(contactAge(il_y_a(2 * 86_400_000))).toBe("2 j");
    expect(contactAge(base)).toBe("—");
  });
});

describe("traceurs — sur la carte (ADR 0067)", () => {
  it("la dernière position dit s'il roule, s'il est arrêté, ou qu'elle est trop ancienne", () => {
    expect([motionOf(at(60_000, 42), NOW), motionOf(at(60_000, 1), NOW), motionOf(at(STALE_MS + 1, 42), NOW)]).toEqual(["moving", "stopped", "old"]);
  });
  it("ne montre ni un traceur sans position, ni un archivé, ni une position de la veille", () => {
    expect([onMap(at(60_000), NOW), onMap(base, NOW), onMap(at(60_000, 0, { archived: true }), NOW), onMap(at(ON_MAP_MS + 1), NOW)]).toEqual([true, false, false, false]);
  });
  it("porte le nom du moyen quand son registre le connaît", () => {
    expect(trackedName(base)).toBe("Amb 04");
    expect(trackedName({ ...base, target: { kind: "vehicle", id: "VEH-1" }, means: { label: "12345-A-6", detail: "Ambulance", holderKind: "unit", holderId: "U3", holderName: "3e BIP" } })).toBe("12345-A-6");
  });
  it("dit le côté et l'âge par la couleur, le cap par la flèche, et n'injecte pas le nom", () => {
    const html = (over: object) => trackMarkerHTML({ label: "<b>x", civil: false, old: false, headingDeg: 90, ...over }, false);
    expect(html({})).toContain(`fill="${MAP_GOLD}"`);
    expect(html({ civil: true })).toContain(`fill="${MAP_PAPER}"`);
    expect(html({ civil: true, old: true })).toContain(`fill="${MAP_STATE.neutral}"`);
    expect(html({})).toContain("rotate(90deg)");
    expect(html({})).toContain("&lt;b&gt;x");
  });
});
