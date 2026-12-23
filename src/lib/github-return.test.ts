import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { forgetReturn, rememberReturn, returnPathOnFinish, returnPathOnStart } from "./github-return";

const start= (query: string) => new NextRequest(`http://app/api/github/connect${query}`);
const finish= (cookie?: string) => new NextRequest("http://app/api/github/callback", { headers: cookie ? { cookie } : {} });

describe("return page after GitHub", () => {
  it("goes back to the account page when it started there", () => {
    const response= rememberReturn(start("?from=account"), NextResponse.next());
    const saved= response.cookies.get("rp_github_return");

    expect(returnPathOnStart(start("?from=account"))).toBe("/account/github");
    expect(saved).toMatchObject({ value: "account", path: "/api/github", httpOnly: true });
    expect(returnPathOnFinish(finish("rp_github_return=account"))).toBe("/account/github");
  });

  it("goes to the repositories otherwise, and never to an address in the request", () => {
    expect(returnPathOnStart(start(""))).toBe("/repositories");
    expect(returnPathOnStart(start("?from=https://evil.example"))).toBe("/repositories");
    expect(returnPathOnFinish(finish())).toBe("/repositories");
    expect(returnPathOnFinish(finish("rp_github_return=//evil.example"))).toBe("/repositories");
  });

  it("forgets the page once used or when the next start is from elsewhere", () => {
    expect(forgetReturn(NextResponse.next()).cookies.get("rp_github_return")?.value).toBe("");
    expect(rememberReturn(start(""), NextResponse.next()).cookies.get("rp_github_return")?.value).toBe("");
  });
});
