import { describe, expect, it } from "vitest";
import { isLoggedInCar } from "../useLoggedInCarId";

describe("isLoggedInCar", () => {
  it("marks only the signed-in racer's own car", () => {
    expect(isLoggedInCar(7, "7")).toBe(true);
    expect(isLoggedInCar("7", "7")).toBe(true);
    expect(isLoggedInCar(8, "7")).toBe(false);
  });
  it("marks nothing when nobody is signed in", () => {
    expect(isLoggedInCar(7, null)).toBe(false);
    expect(isLoggedInCar(undefined, "7")).toBe(false);
  });
});
