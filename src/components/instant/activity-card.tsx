"use client";

import { useCallback, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ACTIVITY_STATUSES } from "@/lib/activity-status";
import type { InstantActivity } from "@/lib/api/types";
import { formatShortDate } from "@/lib/format";

export function StatusRules() {
  return (
    <>
      <DialogTitle>Activity status</DialogTitle>
      <DialogDescription>
        Based on the commits on the default branch in the last 90 days. Merge commits and bot commits are counted.
      </DialogDescription>
      <dl className="activity-statuses">
        {ACTIVITY_STATUSES.map((status) => (
          <div key={status.key}>
            <dt>{status.label}</dt>
            <dd>{status.rule}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function StatusModal({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <StatusRules />
      </DialogContent>
    </Dialog>
  );
}

export function ActivityCard({ activity }: { activity: InstantActivity }) {
  const [open, setOpen]= useState(false);
  const trigger= useRef<HTMLButtonElement>(null);
  const status= ACTIVITY_STATUSES.find((item) => item.key=== activity.status) ?? ACTIVITY_STATUSES[1];
  const { facts }= activity;

  const close= useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);

  return (
    <article className="report-kpi framework-card activity-card tone-blue">
      <div className="report-kpi-label">
        <span className="report-kpi-icon blue"><Icon name="branch" size={18} /></span> REPOSITORY ACTIVITY
        <button ref={trigger} type="button" className="activity-info" aria-label="What the activity statuses mean" onClick={() => setOpen(true)}>
          <Icon name="info" size={18} />
        </button>
      </div>
      <div className="report-kpi-value">{status.label}</div>
      <div className="report-kpi-foot">
        <strong className="activity-count">{activity.commitsLast90d}</strong> {activity.commitsLast90d=== 1 ? "commit" : "commits"} in the last 90 days
      </div>
      {activity.lastCommitAt && (
        <div className="report-kpi-foot">Last commit <strong>{formatShortDate(activity.lastCommitAt)}</strong></div>
      )}
      <details className="activity-more">
        <summary>Repository details</summary>
        <dl className="activity-facts">
          <dt>Stars</dt><dd>{facts.stars}</dd>
          <dt>Forks</dt><dd>{facts.forks}</dd>
          <dt>License</dt><dd>{facts.license ?? "No license found"}</dd>
          <dt>Created</dt><dd>{formatShortDate(facts.createdAt)}</dd>
          <dt>Open issues and PRs</dt><dd>{facts.openIssuesAndPrs}</dd>
        </dl>
      </details>
      {open && <StatusModal onClose={close} />}
    </article>
  );
}
