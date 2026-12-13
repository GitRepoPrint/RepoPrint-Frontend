import { describe, expect, it } from "vitest";
import { hygieneGradeWithoutOwners } from "./score";

describe("hygieneGradeWithoutOwners", () => {
  it("keeps the merge time above the activity", () => {
    expect(hygieneGradeWithoutOwners({ prMergeHours: 4.2, commitsPerMonth: 0 })).toEqual({ total: 58, merge: 100, activity: 0 });
    expect(hygieneGradeWithoutOwners({ prMergeHours: null, commitsPerMonth: 30 })).toEqual({ total: 42, merge: 0, activity: 100 });
  });

  it("counts a missing merge time as zero", () => {
    expect(hygieneGradeWithoutOwners({ prMergeHours: null, commitsPerMonth: 15 })).toEqual({ total: 21, merge: 0, activity: 50 });
  });
});
