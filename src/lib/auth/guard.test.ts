import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { clientIp } from "./guard";

const from= (forwarded?: string) => clientIp(new NextRequest("http://localhost:3000/", { headers: forwarded ? { "x-forwarded-for": forwarded } : {} }));

describe("clientIp", () => {
  it("uses the address the proxy wrote, not the ones the client sent", () => {
    expect(from("6.6.6.6, 9.9.9.9")).toBe("9.9.9.9");
  });

  it("copes with one address and with none", () => {
    expect(from("9.9.9.9")).toBe("9.9.9.9");
    expect(from()).toBe("unknown");
  });
});
