import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { MarkAuthor } from "@/components/threats/mark-author";
import { SharedRepositoryList } from "@/components/repositories/shared-repositories";
import { ToastProvider } from "@/components/ui/toast";
import type { SharedRepository } from "@/lib/api/shared";
import type { OwnedTeam } from "@/lib/api/teams";
import { inviteTokenOf } from "@/lib/pending-invite";
import { accessSummary, TeamCard } from "./owned-team";
import { PermissionTable, setColumn } from "./permission-table";

vi.mock("next/navigation", () => ({ usePathname: () => "/account/teams" }));

const team: OwnedTeam= {
  id: "t1", name: "Blue team", members: [{ id: "m1", name: "bia" }, { id: "m2", name: null }],
  repositories: [
    { id: "r1", name: "o/one", is_private: true, share_history: false, stopped: false, permissions: [{ member_id: "m1", git_stats: true, threats: false }] },
    { id: "r2", name: "o/two", is_private: false, share_history: true, stopped: true, permissions: [{ member_id: "m1", git_stats: false, threats: false }] },
  ],
  invites: [{ id: "i1", expires_at: "2026-12-22T12:00:00Z" }], transfer_to: null,
};
const section= (value: OwnedTeam) => renderToStaticMarkup(<ToastProvider><TeamCard team={value} repositories={[]} onChanged={() => {}} /></ToastProvider>);

describe("permissions", () => {
  const rows= [{ id: "r1", label: "o/one" }, { id: "r2", label: "o/two" }];

  it("starts with nothing selected and names every checkbox", () => {
    const html= renderToStaticMarkup(<PermissionTable subject="repository" rows={rows} value={{}} onChange={() => {}} />);

    expect(html.match(/role="checkbox"/g)).toHaveLength(6);
    expect(html).not.toContain('aria-checked="true"');
    expect(html).toContain('aria-label="DFD and threats for o/two"');
    expect(html).toContain('aria-label="Git stats for all repositories"');
  });

  it("shows a half selected column and selects it whole without touching the other", () => {
    const some= { r1: { git_stats: true, threats: false } };
    expect(renderToStaticMarkup(<PermissionTable subject="repository" rows={rows} value={some} onChange={() => {}} />)).toContain('aria-checked="mixed"');
    expect(setColumn(rows, some, "threats", true)).toEqual({ r1: { git_stats: true, threats: true }, r2: { git_stats: false, threats: true } });
  });

  it("leaves out the row for all when there is only one", () => {
    expect(renderToStaticMarkup(<PermissionTable subject="member" rows={rows.slice(0, 1)} value={{}} onChange={() => {}} />)).not.toContain("All members");
  });

  it("counts what a member can open", () => {
    expect(accessSummary(team, "m1")).toBe("Can open 1 of 2 repositories");
    expect(accessSummary(team, "m2")).toBe("Can open 0 of 2 repositories");
  });
});

describe("TeamCard", () => {
  it("offers to share a stopped repository again and to cancel an open invite", () => {
    const html= section(team);

    expect(html).toContain("Sharing stopped because GitHub no longer gives you access");
    expect(html).toContain("Share again");
    expect(html).toContain("Cancel invite");
    expect(html).toContain("Unnamed member");
  });

  it("says what to do when the team is empty", () => {
    const html= section({ ...team, members: [], repositories: [], invites: [] });

    expect(html).toContain("Start here.");
    expect(html).toContain("You can invite people after sharing a repository.");
    expect(html).toMatch(/disabled=""[^>]*>Invite member/);
  });

  it("puts the repositories before the members, in the order the steps are done", () => {
    const html= section(team);

    expect(html.indexOf(">Repositories</h4>")).toBeLessThan(html.indexOf(">Members</h4>"));
    expect(html).toContain("2 repositories, 2 members");
  });
});

describe("SharedRepositoryList", () => {
  const item: SharedRepository= { id: "r1", name: "o/one", is_private: true, teams: ["Blue team"], permissions: { git_stats: true, threats: false }, history: false };

  it("opens what the member may see and locks the rest", () => {
    const html= renderToStaticMarkup(<SharedRepositoryList items={[item, { ...item, id: "r2", name: "o/two", permissions: { git_stats: false, threats: false } }]} />);

    expect(html).toContain('href="/shared/r1"');
    expect(html).not.toContain('href="/shared/r2"');
    expect(html).toContain("No access. Ask your team owner.");
  });
});

describe("MarkAuthor", () => {
  const text= (mark: Parameters<typeof MarkAuthor>[0]["mark"]) => renderToStaticMarkup(<MarkAuthor mark={mark} />).replace(/<[^>]+>/g, "").trim();

  it("names the author only when the server sends one", () => {
    expect(text({ marked_by: "member", author: "bia" })).toBe("Marked by bia.");
    expect(text({ marked_by: "former_member", author: null })).toBe("Marked by a former member.");
    expect(text({ marked_by: "hidden" })).toBe("");
    expect(text({ marked_by: "you" })).toBe("");
  });
});

describe("inviteTokenOf", () => {
  it("accepts only a token in the fragment", () => {
    expect(inviteTokenOf(`#${"a".repeat(43)}`)).toBe("a".repeat(43));
    expect(inviteTokenOf("")).toBeNull();
    expect(inviteTokenOf("#<script>alert(1)</script>xxxxxx")).toBeNull();
  });
});
