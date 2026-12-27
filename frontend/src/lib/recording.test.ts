import { describe, expect, it } from "vitest";
import { filmFileName, pickFormat } from "./recording";

describe("pickFormat", () => {
  it("prefers mp4 (it plays everywhere) and falls back to webm", () => {
    expect(pickFormat(() => true)).toEqual({ mime: "video/mp4;codecs=avc1", extension: "mp4" });
    expect(pickFormat((m) => m.startsWith("video/webm"))).toEqual({ mime: "video/webm;codecs=vp9", extension: "webm" });
  });
  it("says so when nothing can be recorded", () => {
    expect(pickFormat(() => false)).toBeNull();
  });
});

describe("filmFileName", () => {
  it("makes a plain ascii name from a Danish title", () => {
    expect(filmFileName("Søndagstur ved Åen!", "mp4")).toBe("soendagstur-ved-aaen.mp4");
    expect(filmFileName("???", "webm")).toBe("film.webm");
  });
});
