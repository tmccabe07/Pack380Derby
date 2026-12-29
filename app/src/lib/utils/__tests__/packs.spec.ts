import { describe, it, expect } from "vitest";
import { inPack, packLabel, packOptions } from "../packs";

describe("packOptions", () => {
  it("lists each pack once, in number order, skipping racers without one", () => {
    expect(packOptions([{ pack: "380" }, { pack: "12" }, {}, { pack: null }, { pack: "380" }])).toEqual(["12", "380"]);
  });
});

describe("packLabel", () => {
  it("adds Pack to a number and leaves a name alone", () => {
    expect([packLabel("12"), packLabel("Troop Oz"), packLabel(null)]).toEqual(["Pack 12", "Troop Oz", ""]);
  });
});

describe("inPack", () => {
  it("matches the chosen pack, or everything when none is chosen", () => {
    expect([inPack({ pack: "12" }, "12"), inPack({ pack: "7" }, "12"), inPack({}, "12"), inPack({}, "")]).toEqual([true, false, false, true]);
  });
});
