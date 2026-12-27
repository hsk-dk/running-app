/** Where photos belong on a route, and when the film stops to show them. */
import type { LatLng } from "./route";
import { ease } from "./satellite";

/** A geotag further from the route than this is not from the run, so the person chooses the place. */
export const MAX_OFF_ROUTE_M = 300;
export const PHOTO_MS = 3500;

/** The place on the route closest to `p`: how far along it is (0..1) and how many metres away. */
export function nearestOnRoute(points: LatLng[], dist: number[], p: LatLng): { fraction: number; metres: number } {
  const perLat = 111_320;
  const perLng = perLat * Math.cos((p[0] * Math.PI) / 180);
  const xy = points.map(([lat, lng]) => [(lng - p[1]) * perLng, (lat - p[0]) * perLat]);
  const total = dist[dist.length - 1] || 1;
  let best = { fraction: 0, metres: Infinity };
  for (let i = 1; i < xy.length; i++) {
    const [ax, ay] = xy[i - 1];
    const dx = xy[i][0] - ax, dy = xy[i][1] - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2));
    const metres = Math.hypot(ax + dx * t, ay + dy * t);
    if (metres < best.metres) best = { fraction: (dist[i - 1] + (dist[i] - dist[i - 1]) * t) / total, metres };
  }
  return best;
}

/** The time (0..1) at which the eased run reaches `fraction`. */
function timeOf(fraction: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < fraction) lo = mid;
    else hi = mid;
  }
  return hi;
}

export const filmLength = (runMs: number, photos: number, holdMs: number): number => runMs + photos * PHOTO_MS + holdMs;

/**
 * What the film shows after `ms`: how far the run has come, and the photo it has stopped at, if any.
 * `stops` are the photos' places in rising order; `shown` is how far through its time the photo is (0..1).
 */
export function filmAt(ms: number, stops: number[], runMs: number): { fraction: number; photo: number | null; shown: number } {
  for (let i = 0; i < stops.length; i++) {
    const start = timeOf(stops[i]) * runMs + i * PHOTO_MS;
    if (ms < start) return { fraction: ease((ms - i * PHOTO_MS) / runMs), photo: null, shown: 0 };
    if (ms < start + PHOTO_MS) return { fraction: stops[i], photo: i, shown: (ms - start) / PHOTO_MS };
  }
  return { fraction: ease((ms - stops.length * PHOTO_MS) / runMs), photo: null, shown: 0 };
}

/** The largest size with the picture's proportions that fits inside the box. */
export function fitInside(w: number, h: number, maxW: number, maxH: number): [number, number] {
  const s = Math.min(maxW / w, maxH / h);
  return [w * s, h * s];
}
