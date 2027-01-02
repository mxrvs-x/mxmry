"use client";

import { useActionState, useState } from "react";
import { signIn, signOut } from "./auth-actions";

export function SignInForm() {
  const [error, action, pending] = useActionState(signIn, null);
  const [email, setEmail] = useState("");

  return (
    <form action={action} className="auth-form">
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function SignOutForm() {
  const [error, action, pending] = useActionState(signOut, null);

  return (
    <form action={action} className="auth-form">
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="secondary-button" disabled={pending}>
        {pending ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}
