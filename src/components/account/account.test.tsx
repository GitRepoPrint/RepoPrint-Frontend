import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const auth= { user: { username: "ana", name: null, email: "ana@example.com", role: null, githubLogin: null, photo: null }, authenticated: true, ready: true };
vi.mock("next/navigation", () => ({ usePathname: () => "/account/github" }));
vi.mock("@/lib/auth/auth-provider", () => ({ useAuth: () => auth }));

import { validateNewPassword } from "@/lib/auth/validation";
import { AccountShell } from "./account-shell";
import { ColorVisionSettings } from "./color-vision-settings";
import { manageUrl } from "./github-access";
import type { Installation } from "./github-access";

const installation= (over: Partial<Installation>): Installation => ({
  installation_id: 7, account_login: "ana", account_type: "User", repository_selection: "selected", failing: false, own_account: true, ...over,
});

describe("AccountShell", () => {
  it("names the account and marks the open area", () => {
    const html= renderToStaticMarkup(<AccountShell>x</AccountShell>);

    expect(html).toContain("ana\u2019s account");
    expect(html.match(/aria-current="page"[^>]*>([^<]+)</)?.[1]).toBe("GitHub access");
    expect([...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1])).toEqual(["/account/security", "/account/github", "/account/teams", "/account/settings"]);
  });
});

describe("ColorVisionSettings", () => {
  it("starts off, with the strength disabled", () => {
    const html= renderToStaticMarkup(<ColorVisionSettings />);

    expect(html).toMatch(/value="off"[^>]*checked|checked=""[^>]*value="off"/);
    expect(html).toMatch(/type="range"[^>]*disabled/);
  });
});

describe("manageUrl", () => {
  it("opens the settings of the organization or of the own account, and nothing for someone else's", () => {
    expect(manageUrl(installation({ account_type: "Organization", account_login: "org", own_account: false }))).toBe("https://github.com/organizations/org/settings/installations/7");
    expect(manageUrl(installation({}))).toBe("https://github.com/settings/installations/7");
    expect(manageUrl(installation({ account_login: "bia", own_account: false }))).toBeNull();
  });
});

describe("validateNewPassword", () => {
  const values= { current: "uma-password-antiga", password: "uma-password-nova", confirmPassword: "uma-password-nova" };

  it("accepts a new password that is long enough and confirmed", () => {
    expect(validateNewPassword(values, true)).toEqual({});
    expect(validateNewPassword({ ...values, current: "" }, false)).toEqual({});
  });

  it("explains each problem in its own field", () => {
    expect(validateNewPassword({ ...values, current: "" }, true)).toHaveProperty("current");
    expect(validateNewPassword({ ...values, password: "curta", confirmPassword: "curta" }, true)).toHaveProperty("password");
    expect(validateNewPassword({ ...values, password: values.current, confirmPassword: values.current }, true)).toHaveProperty("password");
    expect(validateNewPassword({ ...values, confirmPassword: "outra" }, true)).toHaveProperty("confirmPassword");
  });
});
