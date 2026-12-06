"use client";

import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import { useEscapeKey } from "@/hooks/use-escape-key";
import { ACTIVITY_STATUSES } from "@/lib/activity-status";
import type { InstantActivity } from "@/lib/api/types";
import { formatShortDate } from "@/lib/format";

const FOCUSABLE= "button:not(:disabled)";

export function StatusModal({ onClose }: { onClose: () => void }) {
  const card= useRef<HTMLDivElement>(null);
  useEscapeKey(onClose);

  function trapFocus(event: KeyboardEvent) {
    if (event.key !== "Tab" || !card.current) return;
    const items= Array.from(card.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) return;
    const first= items[0];
    const last= items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={card}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="activity-status-title"
        aria-describedby="activity-status-description"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={trapFocus}
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close" autoFocus><Icon name="close" size={20} /></button>
        <h2 id="activity-status-title">Activity status</h2>
        <p id="activity-status-description">
          Based on the commits on the default branch in the last 90 days. Merge commits and bot commits are counted.
        </p>
        <dl className="activity-statuses">
          {ACTIVITY_STATUSES.map((status) => (
            <div key={status.key}>
              <dt>{status.label}</dt>
              <dd>{status.rule}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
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
    <article className="report-kpi framework-card activity-card">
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
      {open && createPortal(<StatusModal onClose={close} />, document.body)}
    </article>
  );
}
