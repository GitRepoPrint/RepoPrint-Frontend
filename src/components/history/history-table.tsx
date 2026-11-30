"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorMessage } from "@/lib/api/errors";
import { kindLabel, type SnapshotSummary } from "@/lib/api/history";
import { describeSummary, formatExpires, formatSavedAt, shortCommit } from "@/lib/history-format";

type DeleteProps= { snapshot: SnapshotSummary; onDelete: (snapshot: SnapshotSummary) => Promise<void> };

/** Pede confirmação antes de apagar (não há como desfazer) e mostra aqui o erro se o apagar falhar. */
function DeleteSnapshot({ snapshot, onDelete }: DeleteProps) {
  const [open, setOpen]= useState(false);
  const [pending, setPending]= useState(false);
  const [error, setError]= useState<string | null>(null);
  const label= `${kindLabel(snapshot.kind)} saved on ${formatSavedAt(snapshot.createdAt)}`;

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await onDelete(snapshot);
      setOpen(false);
    } catch (failure) {
      setError(errorMessage(failure, "Could not delete the analysis. Please try again."));
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { setOpen(next); if (!next) setError(null); }}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Delete the ${label}`} title="Delete">
          <Icon name="close" size={16} />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this snapshot?</AlertDialogTitle>
          <AlertDialogDescription>The {label} will be deleted for good. This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(event) => { event.preventDefault(); void confirm(); }}
          >
            {pending ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function HistoryTable({ snapshots, slug, onDelete }: { snapshots: SnapshotSummary[]; slug: string; onDelete: (snapshot: SnapshotSummary) => Promise<void> }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-6">Saved</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Commit</TableHead>
          <TableHead>Summary</TableHead>
          <TableHead>Expires</TableHead>
          <TableHead className="pr-6 text-right"><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {snapshots.map((snapshot) => (
          <TableRow key={snapshot.id}>
            <TableCell className="pl-6 whitespace-nowrap">{formatSavedAt(snapshot.createdAt)}</TableCell>
            <TableCell><Badge variant={snapshot.kind === "dfd" ? "info" : "default"}>{kindLabel(snapshot.kind)}</Badge></TableCell>
            <TableCell className="whitespace-nowrap">
              <span className="font-mono text-xs">{shortCommit(snapshot.commitSha)}</span>
              {snapshot.branch && <span className="text-muted-foreground"> · {snapshot.branch}</span>}
            </TableCell>
            <TableCell className="text-muted-foreground">{describeSummary(snapshot)}</TableCell>
            <TableCell className="whitespace-nowrap text-muted-foreground">{formatExpires(snapshot.expiresAt)}</TableCell>
            <TableCell className="pr-6">
              <div className="flex items-center justify-end gap-1">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/repositories/${slug}/history/${snapshot.id}`}>Open</Link>
                </Button>
                <DeleteSnapshot snapshot={snapshot} onDelete={onDelete} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
