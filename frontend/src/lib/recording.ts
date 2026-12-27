/** Picking a video format the browser can record, and a file name that is safe on every system. */
const CANDIDATES: [mime: string, extension: string][] = [
  ["video/mp4;codecs=avc1", "mp4"],
  ["video/mp4", "mp4"],
  ["video/webm;codecs=vp9", "webm"],
  ["video/webm;codecs=vp8", "webm"],
  ["video/webm", "webm"],
];

export function pickFormat(isSupported: (mime: string) => boolean): { mime: string; extension: string } | null {
  const hit = CANDIDATES.find(([mime]) => isSupported(mime));
  return hit ? { mime: hit[0], extension: hit[1] } : null;
}

export function canRecord(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
}

export function recordingFormat() {
  return canRecord() ? pickFormat((m) => MediaRecorder.isTypeSupported(m)) : null;
}

export function filmFileName(title: string, extension: string): string {
  const base = title.toLowerCase().replace(/[æ]/g, "ae").replace(/[ø]/g, "oe").replace(/[å]/g, "aa").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${base || "film"}.${extension}`;
}
