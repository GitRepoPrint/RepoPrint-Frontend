import { describe, expect, it } from "vitest";
import { activityStatus } from "./activity-status";

describe("activityStatus", () => {
  it.each([
    [0, "stopped"],
    [1, "low"],
    [10, "low"],
    [11, "active"],
    [80, "active"],
    [81, "very-active"],
    [5000, "very-active"],
  ])("puts %i commits in %s", (commits, key) => {
    expect(activityStatus(false, commits).key).toBe(key);
  });

  it("calls an archived repository archived whatever its commits", () => {
    expect(activityStatus(true, 0).label).toBe("Archived");
    expect(activityStatus(true, 500).label).toBe("Archived");
  });
});
