"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { AccountSection } from "@/components/account/account-panel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { UserPhoto } from "@/components/ui/user-photo";
import { useAuth } from "@/lib/auth/auth-provider";
import type { AuthUser } from "@/lib/auth/auth-provider";
import { photoUrl, toProfilePhoto, validateName } from "@/lib/profile";

type Update= (changes: Partial<AuthUser>) => void;

function PhotoSettings({ photo, onUpdate }: { photo: string | null; onUpdate: Update }) {
  const { notify }= useToast();
  const picker= useRef<HTMLInputElement>(null);
  const [error, setError]= useState<string>();
  const [busy, setBusy]= useState(false);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file= event.target.files?.[0];
    event.target.value= "";
    if (!file) return;
    setBusy(true);
    setError(undefined);
    const image= await toProfilePhoto(file);
    const response= image && await fetch("/api/backend/me/avatar", { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: image }).catch(() => null);
    if (!image) setError("This file could not be read as an image. Choose a JPEG, PNG or WebP file.");
    else if (!response?.ok) setError("Your photo was not saved. Try again.");
    else {
      const { avatar_version }= (await response.json()) as { avatar_version: string };
      onUpdate({ photo: photoUrl(avatar_version) });
      notify("Photo saved.");
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    setError(undefined);
    const response= await fetch("/api/backend/me/avatar", { method: "DELETE" }).catch(() => null);
    if (response?.ok) {
      onUpdate({ photo: null });
      notify("Photo removed.");
    } else setError("Your photo was not removed. Try again.");
    setBusy(false);
  }

  return (
    <>
      <div className="account-photo">
        <UserPhoto src={photo} size={72} />
        <div className="account-actions">
          <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Photo file" onChange={choose} hidden />
          <button type="button" className="button button-outline" disabled={busy} onClick={() => picker.current?.click()}>{busy ? "Saving photo" : photo ? "Change photo" : "Add photo"}</button>
          {photo && <button type="button" className="button button-outline" disabled={busy} onClick={remove}>Remove photo</button>}
        </div>
      </div>
      {error && <p role="alert" className="account-error">{error}</p>}
    </>
  );
}

function NameForm({ initial, onUpdate }: { initial: string; onUpdate: Update }) {
  const { notify }= useToast();
  const [name, setName]= useState(initial);
  const [error, setError]= useState<string | null>(null);
  const [saving, setSaving]= useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid= validateName(name);
    setError(invalid);
    if (invalid) return;
    setSaving(true);
    const response= await fetch("/api/backend/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).catch(() => null);
    if (response?.ok) {
      const saved= (await response.json()) as { name: string };
      setName(saved.name);
      onUpdate({ name: saved.name });
      notify("Name saved.");
    } else setError("Your name was not saved. Try again.");
    setSaving(false);
  }

  return (
    <form className="account-form" onSubmit={submit} noValidate>
      <div className="account-field">
        <Label htmlFor="profile-name">Name</Label>
        <Input id="profile-name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? "profile-name-error" : undefined} />
        {error && <p id="profile-name-error" role="alert" className="account-error">{error}</p>}
      </div>
      <button type="submit" className="button button-primary" disabled={saving || name.trim() === initial}>{saving ? "Saving name" : "Save name"}</button>
    </form>
  );
}

export function ProfileSettings() {
  const { user, ready, updateUser }= useAuth();

  return (
    <AccountSection title="Profile">
      <p>Your name and photo in RepoPrint. Changing them here does not change your GitHub account or how you sign in.</p>
      {!ready && <p role="status">Loading your profile</p>}
      {ready && !user && <p role="alert" className="account-error">Your profile did not load. Reload the page to try again.</p>}
      {user && (
        <>
          <PhotoSettings photo={user.photo} onUpdate={updateUser} />
          <NameForm initial={user.name ?? ""} onUpdate={updateUser} />
        </>
      )}
    </AccountSection>
  );
}
