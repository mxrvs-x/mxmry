import { Suspense } from "react";
import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createRequestSupabase, getSignedInAccount } from "@/lib/supabase";
import { SignOutForm } from "./auth-forms";

async function PrivateHome() {
  // Supabase checks token expiry against the current time during authentication.
  await io();
  const supabase = await createRequestSupabase();
  const account = await getSignedInAccount(supabase);
  if (!account) redirect("/login");

  return (
    <section className="auth-card" aria-labelledby="home-heading">
      <p className="wordmark">mxmry</p>
      <h1 id="home-heading">Welcome home</h1>
      {account.email && <p className="account-email">Signed in as {account.email}</p>}
      <nav className="home-actions" aria-label="Home navigation">
        <Link className="primary-link" href="/journal/new">Write entry</Link>
        <Link href="/journal">View drafts</Link>
        <Link href="/poems">Poems</Link>
        <Link href="/bucket-list">Bucket List</Link>
        <Link href="/search">Search</Link>
      </nav>
      <SignOutForm />
    </section>
  );
}

export default function HomePage() {
  return (
    <main className="auth-shell">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <PrivateHome />
      </Suspense>
    </main>
  );
}
