import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({ default: () => null }));

import { AuthLogo, AuthPage } from "./auth-page";

describe("AuthPage", () => {
  it("offers a way back to the home page next to the card", () => {
    const html = renderToStaticMarkup(<AuthPage><p>card</p></AuthPage>);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>.*Home<\/a>/);
    expect(html).toContain("<p>card</p>");
  });

  it("links the logo to the home page", () => {
    const html = renderToStaticMarkup(<AuthLogo />);
    expect(html).toContain('href="/"');
    expect(html).toContain('aria-label="RepoPrint home"');
  });
});
