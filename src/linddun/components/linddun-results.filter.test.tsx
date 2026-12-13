// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { analyzeLinddun } from "@/linddun";
import { webApp } from "@/linddun/engine/fixture";
import { LinddunResults } from "./linddun-results";

afterEach(cleanup);

const statuses = (container: HTMLElement) => [...container.querySelectorAll(".threat-report-status")].map((e) => e.textContent);

describe("filtro por estado das ameaças LINDDUN", () => {
  it("mostra só as detetadas, só as para rever, ou todas", () => {
    const { container } = render(<LinddunResults report={analyzeLinddun(webApp("POST /users"))} />);
    expect(screen.getByRole("button", { name: "All 6" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Needs review 3" }));
    expect(statuses(container)).toEqual(["Needs review", "Needs review", "Needs review"]);

    fireEvent.click(screen.getByRole("button", { name: "Detected 3" }));
    expect(statuses(container)).toEqual(["Detected", "Detected", "Detected"]);
  });

  it("a pesquisa procura também nas perguntas e nas pistas das cartas para rever", () => {
    const { container } = render(<LinddunResults report={analyzeLinddun(webApp("POST /upload"))} />);
    fireEvent.change(screen.getByLabelText("Search LINDDUN threats"), { target: { value: "Nr5" } });
    expect(statuses(container)).toEqual(["Needs review"]);
  });
});
