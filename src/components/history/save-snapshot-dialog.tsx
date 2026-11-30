"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api/errors";
import { AVAILABLE_KINDS, RESERVED_KINDS, kindLabel, type SnapshotKind } from "@/lib/api/history";

type Props= { onSave: (kinds: SnapshotKind[]) => Promise<void>; disabled?: boolean };

export function SaveSnapshotDialog({ onSave, disabled= false }: Props) {
  const [open, setOpen]= useState(false);
  const [selected, setSelected]= useState<SnapshotKind[]>([...AVAILABLE_KINDS]);
  const [saving, setSaving]= useState(false);
  const [error, setError]= useState<string | null>(null);

  function toggle(kind: SnapshotKind, checked: boolean) {
    setSelected((current) => (checked ? [...current, kind] : current.filter((item) => item !== kind)));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await onSave(AVAILABLE_KINDS.filter((kind) => selected.includes(kind)));
      setOpen(false);
    } catch (failure) {
      setError(errorMessage(failure, "Could not save the analysis. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) { setOpen(next); if (!next) setError(null); } }}>
      <DialogTrigger asChild>
        <Button disabled={disabled}><Icon name="save" size={16} /> Save snapshot</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save a snapshot</DialogTitle>
          <DialogDescription>
            Run the selected analyses now and keep a copy. It is stored encrypted, only you can open it, and it is deleted automatically after a while.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {AVAILABLE_KINDS.map((kind) => (
            <div key={kind} className="flex items-center gap-3">
              <Checkbox id={`save-${kind}`} checked={selected.includes(kind)} disabled={saving} onCheckedChange={(checked) => toggle(kind, checked === true)} />
              <Label htmlFor={`save-${kind}`}>{kindLabel(kind)}</Label>
            </div>
          ))}
          {RESERVED_KINDS.map((kind) => (
            <div key={kind} className="flex items-center gap-3">
              <Checkbox id={`save-${kind}`} disabled />
              <Label htmlFor={`save-${kind}`} className="text-muted-foreground">{kindLabel(kind)}</Label>
              <Badge variant="outline">Soon</Badge>
            </div>
          ))}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" disabled={saving}>Cancel</Button></DialogClose>
          <Button onClick={() => void save()} disabled={saving || selected.length === 0}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
