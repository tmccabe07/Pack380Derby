import { describe, it, expect } from "vitest";
import { RacerType, RankType } from "../../api/racers";
import { changeFilter, denOptions, matchesRacerFilters, NO_FILTERS, ranksForDivision } from "../racer-filters";

const tiger = { name: "A", racerType: RacerType.CUB, rank: RankType.Tiger, den: "Den 2" };
const sibling = { name: "B", racerType: RacerType.SIBLING, rank: RankType.Sibling };

describe("matchesRacerFilters (#94)", () => {
  it("matches everything, even a missing racer, with no filters", () => {
    expect(matchesRacerFilters(tiger, NO_FILTERS)).toBe(true);
    expect(matchesRacerFilters(undefined, NO_FILTERS)).toBe(true);
  });

  it("filters by division, rank and den, all of which must match", () => {
    expect(matchesRacerFilters(tiger, { ...NO_FILTERS, division: "cub" })).toBe(true);
    expect(matchesRacerFilters(sibling, { ...NO_FILTERS, division: "cub" })).toBe(false);
    expect(matchesRacerFilters(tiger, { ...NO_FILTERS, rank: "wolf" })).toBe(false);
    expect(matchesRacerFilters(tiger, { division: "cub", rank: "tiger", den: "Den 2" })).toBe(true);
    expect(matchesRacerFilters(tiger, { division: "cub", rank: "tiger", den: "Den 3" })).toBe(false);
  });

  it("excludes a racer with no den when a den is chosen", () => {
    expect(matchesRacerFilters(sibling, { ...NO_FILTERS, den: "Den 2" })).toBe(false);
  });

  it("excludes a car with no racer once any filter is set", () => {
    expect(matchesRacerFilters(undefined, { ...NO_FILTERS, rank: "tiger" })).toBe(false);
  });
});

describe("denOptions with filters", () => {
  const racers = [
    { name: "A", racerType: RacerType.CUB, rank: RankType.Tiger, den: "Den 2" },
    { name: "B", racerType: RacerType.CUB, rank: RankType.Wolf, den: "Den 3" },
    { name: "C", racerType: RacerType.SIBLING, rank: RankType.Sibling, den: "Den 4" },
  ];

  it("lists only dens of racers in the chosen division", () => {
    expect(denOptions(racers, { division: "cub", rank: "", den: "" })).toEqual(["Den 2", "Den 3"]);
  });

  it("narrows further by rank", () => {
    expect(denOptions(racers, { division: "cub", rank: "wolf", den: "" })).toEqual(["Den 3"]);
  });

  it("ignores the den filter itself, so the other dens stay selectable", () => {
    expect(denOptions(racers, { division: "cub", rank: "", den: "Den 2" })).toEqual(["Den 2", "Den 3"]);
  });
});

describe("denOptions", () => {
  it("lists each den once, in numeric order, skipping blanks", () => {
    expect(denOptions([tiger, sibling, undefined, { name: "C", den: "Den 10" }, { name: "D", den: "Den 2" }])).toEqual(["Den 2", "Den 10"]);
  });
});

describe("ranksForDivision", () => {
  it("offers only cub ranks for cubs", () => {
    const ranks = ranksForDivision("cub");
    expect(ranks).toContain("tiger");
    expect(ranks).not.toContain("sibling");
    expect(ranks).not.toContain("adult");
    expect(ranks).not.toContain("cub");
  });

  it("offers only the matching rank for siblings and adults", () => {
    expect(ranksForDivision("sibling")).toEqual(["sibling"]);
    expect(ranksForDivision("adult")).toEqual(["adult"]);
  });

  it("offers every rank when no division is chosen", () => {
    expect(ranksForDivision("")).toContain("adult");
    expect(ranksForDivision("")).toContain("lion");
    expect(ranksForDivision("")).not.toContain("cub");
  });
});

describe("changeFilter", () => {
  it("clears a rank the new division cannot have", () => {
    expect(changeFilter({ division: "", rank: "sibling", den: "" }, "division", "cub").rank).toBe("");
  });

  it("clears the den when the division or rank changes", () => {
    expect(changeFilter({ division: "cub", rank: "", den: "Den 2" }, "rank", "wolf").den).toBe("");
    expect(changeFilter({ division: "cub", rank: "", den: "Den 2" }, "division", "").den).toBe("");
  });

  it("keeps the den when only the den changes", () => {
    expect(changeFilter({ division: "cub", rank: "wolf", den: "" }, "den", "Den 3").den).toBe("Den 3");
  });

  it("keeps a rank that is still valid", () => {
    expect(changeFilter({ division: "", rank: "tiger", den: "" }, "division", "cub").rank).toBe("tiger");
  });
});

describe("pack filter (#103)", () => {
  const racer = { name: "A", racerType: RacerType.CUB, rank: RankType.Wolf, pack: "12" };

  it("keeps only the chosen pack", () => {
    expect(matchesRacerFilters(racer, { ...NO_FILTERS, pack: "12" })).toBe(true);
    expect(matchesRacerFilters(racer, { ...NO_FILTERS, pack: "380" })).toBe(false);
  });

  it("is cleared when the rank changes", () => {
    expect(changeFilter({ ...NO_FILTERS, pack: "12" }, "rank", "bear").pack).toBe("");
  });
});
