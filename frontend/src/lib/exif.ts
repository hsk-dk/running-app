/** Reads where a photo was taken from a JPEG's EXIF block. Runs in the browser, so the photo never leaves the device. */
import type { LatLng } from "./route";

const GPS_IFD = 0x8825;

/** The Exif segment's TIFF part, or null when the file is not a JPEG or carries no Exif. */
function tiffOf(buffer: ArrayBuffer): DataView | null {
  const v = new DataView(buffer);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 4 <= v.byteLength && v.getUint8(at) === 0xff) {
    const marker = v.getUint8(at + 1);
    if (marker === 0xda) return null; // the picture itself starts here
    const length = v.getUint16(at + 2);
    // "Exif\0\0" follows the length in the segment we want
    if (marker === 0xe1 && length > 8 && v.getUint32(at + 4) === 0x45786966) {
      return new DataView(buffer, at + 10, Math.min(length - 8, v.byteLength - at - 10));
    }
    at += 2 + length;
  }
  return null;
}

/** The position in the photo's geotag, or null when there is none (or it cannot be read). */
export function photoPosition(buffer: ArrayBuffer): LatLng | null {
  try {
    const t = tiffOf(buffer);
    if (!t) return null;
    const little = t.getUint16(0) === 0x4949;
    const u16 = (o: number) => t.getUint16(o, little);
    const u32 = (o: number) => t.getUint32(o, little);
    /** tag -> offset of its 4-byte value field */
    const entries = (ifd: number) => {
      const found = new Map<number, number>();
      for (let i = 0; i < u16(ifd); i++) found.set(u16(ifd + 2 + i * 12), ifd + 2 + i * 12 + 8);
      return found;
    };
    const pointer = entries(u32(4)).get(GPS_IFD);
    if (pointer === undefined) return null;
    const gps = entries(u32(pointer));
    const degrees = (refTag: number, valueTag: number, negative: string) => {
      const ref = gps.get(refTag), value = gps.get(valueTag);
      if (ref === undefined || value === undefined) return NaN;
      const at = u32(value);
      // Degrees, minutes and seconds, each a fraction. Some phones write 0/0 for a part they do not use.
      const part = (i: number) => (u32(at + i * 8 + 4) === 0 ? 0 : u32(at + i * 8) / u32(at + i * 8 + 4));
      const deg = part(0) + part(1) / 60 + part(2) / 3600;
      return String.fromCharCode(t.getUint8(ref)) === negative ? -deg : deg;
    };
    const lat = degrees(1, 2, "S"), lng = degrees(3, 4, "W");
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || (lat === 0 && lng === 0)) return null;
    return [lat, lng];
  } catch {
    return null; // a damaged block reads outside its bounds: the same as no geotag
  }
}
