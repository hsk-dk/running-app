import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { filmFileName, recordingFormat } from "../lib/recording";
import { decodePolyline } from "../lib/route";
import { cumulative, ease, fitView, routeUpTo, tilesFor, toScreen } from "../lib/satellite";
import { prefersReducedMotion } from "../lib/motion";

const W = 1280;
const H = 720;
const RUN_MS = 12000;
const HOLD_MS = 2500;
const ATTRIBUTION: Record<string, string> = {
  dk: "Luftfoto: Klimadatastyrelsen",
  world: "Billeder: Esri, Maxar, Earthstar Geographics",
};

type Tile = { bitmap: ImageBitmap; dx: number; dy: number };

/** Reads a design token at run time, so the canvas follows the theme instead of hard-coding colours. */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

async function loadTiles(slots: ReturnType<typeof tilesFor>): Promise<{ tiles: Tile[]; providers: Set<string> }> {
  const providers = new Set<string>();
  const tiles = (
    await Promise.all(
      slots.map(async (s) => {
        try {
          const { blob, provider } = await api.getTile(s.z, s.x, s.y);
          const bitmap = await createImageBitmap(blob);
          providers.add(provider);
          return { bitmap, dx: s.dx, dy: s.dy };
        } catch {
          return null;
        }
      }),
    )
  ).filter((t): t is Tile => t !== null);
  return { tiles, providers };
}

/** A run drawn on satellite imagery, played as a short film that can be saved as a video file. */
export default function SatelliteFilm({ route, title, subtitle }: { route: string | null; title: string; subtitle?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const points = useMemo(() => (route ? decodePolyline(route) : []), [route]);
  const dist = useMemo(() => cumulative(points), [points]);
  const view = useMemo(() => (points.length >= 2 ? fitView(points, W, H) : null), [points]);
  const [background, setBackground] = useState<{ tiles: Tile[]; providers: Set<string> } | null>(null);
  const [state, setState] = useState<"idle" | "playing" | "recording">("idle");
  const [message, setMessage] = useState("");
  const format = useMemo(() => recordingFormat(), []);
  const frame = useRef(0);
  const recording = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!view) return;
    let cancelled = false;
    loadTiles(tilesFor(view)).then((b) => !cancelled && setBackground(b));
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame.current);
      if (recording.current) {
        recording.current.onstop = null; // closed halfway: throw the recording away instead of saving half a film
        recording.current.stop();
        recording.current = null;
      }
    };
  }, [view]);

  /** Paints one frame straight away (not through state), so a recording starts on the first frame, not the last picture. */
  const draw = useCallback((progress: number) => {
    const el = canvas.current;
    if (!el || !view || !background) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = token("--color-night");
    ctx.fillRect(0, 0, W, H);
    for (const t of background.tiles) ctx.drawImage(t.bitmap, t.dx, t.dy);
    const shade = ctx.createLinearGradient(0, H * 0.7, 0, H);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(1, token("--color-night"));
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = shade;
    ctx.fillRect(0, H * 0.7, W, H * 0.3);
    ctx.globalAlpha = 1;

    const part = routeUpTo(points, dist, progress).map((p) => toScreen(p, view));
    if (part.length >= 2) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      part.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.strokeStyle = token("--color-night");
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = token("--color-warning");
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    const [sx, sy] = toScreen(points[0], view);
    const [hx, hy] = part.length ? part[part.length - 1] : [sx, sy];
    for (const [x, y, r] of [[sx, sy, 9], [hx, hy, 12]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = token("--color-on-night");
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = token("--color-warning");
      ctx.stroke();
    }

    const family = token("--font-family-base") || "sans-serif";
    ctx.fillStyle = token("--color-on-night");
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 44px ${family}`;
    ctx.fillText(title, 48, H - 70, W - 96);
    if (subtitle) {
      ctx.font = `400 26px ${family}`;
      ctx.fillText(subtitle, 48, H - 30);
    }
    ctx.font = `400 16px ${family}`;
    ctx.textAlign = "right";
    ctx.fillText([...background.providers].map((p) => ATTRIBUTION[p] ?? "").filter(Boolean).join(" · "), W - 24, H - 16);
    ctx.textAlign = "left";
  }, [background, points, dist, view, title, subtitle]);

  useEffect(() => draw(1), [draw]);

  if (!view) return null;

  const play = (record: boolean) => {
    cancelAnimationFrame(frame.current);
    setMessage("");
    const el = canvas.current;
    draw(0);
    const chunks: Blob[] = [];
    if (record && el && format) {
      const recorder = new MediaRecorder(el.captureStream(30), { mimeType: format.mime, videoBitsPerSecond: 6_000_000 });
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        const url = URL.createObjectURL(new Blob(chunks, { type: format.mime }));
        const link = document.createElement("a");
        link.href = url;
        link.download = filmFileName(title, format.extension);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setMessage("Filmen er gemt som en fil.");
      };
      recorder.start();
      recording.current = recorder;
    }
    setState(record ? "recording" : "playing");
    const t0 = performance.now();
    const tick = (now: number) => {
      const elapsed = now - t0;
      draw(ease(elapsed / RUN_MS));
      if (elapsed < RUN_MS + HOLD_MS) {
        frame.current = requestAnimationFrame(tick);
      } else {
        setState("idle");
        recording.current?.stop();
        recording.current = null;
      }
    };
    frame.current = requestAnimationFrame(tick);
  };

  const busy = state !== "idle";
  const ready = background !== null;
  const noImagery = ready && background.tiles.length === 0;

  return (
    <div className="u-stack">
      <canvas
        ref={canvas}
        width={W}
        height={H}
        role="img"
        aria-label={`Film af ${title} på satellitbillede`}
        style={{ display: "block", width: "100%", height: "auto", borderRadius: "var(--radius-medium)", background: "var(--color-night)" }}
      />
      {!ready && <p className="u-text-muted" aria-live="polite">Henter satellitbilleder …</p>}
      {noImagery && (
        <div className="u-notice u-notice--warning" role="status">
          <b className="u-notice__level">Advarsel</b>
          <span>Satellitbillederne kunne ikke hentes lige nu. Ruten vises uden baggrund.</span>
        </div>
      )}
      <div className="u-row">
        <button type="button" className="u-btn u-btn--primary" disabled={!ready || busy} onClick={() => play(false)}>
          {prefersReducedMotion() ? "Afspil alligevel" : "Afspil"}
        </button>
        {format ? (
          <button type="button" className="u-btn u-btn--secondary" disabled={!ready || busy} onClick={() => play(true)}>
            {state === "recording" ? "Optager …" : "Gem som film"}
          </button>
        ) : (
          <span className="u-text-muted">Denne browser kan ikke optage film.</span>
        )}
      </div>
      {state === "recording" && <p role="status">Filmen optages. Hold siden åben i cirka 15 sekunder.</p>}
      {message && <p role="status">{message}</p>}
      <p className="u-text-muted">Filmen viser, hvor turen gik, så del den kun med nogen, der gerne må vide det.</p>
    </div>
  );
}
