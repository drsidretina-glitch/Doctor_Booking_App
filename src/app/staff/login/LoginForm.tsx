"use client";

import { useActionState } from "react";
import shared from "../../booking.module.css";
import { signIn } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, null);

  return (
    <form action={action} className={shared.details}>
      <label className={shared.field}>
        <span>Email</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          autoCapitalize="none"
          defaultValue={state?.email}
          required
        />
      </label>
      <label className={shared.field}>
        <span>Password</span>
        <input type="password" name="password" autoComplete="current-password" required />
      </label>
      {state && (
        <p role="alert" className={shared.error}>
          {state.error}
        </p>
      )}
      <button type="submit" className={shared.primary} disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
