const GITHUB_MESSAGES: Record<string, string> = {
  connected: "GitHub connected. You can now add your private repositories.",
  denied: "GitHub access was not granted. Your account is not connected.",
  taken: "That GitHub account is already connected to another RepoPrint account.",
  unavailable: "The GitHub connection is not set up on this server yet.",
  error: "Could not connect GitHub. Please try again.",
};

const GITHUB_APP_MESSAGES: Record<string, string> = {
  installed: "RepoPrint app installed. Code analysis can now read the private repositories it covers.",
  denied: "The RepoPrint app was not installed.",
  requested: "Installation requested. An owner of the organization has to approve it.",
  forbidden: "That installation does not belong to your GitHub account.",
  unavailable: "The RepoPrint app is not set up on this server yet.",
  error: "Could not install the RepoPrint app. Please try again.",
};

export function githubResultMessage(github?: string, githubApp?: string): string | undefined {
  return (github ? GITHUB_MESSAGES[github] : undefined) ?? (githubApp ? GITHUB_APP_MESSAGES[githubApp] : undefined);
}
