"use client";

import { useState } from "react";
import { useLibrary } from "@/lib/library";
import { PlusIcon } from "./Icons";

/** One tap for one more shelf, underneath the others. */
export function AddShelfButton({ className = "" }: { className?: string }) {
  const { shelves, addShelf } = useLibrary();
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const taken = new Set(shelves.map((s) => s.name));
    let n = shelves.length + 1;
    while (taken.has(`Shelf ${n}`)) n++;
    setBusy(true);
    await addShelf(`Shelf ${n}`);
    setBusy(false);
  };

  return (
    <button type="button" className={`btn-ghost border border-line bg-paper ${className}`} disabled={busy} onClick={add}>
      <PlusIcon width={16} height={16} /> Add a shelf
    </button>
  );
}
