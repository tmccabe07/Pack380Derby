import { describe, it, expect } from "vitest";
import { denForRank, densForRank } from "../dens";

const dens = [
  { number: 1, rank: "lion" },
  { number: 5, rank: "wolf" },
  { number: 6, rank: "wolf" },
];

describe("densForRank", () => {
  it("lists only that rank's dens", () => {
    expect(densForRank(dens, "wolf").map((d) => d.number)).toEqual([5, 6]);
  });
});

describe("denForRank", () => {
  it("keeps a den of the rank and clears any other", () => {
    expect(denForRank(dens, "wolf", "5")).toBe("5");
    expect(denForRank(dens, "lion", "5")).toBe("");
  });

  it("leaves typed text alone when no dens are set up", () => {
    expect(denForRank([], "lion", "Hawks")).toBe("Hawks");
  });
});
