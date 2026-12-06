import { describe, expect, it } from "vitest";
import { newRunsText } from "./toast";

describe("newRunsText", () => {
  it("counts runs that were not there before, by id", () => {
    expect(newRunsText([{ id: 1 }, { id: 2 }], [{ id: 3 }, { id: 1 }, { id: 2 }])).toBe("Opdateret. 1 nyt løb.");
    expect(newRunsText([{ id: 1 }], [{ id: 3 }, { id: 2 }, { id: 1 }])).toBe("Opdateret. 2 nye løb.");
  });
  it("says so when nothing is new, also when the oldest run dropped off a capped list", () => {
    expect(newRunsText([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 1 }])).toBe("Opdateret. Ingen nye løb.");
    expect(newRunsText([{ id: 1 }, { id: 2 }], [{ id: 2 }])).toBe("Opdateret. Ingen nye løb.");
  });
});
