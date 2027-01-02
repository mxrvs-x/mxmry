"use client";

import { useEffect } from "react";
import { removeEntryRecovery } from "./recovery";

export function DeletedEntryNotice({ ownerId, id }: { ownerId: string; id: string }) {
  useEffect(() => removeEntryRecovery(ownerId, id), [ownerId, id]);
  return <p role="status">Entry permanently deleted.</p>;
}
