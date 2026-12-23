"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { errorMessage } from "@/lib/api/errors";
import { listShared, type SharedRepository } from "@/lib/api/shared";

export function accessLabel({ permissions }: SharedRepository): string {
  const allowed= [permissions.git_stats && "Git stats", permissions.threats && "DFD and threats"].filter(Boolean);
  return allowed.length > 0 ? allowed.join(", ") : "No access. Ask your team owner.";
}

function Row({ item }: { item: SharedRepository }) {
  const open= item.permissions.git_stats || item.permissions.threats;
  const content= (
    <>
      <span className="repo-identity">
        <span className="repo-icon"><Icon name={open ? "github" : "lock"} size={19} /></span>
        <span><strong>{item.name}</strong></span>
      </span>
      <span className="shared-access">{accessLabel(item)}</span>
      <span className="shared-teams">{item.teams.join(", ")}</span>
      <span className="row-end">{open && <Icon name="arrowRight" size={17} className="row-arrow" />}</span>
    </>
  );
  return open
    ? <Link href={`/shared/${item.id}`} className="repository-row">{content}</Link>
    : <div className="repository-row" data-locked>{content}</div>;
}

export function SharedRepositoryList({ items }: { items: SharedRepository[] }) {
  return (
    <section aria-label="Shared with you" className="shared-repositories">
      <div className="repository-list-heading"><div><h2>Shared with you <span>{items.length}</span></h2></div></div>
      <div className="repository-list">
        <div className="repository-list-columns"><span>REPOSITORY</span><span>WHAT YOU CAN SEE</span><span>TEAM</span><span /></div>
        {items.map((item) => <Row key={item.id} item={item} />)}
      </div>
    </section>
  );
}

export function SharedRepositories() {
  const [state, setState]= useState<{ items: SharedRepository[]; error?: string }>({ items: [] });

  useEffect(() => {
    let active= true;
    listShared().then(
      (items) => { if (active) setState({ items }); },
      (error) => { if (active) setState({ items: [], error: errorMessage(error, "The repositories shared with you did not load. Reload the page to try again.") }); },
    );
    return () => { active= false; };
  }, []);

  if (state.error) return <p role="alert" className="mt-8 text-sm text-(--c-text-2)">{state.error}</p>;
  return state.items.length > 0 ? <SharedRepositoryList items={state.items} /> : null;
}
