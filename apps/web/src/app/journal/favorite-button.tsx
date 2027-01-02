"use client";

import { useActionState } from "react";
import { changeJournalFavorite } from "./organization-actions";
import styles from "./journal.module.css";

export function FavoriteButton({ ownerId, id, favorite }: { ownerId: string; id: string; favorite: boolean }) {
  const [state, action, pending] = useActionState(changeJournalFavorite.bind(null, ownerId, id), { favorite });

  return (
    <form action={action}>
      <button className={styles.secondaryButton} type="submit" name="favorite" value={state.favorite ? "no" : "yes"}
        aria-pressed={state.favorite} disabled={pending}>
        <span aria-hidden="true">{state.favorite ? "★" : "☆"}</span>
        {state.favorite ? "Remove favorite" : "Add to favorites"}
      </button>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
    </form>
  );
}
