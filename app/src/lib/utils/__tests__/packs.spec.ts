import { describe, it, expect } from "vitest";
import { packOptions } from "../packs";

describe("packOptions", () => {
  it("lists each pack once, in number order, skipping racers without one", () => {
    expect(packOptions([{ pack: "380" }, { pack: "12" }, {}, { pack: null }, { pack: "380" }])).toEqual(["12", "380"]);
  });
});
