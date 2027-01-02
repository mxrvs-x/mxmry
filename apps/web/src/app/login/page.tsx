import type { Metadata } from "next";
import { SignInForm } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in | mxmry" };

export default function LoginPage() {
  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="sign-in-heading">
        <p className="wordmark">mxmry</p>
        <h1 id="sign-in-heading">Sign in</h1>
        <SignInForm />
      </section>
    </main>
  );
}
