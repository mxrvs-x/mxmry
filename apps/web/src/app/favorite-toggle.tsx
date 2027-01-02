"use client";

import { useActionState } from "react";
import styles from "./journal/journal.module.css";

export type FavoriteState = { favorite: boolean; error?: string };

export function FavoriteToggle({ favorite, changeFavorite, item }: {
  favorite: boolean;
  changeFavorite: (previous: FavoriteState, form: FormData) => Promise<FavoriteState>;
  item?: string;
}) {
  const [state, action, pending] = useActionState(changeFavorite, { favorite });
  const label = state.favorite ? "Remove favorite" : "Add to favorites";

  return (
    <form action={action}>
      <button className={styles.secondaryButton} type="submit" name="favorite" value={state.favorite ? "no" : "yes"}
        aria-label={item ? `${label} (${item})` : undefined} aria-pressed={state.favorite} disabled={pending}>
        <span aria-hidden="true">{state.favorite ? "★" : "☆"}</span>
        {" "}{label}
      </button>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
    </form>
  );
}
