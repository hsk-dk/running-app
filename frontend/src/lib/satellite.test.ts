import { describe, expect, it } from "vitest";
import { cumulative, ease, fitView, fitZoom, routeUpTo, tilesFor, toScreen, toWorld } from "./satellite";
import type { LatLng } from "./route";

const LOOP: LatLng[] = [[55.676, 12.568], [55.678, 12.575], [55.681, 12.571], [55.676, 12.568]];

describe("web mercator", () => {
  it("puts the equator and the date line where the tile scheme says", () => {
    expect(toWorld([0, 0], 1)).toEqual({ x: 256, y: 256 });
    expect(toWorld([0, -180], 2).x).toBe(0);
  });
  it("zooms in further the smaller the route is", () => {
    const small = fitZoom(LOOP, 1280, 720, 90);
    const large = fitZoom([[55.0, 12.0], [56.0, 13.0]], 1280, 720, 90);
    expect(small).toBeGreaterThan(large);
    expect(small).toBeLessThanOrEqual(18);
  });
});

describe("the view", () => {
  it("keeps the whole route inside the canvas with room to spare", () => {
    const view = fitView(LOOP, 1280, 720, 90);
    for (const p of LOOP) {
      const [x, y] = toScreen(p, view);
      expect(x).toBeGreaterThanOrEqual(90 - 1);
      expect(x).toBeLessThanOrEqual(1280 - 90 + 1);
      expect(y).toBeGreaterThanOrEqual(90 - 1);
      expect(y).toBeLessThanOrEqual(720 - 90 + 1);
    }
  });
  it("lists the tiles that cover the canvas, each at a position that tiles it without gaps", () => {
    const view = fitView(LOOP, 1280, 720, 90);
    const slots = tilesFor(view);
    expect(slots.length).toBeGreaterThan(0);
    expect(Math.min(...slots.map((s) => s.dx))).toBeLessThanOrEqual(0);
    expect(Math.max(...slots.map((s) => s.dx)) + 256).toBeGreaterThanOrEqual(1280);
    expect(Math.min(...slots.map((s) => s.dy))).toBeLessThanOrEqual(0);
    expect(Math.max(...slots.map((s) => s.dy)) + 256).toBeGreaterThanOrEqual(720);
    expect(slots.every((s) => s.x >= 0 && s.x < 2 ** s.z && s.y >= 0 && s.y < 2 ** s.z)).toBe(true);
  });
});

describe("drawing the route up to a point", () => {
  const dist = cumulative(LOOP);
  it("measures a run in metres", () => {
    expect(dist[0]).toBe(0);
    expect(dist[3]).toBeGreaterThan(500);
    expect(dist[3]).toBeLessThan(1500);
  });
  it("gives nothing of the route at the start and all of it at the end", () => {
    expect(routeUpTo(LOOP, dist, 0)).toHaveLength(2);
    expect(routeUpTo(LOOP, dist, 0)[1]).toEqual(LOOP[0]);
    expect(routeUpTo(LOOP, dist, 1)).toBe(LOOP);
  });
  it("ends halfway on a point that lies between two real ones", () => {
    const part = routeUpTo(LOOP, dist, 0.5);
    const last = part[part.length - 1];
    expect(last).not.toEqual(LOOP[1]);
    expect(part.length).toBeGreaterThanOrEqual(2);
  });
});

describe("ease", () => {
  it("is 0 before, 1 after and in between half way through", () => {
    expect([ease(-1), ease(0), ease(0.5), ease(1), ease(2)]).toEqual([0, 0, 0.5, 1, 1]);
  });
});
