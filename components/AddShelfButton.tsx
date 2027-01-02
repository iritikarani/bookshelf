"use client";

import { useState } from "react";
import { useLibrary } from "@/lib/library";
import { ordinalShelfName } from "@/lib/shelfNames";
import { PlusIcon } from "./Icons";

/** One tap for one more shelf, underneath the others. */
export function AddShelfButton({ className = "" }: { className?: string }) {
  const { shelves, addShelf } = useLibrary();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    await addShelf(ordinalShelfName(shelves.length + 1));
    setBusy(false);
  };

  return (
    <button type="button" className={`btn-ghost border border-line bg-paper ${className}`} disabled={busy} onClick={add}>
      <PlusIcon width={16} height={16} /> Add a shelf
    </button>
  );
}
