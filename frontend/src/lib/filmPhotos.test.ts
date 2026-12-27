import { describe, expect, it } from "vitest";
import { PHOTO_MS, filmAt, filmLength, fitInside, nearestOnRoute } from "./filmPhotos";
import { cumulative } from "./satellite";
import type { LatLng } from "./route";

const LINE: LatLng[] = [[55.0, 12.0], [55.0, 12.01], [55.0, 12.04]];
const DIST = cumulative(LINE);

describe("nearestOnRoute", () => {
  it("finds the place between two points and the distance to it", () => {
    const hit = nearestOnRoute(LINE, DIST, [55.001, 12.02]);
    expect(hit.fraction).toBeCloseTo(0.5, 2);
    expect(hit.metres).toBeCloseTo(111, 0);
  });
  it("stops at the ends of the route", () => {
    expect(nearestOnRoute(LINE, DIST, [55.0, 11.9]).fraction).toBe(0);
    expect(nearestOnRoute(LINE, DIST, [55.0, 12.2]).fraction).toBeCloseTo(1, 5);
  });
});

describe("filmAt", () => {
  const RUN = 10_000;
  it("runs straight through without photos", () => {
    expect(filmAt(5000, [], RUN)).toEqual({ fraction: 0.5, photo: null, shown: 0 });
  });
  it("stands still at a photo and then goes on from the same place", () => {
    const stops = [0.5];
    expect(filmAt(4900, stops, RUN).photo).toBeNull();
    const during = filmAt(5000 + PHOTO_MS / 2, stops, RUN);
    expect(during).toMatchObject({ fraction: 0.5, photo: 0 });
    expect(during.shown).toBeCloseTo(0.5, 2);
    const after = filmAt(5001 + PHOTO_MS, stops, RUN);
    expect(after.photo).toBeNull();
    expect(after.fraction).toBeCloseTo(0.5, 2);
  });
  it("shows every photo, also at the start, at the end and two at the same place", () => {
    const stops = [0, 0.4, 0.4, 1];
    const seen = new Set<number | null>();
    let last = 0;
    for (let ms = 0; ms <= filmLength(RUN, stops.length, 1000); ms += 50) {
      const f = filmAt(ms, stops, RUN);
      expect(f.fraction).toBeGreaterThanOrEqual(last - 1e-6); // never runs backwards
      last = f.fraction;
      seen.add(f.photo);
    }
    expect(seen).toEqual(new Set([0, 1, 2, 3, null]));
    expect(last).toBe(1);
  });
});

describe("fitInside", () => {
  it("keeps the proportions", () => {
    expect(fitInside(4000, 3000, 800, 500)[0]).toBeCloseTo(666.67, 1);
    expect(fitInside(3000, 4000, 800, 500)).toEqual([375, 500]);
  });
});
