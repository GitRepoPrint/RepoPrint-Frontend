"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AssociateModal } from "@/components/repositories/associate-modal";
import { AnalysisProgressBar } from "@/components/repositories/analysis-progress";
import { SharedRepositories } from "@/components/repositories/shared-repositories";
import { ShareDialog } from "@/components/teams/share-dialog";
import { RepositoryHealth } from "@/components/repositories/repository-health";
import { Icon } from "@/components/ui/icon";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { RepositoriesBodySkeleton } from "@/components/skeletons/page-skeletons";
import { useToast } from "@/components/ui/toast";
import { useRepositories } from "@/hooks/use-repositories";
import { useThreatStage } from "@/hooks/use-threat-stage";
import { NEEDS_APP_TIP, needsApp } from "@/lib/analysis-progress";
import { errorMessage } from "@/lib/api/errors";
import { associateRepository, formatAdded, parseGithubRepository, repoSlug } from "@/lib/api/repositories";
import { listTeams, type OwnedTeam } from "@/lib/api/teams";
import type { SavedRepository } from "@/lib/api/types";
import { githubResultMessage } from "@/lib/github-messages";
import { inviteWaitsForLogin } from "@/lib/pending-invite";

function RepositoryRow({ item, onOpen }: { item: SavedRepository; onOpen: (item: SavedRepository) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <button
      type="button"
      className="repository-row"
      onClick={() => onOpen(item)}
      onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
    >
      <span className="repo-identity">
        <span className="repo-icon"><Icon name={item.isPrivate ? "lock" : "github"} size={19} /></span>
        <span><strong>{item.name}</strong></span>
      </span>
      <span className="repo-score"><AnalysisProgressBar analysis={item.analysis} /></span>
      <span className="repo-updated">
        <Icon name="clock" size={14} /> {item.analysis.lastAnalysisAt ? formatAdded(item.analysis.lastAnalysisAt) : "Never"}
      </span>
      <span className="row-end">
        {needsApp(item.analysis) && (
          <TooltipProvider delayDuration={0}>
            <Tooltip open={hovered || focused} onOpenChange={setHovered}>
              <TooltipTrigger asChild>
                <span className="repo-warning" role="img" aria-label={NEEDS_APP_TIP}>
                  <Icon name="warning" size={18} />
                </span>
              </TooltipTrigger>
              <TooltipContent side="left" className="w-[340px]">{NEEDS_APP_TIP}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
        <Icon name="arrowRight" size={17} className="row-arrow" />
      </span>
    </button>
  );
}

function StatePanel({ title, message, role, children }: { title: string; message: string; role?: "status" | "alert"; children?: ReactNode }) {
  return (
    <div className="repo-empty" role={role}>
      <strong>{title}</strong>
      <p>{message}</p>
      {children}
    </div>
  );
}

export function RepositoriesView({ githubStatus, githubAppStatus }: { githubStatus?: string; githubAppStatus?: string }) {
  const router= useRouter();
  const { notify }= useToast();
  const { state, add, retry, updateAnalysis }= useRepositories();
  const [search, setSearch]= useState("");
  const [modalOpen, setModalOpen]= useState(false);
  const [sharing, setSharing]= useState<{ repository: SavedRepository; teams: OwnedTeam[] } | null>(null);
  const closeModal= useCallback(() => setModalOpen(false), []);

  useEffect(() => {
    if (inviteWaitsForLogin()) router.replace("/invite");
  }, [router]);

  useEffect(() => {
    const message= githubResultMessage(githubStatus, githubAppStatus);
    if (!message) return;
    notify(message);
    window.history.replaceState(null, "", "/repositories");
  }, [githubStatus, githubAppStatus, notify]);

  const repositories= useMemo(() => (state.status === "ready" ? state.repositories : []), [state]);
  // A etapa "Stride-Linddun" acaba aqui: os motores correm no navegador (ver lib/threat-stage.ts)
  useThreatStage(repositories, updateAnalysis);
  const tracked= useMemo(() => repositories.map(({ name, analysis }) => ({ name, analysis })), [repositories]);
  const query= search.toLowerCase();
  const filtered= repositories.filter((r) => r.name.toLowerCase().includes(query));

  function open(item: SavedRepository) {
    router.push(`/repositories/${repoSlug(item.name)}`);
  }

  async function associate(url: string): Promise<boolean> {
    const name= parseGithubRepository(url);
    if (!name) { notify("Enter a valid GitHub repository URL."); return false; }
    try {
      const saved= await associateRepository(name);
      add(saved);
      notify(`${saved.name} added to your repositories.`);
      listTeams().then(({ owned }) => { if (owned.length > 0) setSharing({ repository: saved, teams: owned }); }, () => undefined);
      return true;
    } catch (error) {
      notify(errorMessage(error, "Could not add the repository. Please try again."));
      return false;
    }
  }

  return (
    <>
      <main className="repositories-main" aria-busy={state.status === "loading"}>
        <div className="repositories-intro">
          <div><h1>Your repositories</h1></div>
          <button type="button" className="button button-primary" onClick={() => setModalOpen(true)}>
            <Icon name="plus" size={17} /> Associate repository
          </button>
        </div>

        {state.status === "loading" && (
          <>
            <span className="sr-only" role="status">Loading your repositories</span>
            <RepositoriesBodySkeleton />
          </>
        )}

        {state.status === "failed" && (
          <div className="repository-list">
            <StatePanel title="Your repositories did not load" message={state.message} role="alert">
              <button type="button" className="button button-primary" onClick={retry}>Try again</button>
            </StatePanel>
          </div>
        )}

        {state.status === "ready" && repositories.length === 0 && (
          <div className="repository-list">
            <StatePanel title="No repositories yet" message="Associate a GitHub repository to open its dashboard. Private ones need your GitHub account connected in Account, under GitHub access.">
              <button type="button" className="button button-primary" onClick={() => setModalOpen(true)}>
                <Icon name="plus" size={17} /> Associate repository
              </button>
            </StatePanel>
          </div>
        )}

        {state.status === "ready" && repositories.length > 0 && (
          <>
            <RepositoryHealth repositories={tracked} />

            <div className="repository-list-heading">
              <div><h2>Repository overview <span>{repositories.length}</span></h2></div>
              <label className="repository-search">
                <Icon name="search" size={17} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search repositories..." aria-label="Search repositories" />
              </label>
            </div>

            <div className="repository-list">
              <div className="repository-list-columns"><span>REPOSITORY</span><span>PROGRESS OF ANALYSIS</span><span>LAST ANALYSIS</span><span /></div>
              {filtered.length
                ? filtered.map((item) => <RepositoryRow key={item.id} item={item} onOpen={open} />)
                : <div className="repo-empty">No repositories match your search.</div>}
              <div className="repository-bottom">
                <span>Showing {filtered.length} of {repositories.length} {repositories.length === 1 ? "repository" : "repositories"}</span>              </div>
            </div>
          </>
        )}
        <SharedRepositories />
      </main>

      {sharing && (
        <ShareDialog
          repositories={[sharing.repository]}
          teams={sharing.teams}
          cancel="Not now"
          onClose={() => setSharing(null)}
          onShared={(name, count) => { setSharing(null); notify(`${name} shared with ${count} ${count === 1 ? "team" : "teams"}.`); }}
        />
      )}
      {modalOpen && <AssociateModal onClose={closeModal} onAssociate={associate} />}
    </>
  );
}
