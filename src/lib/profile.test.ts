import { describe, expect, it } from "vitest";
import { centerSquare, photoUrl, validateName } from "./profile";

describe("profile", () => {
  it("builds a photo address that changes with each version", () => {
    expect(photoUrl("abc")).toBe("/api/backend/me/avatar?v=abc");
    expect(photoUrl(null)).toBeNull();
  });

  it("asks for a name of 1 to 60 characters", () => {
    expect(validateName(" Ana ")).toBeNull();
    expect(validateName("   ")).not.toBeNull();
    expect(validateName("a".repeat(61))).not.toBeNull();
  });

  it("crops the photo to its center", () => {
    expect(centerSquare(400, 300)).toEqual({ side: 300, x: 50, y: 0 });
    expect(centerSquare(300, 500)).toEqual({ side: 300, x: 0, y: 100 });
  });
});
