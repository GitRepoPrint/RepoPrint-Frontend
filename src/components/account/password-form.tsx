"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { validateNewPassword } from "@/lib/auth/validation";
import type { NewPasswordErrors, NewPasswordValues } from "@/lib/auth/validation";

type Field= keyof NewPasswordValues;

const EMPTY: NewPasswordValues= { current: "", password: "", confirmPassword: "" };

const FIELD_ERRORS: Record<string, NewPasswordErrors>= {
  wrong_password: { current: "This is not your current password." },
  password_policy: { password: "This password is not accepted. Avoid your username or email." },
};

const FORM_ERRORS: Record<string, string>= {
  expired: "Your session expired. Sign in again to change your password.",
  login_required: "Too much time passed since you signed in. Reload the page and sign in with GitHub again.",
  rate_limited: "Too many attempts. Wait a few minutes and try again.",
};

export function PasswordForm({ hasPassword, onChanged }: { hasPassword: boolean; onChanged: () => void }) {
  const [values, setValues]= useState(EMPTY);
  const [errors, setErrors]= useState<NewPasswordErrors>({});
  const [formError, setFormError]= useState<string>();
  const [done, setDone]= useState<string>();
  const [submitting, setSubmitting]= useState(false);

  function field(id: Field, label: string, autoComplete: string) {
    const errorId= `password-${id}-error`;
    return (
      <div className="account-field">
        <Label htmlFor={`password-${id}`}>{label}</Label>
        <Input
          id={`password-${id}`}
          type="password"
          autoComplete={autoComplete}
          value={values[id]}
          onChange={(event) => setValues({ ...values, [id]: event.target.value })}
          aria-invalid={Boolean(errors[id])}
          aria-describedby={errors[id] ? errorId : undefined}
        />
        {errors[id] && <p id={errorId} role="alert" className="account-error">{errors[id]}</p>}
      </div>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid= validateNewPassword(values, hasPassword);
    setErrors(invalid);
    setFormError(undefined);
    setDone(undefined);
    if (Object.keys(invalid).length > 0) return;

    setSubmitting(true);
    try {
      const response= await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current: values.current, password: values.password }),
      });
      const result= (await response.json().catch(() => ({}))) as { error?: string; othersSignedOut?: boolean; signedIn?: boolean };
      if (!response.ok) {
        const fieldErrors= FIELD_ERRORS[result.error ?? ""];
        if (fieldErrors) setErrors(fieldErrors);
        else setFormError(FORM_ERRORS[result.error ?? ""] ?? "The password could not be changed. Try again.");
        return;
      }
      if (!result.signedIn) {
        window.location.assign("/login?next=/account/security");
        return;
      }
      setValues(EMPTY);
      setDone(result.othersSignedOut
        ? "Password saved. Your other devices will be signed out within 5 minutes."
        : "Password saved, but your other devices are still signed in. Save it again to sign them out.");
      onChanged();
    } catch {
      setFormError("The password could not be changed. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="account-form" onSubmit={submit} noValidate>
      {!hasPassword && <p>You sign in with GitHub. A password lets you sign in with your email too.</p>}
      {hasPassword && field("current", "Current password", "current-password")}
      {field("password", "New password, at least 12 characters", "new-password")}
      {field("confirmPassword", "Confirm new password", "new-password")}
      {formError && <p role="alert" className="account-error">{formError}</p>}
      {done && <p role="status" className="account-done">{done}</p>}
      <button type="submit" className="button button-primary" disabled={submitting}>
        {submitting ? "Saving password" : hasPassword ? "Change password" : "Set password"}
      </button>
    </form>
  );
}
