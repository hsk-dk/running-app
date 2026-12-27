import { describe, expect, it } from "vitest";
import { photoPosition } from "./exif";

/** A JPEG with nothing but an Exif block that holds a GPS position. */
function jpeg({ little = true, latRef = "N", lngRef = "E", lat = [55, 40, 30], lng = [12, 34, 12], den = 1 } = {}): ArrayBuffer {
  const tiff = new DataView(new ArrayBuffer(200));
  const u16 = (o: number, v: number) => tiff.setUint16(o, v, little);
  const u32 = (o: number, v: number) => tiff.setUint32(o, v, little);
  tiff.setUint16(0, little ? 0x4949 : 0x4d4d);
  u16(2, 42);
  u32(4, 8);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => (u16(at, tag), u16(at + 2, type), u32(at + 4, count), u32(at + 8, value));
  u16(8, 1);
  entry(10, 0x8825, 4, 1, 26);
  u16(26, 4);
  entry(28, 1, 2, 2, 0);
  tiff.setUint8(36, latRef.charCodeAt(0));
  entry(40, 2, 5, 3, 100);
  entry(52, 3, 2, 2, 0);
  tiff.setUint8(60, lngRef.charCodeAt(0));
  entry(64, 4, 5, 3, 124);
  lat.forEach((v, i) => (u32(100 + i * 8, v), u32(104 + i * 8, den)));
  lng.forEach((v, i) => (u32(124 + i * 8, v), u32(128 + i * 8, den)));
  const out = new Uint8Array(12 + 200);
  out.set([0xff, 0xd8, 0xff, 0xe1, 0, 208, 0x45, 0x78, 0x69, 0x66, 0, 0]);
  out.set(new Uint8Array(tiff.buffer), 12);
  return out.buffer;
}

describe("photoPosition", () => {
  it("reads degrees, minutes and seconds in both byte orders", () => {
    for (const little of [true, false]) {
      const [lat, lng] = photoPosition(jpeg({ little }))!;
      expect(lat).toBeCloseTo(55.675, 5);
      expect(lng).toBeCloseTo(12.57, 5);
    }
  });
  it("is negative south of the equator and west of Greenwich", () => {
    const [lat, lng] = photoPosition(jpeg({ latRef: "S", lngRef: "W" }))!;
    expect(lat).toBeLessThan(0);
    expect(lng).toBeLessThan(0);
  });
  it("is null without a usable geotag", () => {
    expect(photoPosition(new ArrayBuffer(0))).toBeNull();
    expect(photoPosition(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toBeNull();
    expect(photoPosition(new TextEncoder().encode("not a picture").buffer as ArrayBuffer)).toBeNull();
    expect(photoPosition(jpeg({ den: 0 }))).toBeNull(); // 0/0 everywhere: the phone had no position
    expect(photoPosition(jpeg().slice(0, 120))).toBeNull(); // cut short
  });
});
