import { describe, expect, it, vi } from "vitest";
import { getSharedAnalysis, listShared } from "./shared";
import { acceptInvite, listTeams, teamErrorMessage } from "./teams";

const reply= (status: number, body?: unknown) => vi.fn(async (input: string, init?: RequestInit) => { void input; void init; return new Response(body === undefined ? null : JSON.stringify(body), { status }); });
const repository= { id: "r1", name: "o/r", is_private: false, teams: ["Blue"], permissions: { git_stats: true, threats: false }, history: false };

describe("team requests", () => {
  it("sends the invite token and PIN in the body, never in the address", async () => {
    const fetcher= reply(200, { id: "t1", name: "Blue" });
    await acceptInvite("secret-token", "123456", fetcher);

    expect(fetcher.mock.calls[0][0]).toBe("/api/backend/team-invites/accept");
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({ token: "secret-token", pin: "123456" });
  });

  it("explains each refusal in words the user can act on", async () => {
    expect(teamErrorMessage(403, { code: "wrong_pin", attempts_left: 2 })).toBe("Wrong PIN. 2 attempts left.");
    expect(teamErrorMessage(403, { code: "wrong_pin", attempts_left: 1 })).toBe("Wrong PIN. 1 attempt left.");
    expect(teamErrorMessage(404, { code: "invite_invalid" })).toContain("Ask the team owner for a new one");
    expect(teamErrorMessage(422, [{ msg: "x" }])).toBe("RepoPrint could not do this. Please try again.");
    await expect(listTeams(reply(401, { detail: "x" }))).rejects.toMatchObject({ status: 401, message: "Your session expired. Sign in again." });
    await expect(listTeams(async () => { throw new TypeError("offline"); })).rejects.toThrow("Could not reach RepoPrint");
  });
});

describe("shared repositories", () => {
  it("reads the list and refuses an answer it does not understand", async () => {
    expect(await listShared(reply(200, [repository]))).toEqual([repository]);
    await expect(listShared(reply(200, [{ id: "r1" }]))).rejects.toThrow("did not load");
  });

  it("opens the last analysis or an earlier one, and says so when access ended", async () => {
    const fetcher= reply(200, { ...repository, snapshot: null });
    expect((await getSharedAnalysis("r1", undefined, fetcher)).snapshot).toBeNull();
    expect(fetcher.mock.calls[0][0]).toBe("/api/backend/shared/repositories/r1");
    await getSharedAnalysis("r1", "s1", fetcher);
    expect(fetcher.mock.calls[1][0]).toBe("/api/backend/shared/repositories/r1/history/s1");
    await expect(getSharedAnalysis("r1", undefined, reply(404, {}))).rejects.toThrow("Ask your team owner");
  });
});
