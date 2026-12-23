import { ApiError } from "./errors";

export type Access= { git_stats: boolean; threats: boolean };
export type RepositoryGrant= Access & { repository_id: string };
export type MemberGrant= Access & { member_id: string };
export type TeamMember= { id: string; name: string | null };
export type TeamRepository= { id: string; name: string; is_private: boolean; share_history: boolean; stopped: boolean; permissions: MemberGrant[] };
export type TeamInvite= { id: string; expires_at: string };
export type OwnedTeam= { id: string; name: string; members: TeamMember[]; repositories: TeamRepository[]; invites: TeamInvite[]; transfer_to: string | null };
export type Membership= { id: string; name: string };
export type TransferOffer= Membership & { repositories: number };
export type Teams= { owned: OwnedTeam[]; memberships: Membership[]; offers: TransferOffer[]; saves_analyses: boolean };
export type CreatedInvite= TeamInvite & { token: string; pin: string };

type Fetcher= (input: string, init?: RequestInit) => Promise<Response>;

const FALLBACK= "RepoPrint could not do this. Please try again.";

const BY_CODE: Record<string, string>= {
  confirmation_required: "Confirm that you are allowed to share this repository's analysis.",
  no_github_access: "GitHub does not give you access to this repository. Check your connection in Account, under GitHub access.",
  already_shared: "This repository is already in the team.",
  invite_invalid: "This invite no longer works. Ask the team owner for a new one.",
  own_team: "You own this team, so you do not need an invite.",
  already_member: "You are already in this team.",
};

const BY_STATUS: Record<number, string>= {
  401: "Your session expired. Sign in again.",
  404: "This no longer exists. Reload the page to see the current state.",
  429: "Too many attempts. Wait a few minutes and try again.",
  502: "GitHub did not respond. Please try again.",
  503: "RepoPrint cannot reach the saved analyses right now. Try again later.",
};

export function teamErrorMessage(status: number, detail: unknown): string {
  const { code, attempts_left: left }= (typeof detail === "object" && detail !== null ? detail : {}) as { code?: string; attempts_left?: number };
  if (code === "wrong_pin") return `Wrong PIN. ${left} ${left === 1 ? "attempt" : "attempts"} left.`;
  return (code ? BY_CODE[code] : undefined) ?? BY_STATUS[status] ?? FALLBACK;
}

async function send<T>(method: string, path: string, body?: unknown, fetcher: Fetcher= fetch): Promise<T> {
  let response: Response;
  try {
    response= await fetcher(`/api/backend/${path}`, {
      method,
      cache: "no-store",
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("Could not reach RepoPrint. Check your connection and try again.");
  }
  const data: unknown= response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) throw new ApiError(teamErrorMessage(response.status, (data as { detail?: unknown } | undefined)?.detail), response.status);
  return data as T;
}

const id= encodeURIComponent;

export const listTeams= (fetcher?: Fetcher) => send<Teams>("GET", "teams", undefined, fetcher);
export const createTeam= (name: string) => send<Membership>("POST", "teams", { name });
export const renameTeam= (team: string, name: string) => send<void>("PATCH", `teams/${id(team)}`, { name });
export const deleteTeam= (team: string) => send<void>("DELETE", `teams/${id(team)}`);
export const leaveTeam= (team: string) => send<void>("DELETE", `teams/${id(team)}/membership`);
export const removeMember= (team: string, member: string) => send<void>("DELETE", `teams/${id(team)}/members/${id(member)}`);
export const changePermissions= (team: string, member: string, permissions: RepositoryGrant[]) =>
  send<void>("PUT", `teams/${id(team)}/members/${id(member)}/permissions`, { permissions });
export const shareRepository= (team: string, share: { repository_id: string; confirmed: boolean; share_history: boolean; permissions: MemberGrant[] }) =>
  send<void>("POST", `teams/${id(team)}/repositories`, share);
export const changeHistorySharing= (team: string, repository: string, shared: boolean) =>
  send<void>("PATCH", `teams/${id(team)}/repositories/${id(repository)}`, { share_history: shared });
export const unshareRepository= (team: string, repository: string) => send<void>("DELETE", `teams/${id(team)}/repositories/${id(repository)}`);
export const createInvite= (team: string, permissions: RepositoryGrant[]) => send<CreatedInvite>("POST", `teams/${id(team)}/invites`, { permissions });
export const cancelInvite= (team: string, invite: string) => send<void>("DELETE", `teams/${id(team)}/invites/${id(invite)}`);
export const previewInvite= (token: string) => send<{ team: string; expires_at: string }>("POST", "team-invites/preview", { token });
export const acceptInvite= (token: string, pin: string, fetcher?: Fetcher) => send<Membership>("POST", "team-invites/accept", { token, pin }, fetcher);
export const offerTransfer= (team: string, member: string, confirmed: boolean) => send<void>("POST", `teams/${id(team)}/transfer`, { member_id: member, confirmed });
export const endTransfer= (team: string) => send<void>("DELETE", `teams/${id(team)}/transfer`);
export const acceptTransfer= (team: string) => send<void>("POST", `teams/${id(team)}/transfer/accept`);
