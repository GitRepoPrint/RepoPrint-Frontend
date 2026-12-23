import { expect, it } from "vitest";
import nextConfig from "../../next.config";

it("sends the security headers on every page", async () => {
  const [rule, ...others]= (await nextConfig.headers?.()) ?? [];

  expect(others).toEqual([]);
  expect(rule?.source).toBe("/:path*");
  expect(Object.fromEntries((rule?.headers ?? []).map(({ key, value }) => [key, value]))).toEqual({
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
});
