/** Web-mercator maths for the route film: which satellite tiles cover a route, and where the route falls on them. */
import type { LatLng } from "./route";

export const TILE = 256;
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 18;

export type World = { x: number; y: number };
export type View = { z: number; cx: number; cy: number; width: number; height: number };
export type TileSlot = { z: number; x: number; y: number; dx: number; dy: number };

/** A position in world pixels at zoom z (the whole world is TILE * 2^z wide). */
export function toWorld([lat, lng]: LatLng, z: number): World {
  const scale = TILE * 2 ** z;
  const sin = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999);
  return { x: ((lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

/** The most detailed zoom at which every point fits inside width x height with `pad` to spare. */
export function fitZoom(points: LatLng[], width: number, height: number, pad: number): number {
  if (points.length === 0) return MIN_ZOOM;
  for (let z = MAX_ZOOM; z > MIN_ZOOM; z--) {
    const w = points.map((p) => toWorld(p, z));
    const xs = w.map((p) => p.x), ys = w.map((p) => p.y);
    if (Math.max(...xs) - Math.min(...xs) <= width - 2 * pad && Math.max(...ys) - Math.min(...ys) <= height - 2 * pad) return z;
  }
  return MIN_ZOOM;
}

/** A view centred on the middle of the route's bounding box. */
export function fitView(points: LatLng[], width: number, height: number, pad = 90): View {
  const z = fitZoom(points, width, height, pad);
  const w = points.map((p) => toWorld(p, z));
  const xs = w.map((p) => p.x), ys = w.map((p) => p.y);
  return { z, cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2, width, height };
}

/** Where a point lands on the canvas. */
export function toScreen(p: LatLng, view: View): [number, number] {
  const w = toWorld(p, view.z);
  return [w.x - view.cx + view.width / 2, w.y - view.cy + view.height / 2];
}

/** Every tile that touches the view, with the canvas position of its top-left corner. */
export function tilesFor(view: View): TileSlot[] {
  const n = 2 ** view.z;
  const left = view.cx - view.width / 2, top = view.cy - view.height / 2;
  const slots: TileSlot[] = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + view.height) / TILE); ty++) {
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + view.width) / TILE); tx++) {
      if (ty < 0 || ty >= n) continue;
      slots.push({ z: view.z, x: ((tx % n) + n) % n, y: ty, dx: tx * TILE - left, dy: ty * TILE - top });
    }
  }
  return slots;
}

function metres(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** Distance from the start to each point, in metres. */
export function cumulative(points: LatLng[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + metres(points[i - 1], points[i]));
  return out;
}

/** The route from its start to `fraction` (0..1) of the distance, ending on an interpolated point. */
export function routeUpTo(points: LatLng[], dist: number[], fraction: number): LatLng[] {
  if (points.length === 0) return [];
  const total = dist[dist.length - 1];
  if (fraction >= 1 || total === 0) return points;
  const target = Math.max(0, fraction) * total;
  let i = 1;
  while (i < points.length - 1 && dist[i] < target) i++;
  const span = dist[i] - dist[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (target - dist[i - 1]) / span));
  const a = points[i - 1], b = points[i];
  return [...points.slice(0, i), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
}

/** Gentle start and finish: 0..1 in, 0..1 out. */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
