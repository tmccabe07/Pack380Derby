import { describe, expect, it } from "vitest";
import { RaceType, heatGroupKey } from "@/lib/api/races";
import { isCub, divisionLabel, heatLabel, heatNumber, heatTitle, raceTitle, roundNumber } from "../race-labels";

describe("heat numbers", () => {
  it("shows stored 0-based IDs as 1-based", () => {
    expect(heatNumber(0)).toBe(1);
    expect(heatNumber("2")).toBe(3);
    expect(heatLabel(0)).toBe("Heat 1");
  });
});

describe("isCub", () => {
  it("is true for cubs only", () => {
    expect(isCub({ racerType: "cub" })).toBe(true);
    expect(isCub({ racerType: "sibling" })).toBe(false);
    expect(isCub({ racerType: "adult" })).toBe(false);
    expect(isCub(null)).toBe(false);
  });
});

describe("divisionLabel", () => {
  it("capitalises each division and tolerates missing", () => {
    expect(divisionLabel("cub")).toBe("Cub");
    expect(divisionLabel("sibling")).toBe("Sibling");
    expect(divisionLabel("adult")).toBe("Adult");
    expect(divisionLabel(undefined)).toBe("");
  });
});

describe("raceTitle", () => {
  it("joins division, stage and round", () => {
    expect(raceTitle({ raceType: RaceType.Preliminary, racerType: "cub" }, 2)).toBe("Cub Preliminary, Round 2");
    expect(raceTitle({ raceType: RaceType.Final, racerType: "adult" }, 1)).toBe("Adult Final, Round 1");
    expect(raceTitle({ raceType: RaceType.FinalDeadheat, racerType: "sibling" })).toBe("Sibling Final Run-off");
  });
  it("copes with a missing division and an unknown stage", () => {
    expect(raceTitle({ raceType: RaceType.Semifinal }, 1)).toBe("Semifinal, Round 1");
    expect(raceTitle({ raceType: 99, racerType: "cub" })).toBe("Cub Stage 99");
  });
});

describe("heatTitle", () => {
  it("never shows Heat 0", () => {
    expect(heatTitle({ raceType: RaceType.Preliminary, racerType: "cub" }, 0, 2)).toBe("Cub Preliminary, Round 2 · Heat 1");
  });
});

describe("roundNumber", () => {
  const races = [
    { id: "4", raceType: RaceType.Preliminary, racerType: "sibling" },
    { id: "2", raceType: RaceType.Preliminary, racerType: "cub" },
    { id: "9", raceType: RaceType.Preliminary, racerType: "cub" },
    { id: "3", raceType: RaceType.Preliminary, racerType: "cub" },
    { id: "5", raceType: RaceType.Final, racerType: "cub" },
  ];
  it("counts races of the same stage and division by id, oldest first", () => {
    expect(roundNumber(races[1], races)).toBe(1);
    expect(roundNumber(races[3], races)).toBe(2);
    expect(roundNumber(races[2], races)).toBe(3);
  });
  it("ignores other divisions and stages", () => {
    expect(roundNumber(races[0], races)).toBe(1);
    expect(roundNumber(races[4], races)).toBe(1);
  });
  it("is null when the race isn't listed", () => {
    expect(roundNumber({ id: "77", raceType: RaceType.Preliminary, racerType: "cub" }, races)).toBeNull();
  });
});

describe("heatGroupKey", () => {
  it("groups sibling and adult races by division even without a den rank", () => {
    expect(heatGroupKey({ racerType: "sibling", car: { racer: {} } })).toBe("sibling");
    expect(heatGroupKey({ racerType: "adult", car: { racer: { rank: null } } })).toBe("adult");
  });
  it("groups cub races by den rank, defaulting to cub", () => {
    expect(heatGroupKey({ racerType: "cub", car: { racer: { rank: "wolf" } } })).toBe("wolf");
    expect(heatGroupKey({ racerType: "cub" })).toBe("cub");
  });
});
