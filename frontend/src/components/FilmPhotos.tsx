import { useId, useState } from "react";
import { photoPosition } from "../lib/exif";
import { MAX_OFF_ROUTE_M, fitInside, nearestOnRoute } from "../lib/filmPhotos";
import type { LatLng } from "../lib/route";

export type FilmPhoto = { id: number; name: string; picture: HTMLCanvasElement; thumb: string; fraction: number; note: string };

const MAX_PHOTOS = 12;
const MAX_SIDE = 1280; // no larger than the film: a phone photo takes 50 MB unpacked

const km = (m: number) => (m / 1000).toLocaleString("da-DK", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
let nextId = 1;

function scaled(source: CanvasImageSource, w: number, h: number, side: number): HTMLCanvasElement {
  const [sw, sh] = fitInside(w, h, Math.min(side, w), Math.min(side, h));
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(sw));
  el.height = Math.max(1, Math.round(sh));
  el.getContext("2d")?.drawImage(source, 0, 0, el.width, el.height);
  return el;
}

async function readPhoto(file: File, points: LatLng[], dist: number[]): Promise<FilmPhoto> {
  const position = photoPosition(await file.arrayBuffer());
  const bitmap = await createImageBitmap(file);
  const picture = scaled(bitmap, bitmap.width, bitmap.height, MAX_SIDE);
  bitmap.close();
  const thumb = scaled(picture, picture.width, picture.height, 160).toDataURL("image/jpeg", 0.8);
  const near = position && nearestOnRoute(points, dist, position);
  const [fraction, note] = !near
    ? [0.5, "Billedet har ikke noget sted med. Vælg selv, hvor på ruten det hører til."]
    : near.metres > MAX_OFF_ROUTE_M
      ? [0.5, `Billedet er taget ${km(near.metres)} km fra ruten. Vælg selv, hvor det hører til.`]
      : [near.fraction, "Placeret ud fra billedets geotag."];
  return { id: nextId++, name: file.name, picture, thumb, fraction, note };
}

/** Choosing photos for the film and where on the route each belongs. Nothing is uploaded: the files stay in the browser. */
export default function FilmPhotos({ photos, onChange, onPlace, points, dist, disabled }: {
  photos: FilmPhoto[];
  onChange: (update: (photos: FilmPhoto[]) => FilmPhoto[]) => void;
  /** Called with the place being chosen, so the map can show it; null when none is. */
  onPlace: (fraction: number | null) => void;
  points: LatLng[];
  dist: number[];
  disabled: boolean;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const total = dist[dist.length - 1];

  const add = async (files: File[]) => {
    setReading(true);
    const room = MAX_PHOTOS - photos.length;
    const failed: string[] = [];
    const added: FilmPhoto[] = [];
    // One at a time: a dozen phone photos unpacked at once can exhaust a phone's memory.
    for (const file of files.slice(0, room)) {
      try {
        added.push(await readPhoto(file, points, dist));
      } catch {
        failed.push(file.name);
      }
    }
    onChange((old) => [...old, ...added]);
    setError(
      [
        failed.length ? `Kunne ikke læse ${failed.join(", ")}. Prøv med et JPEG-billede.` : "",
        files.length > room ? `Der kan højst være ${MAX_PHOTOS} billeder i en film.` : "",
      ].filter(Boolean).join(" "),
    );
    setReading(false);
  };

  return (
    <div className="u-stack">
      <div className="u-field">
        <label className="u-field__label" htmlFor={id}>Tilføj billeder fra turen</label>
        <input
          id={id}
          className="u-field__control"
          type="file"
          accept="image/*"
          multiple
          disabled={disabled || reading}
          aria-describedby={`${id}-hint`}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // so the same photo can be chosen again after it was removed
            if (files.length) void add(files);
          }}
        />
        <span id={`${id}-hint`} className="u-field__hint">Billederne bliver på din enhed og gemmes ikke i appen. De er kun med i den film, du selv gemmer.</span>
        {error && <span className="u-field__error" role="alert">{error}</span>}
      </div>
      {reading && <p className="u-text-muted" role="status">Læser billeder …</p>}
      {photos.length > 0 && (
        <ul className="film-photos">
          {photos.map((p, i) => (
            <li key={p.id} className="film-photos__item">
              <img src={p.thumb} alt={`Billede ${i + 1}: ${p.name}`} className="film-photos__thumb" />
              <div className="u-field">
                <label className="u-field__label" htmlFor={`${id}-${p.id}`}>Billede {i + 1}: {km(p.fraction * total)} km inde på turen</label>
                <input
                  id={`${id}-${p.id}`}
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(p.fraction * 1000)}
                  aria-valuetext={`${km(p.fraction * total)} km`}
                  disabled={disabled}
                  onFocus={() => onPlace(p.fraction)}
                  onChange={(e) => {
                    const fraction = Number(e.target.value) / 1000;
                    onChange((old) => old.map((q) => (q.id === p.id ? { ...q, fraction, note: "Du har selv valgt stedet." } : q)));
                    onPlace(fraction);
                  }}
                />
                <span className="u-field__hint">{p.note}</span>
              </div>
              <button type="button" className="u-btn u-btn--secondary" aria-label={`Fjern billede ${i + 1}`} disabled={disabled} onClick={() => {
                onChange((old) => old.filter((q) => q.id !== p.id));
                onPlace(null);
              }}>
                Fjern
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
