"use client";

import { FavoriteToggle } from "../favorite-toggle";
import { changeJournalFavorite } from "./organization-actions";

export function FavoriteButton({ ownerId, id, favorite }: { ownerId: string; id: string; favorite: boolean }) {
  return (
    <FavoriteToggle favorite={favorite} changeFavorite={changeJournalFavorite.bind(null, ownerId, id)} />
  );
}
