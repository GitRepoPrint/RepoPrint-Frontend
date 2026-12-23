import { beforeEach, describe, expect, it } from "vitest";
import { allow, resetRateLimits, trackedKeys } from "./rate-limit";

beforeEach(resetRateLimits);

describe("allow", () => {
  it("blocks after the limit inside the window", () => {
    expect([1, 2, 3].map((n) => allow("ip", 2, 1000, n))).toEqual([true, true, false]);
  });

  it("allows again when old hits leave the window", () => {
    allow("ip", 1, 1000, 0);

    expect(allow("ip", 1, 1000, 500)).toBe(false);
    expect(allow("ip", 1, 1000, 1500)).toBe(true);
  });

  it("forgets the keys whose window has passed", () => {
    for (let n= 0; n < 500; n++) allow(`ip-${n}`, 5, 1000, n);
    allow("slow", 5, 600_000, 500);
    allow("late", 5, 1000, 120_000);

    expect(trackedKeys()).toBe(2);
    expect(allow("slow", 1, 600_000, 120_001)).toBe(false);
  });

  it("counts each key separately", () => {
    allow("a", 1, 1000, 0);

    expect(allow("b", 1, 1000, 0)).toBe(true);
  });
});
