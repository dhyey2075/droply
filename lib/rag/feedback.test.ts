import { describe, expect, it } from "vitest";
import { feedbackFromDb, feedbackToDb } from "./feedback";

describe("feedbackToDb", () => {
  it("maps api values to smallint values", () => {
    expect(feedbackToDb("up")).toBe(1);
    expect(feedbackToDb("down")).toBe(-1);
    expect(feedbackToDb(null)).toBeNull();
  });
});

describe("feedbackFromDb", () => {
  it("maps smallint values back to api values", () => {
    expect(feedbackFromDb(1)).toBe("up");
    expect(feedbackFromDb(-1)).toBe("down");
    expect(feedbackFromDb(null)).toBeNull();
    expect(feedbackFromDb(undefined)).toBeNull();
  });

  it("treats unexpected values as no feedback", () => {
    expect(feedbackFromDb(0)).toBeNull();
    expect(feedbackFromDb(5)).toBeNull();
  });

  it("round-trips", () => {
    for (const v of ["up", "down", null] as const) {
      expect(feedbackFromDb(feedbackToDb(v))).toBe(v);
    }
  });
});
