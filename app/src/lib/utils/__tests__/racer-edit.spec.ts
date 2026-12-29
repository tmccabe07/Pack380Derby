import { describe, it, expect } from "vitest";
import { RacerType, RankType } from "../../api/racers";
import { changeRacerEdit, racerEditProblem, racerUpdateBody, toRacerEdit } from "../racer-edit";

const cub = { name: " Cally ", racerType: RacerType.CUB, rank: RankType.Tiger, den: "Den 5" };

describe("toRacerEdit", () => {
  it("copies the stored racer", () => {
    expect(toRacerEdit({ name: "A", racerType: RacerType.CUB, rank: RankType.Wolf, den: "3" })).toEqual({
      name: "A", racerType: "cub", rank: "wolf", den: "3", pack: "",
    });
  });

  it("fills in a cub with no rank or den", () => {
    const e = toRacerEdit({ name: "A" });
    expect(e.racerType).toBe("cub");
    expect(e.rank).toBe("lion");
    expect(e.den).toBe("");
  });
});

describe("changeRacerEdit", () => {
  it("moves the rank and clears the den when a cub becomes a sibling", () => {
    const e = changeRacerEdit(toRacerEdit(cub), "racerType", RacerType.SIBLING);
    expect(e.rank).toBe("sibling");
    expect(e.den).toBe("");
  });

  it("keeps a rank that still fits the division", () => {
    const e = changeRacerEdit(toRacerEdit(cub), "racerType", RacerType.CUB);
    expect(e.rank).toBe("tiger");
    expect(e.den).toBe("Den 5");
  });

  it("gives an adult who becomes a cub the first cub rank", () => {
    const e = changeRacerEdit({ name: "A", racerType: RacerType.ADULT, rank: RankType.Adult, den: "", pack: "" }, "racerType", RacerType.CUB);
    expect(e.rank).toBe("lion");
  });
});

describe("racerEditProblem", () => {
  it("accepts a valid edit", () => {
    expect(racerEditProblem(toRacerEdit(cub))).toBeNull();
  });

  it("requires a den for a cub", () => {
    expect(racerEditProblem({ ...toRacerEdit(cub), den: " " })).toMatch(/den/);
  });

  it("requires a pack instead of a den in a multi-pack event", () => {
    const edit = { ...toRacerEdit(cub), den: "" };
    expect(racerEditProblem(edit, true)).toMatch(/pack/);
    expect(racerEditProblem({ ...edit, pack: "12" }, true)).toBeNull();
  });

  it("requires a name", () => {
    expect(racerEditProblem({ ...toRacerEdit(cub), name: "  " })).toMatch(/name/);
  });

  it("rejects a rank from another division", () => {
    expect(racerEditProblem({ ...toRacerEdit(cub), rank: RankType.Adult })).toMatch(/isn't a rank/);
  });
});

describe("racerUpdateBody", () => {
  it("sends only the editable fields, trimmed", () => {
    expect(racerUpdateBody(toRacerEdit(cub))).toEqual({ name: "Cally", racerType: "cub", rank: "tiger", den: "Den 5", pack: "" });
  });

  it("sends no den for a sibling", () => {
    expect(racerUpdateBody({ name: "B", racerType: RacerType.SIBLING, rank: RankType.Sibling, den: "Den 5", pack: "" }).den).toBe("");
  });
});
