"use client";

import { useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/basePath";
import { MAX_ROOMS, useLibrary } from "@/lib/library";
import { finishedCount } from "@/lib/rewards";
import { PlusIcon } from "./Icons";
import { NewRoomSheet } from "./RoomSwitcher";

const art = (name: string) => `${BASE_PATH}/haven/${name}.jpg`;

/** Painted wood for the case. Set from here so the address includes the site's base path. */
export const HAVEN_TEXTURES = {
  "--haven-plank": `url(${BASE_PATH}/haven/plank.png)`,
  "--haven-post": `url(${BASE_PATH}/haven/post.png)`,
} as Record<string, string>;

const KEY = "exlibris:haven";
const EVENT = "exlibris:haven";

/**
 * The warm bookshop look for Home and every room. On unless switched off on this device, in which
 * case each room shows its own style again. Nothing about the room is overwritten.
 */
export function useHaven(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const read = () => {
      try {
        setOn(localStorage.getItem(KEY) !== "off");
      } catch {}
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, []);
  const set = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return [on, set];
}

/** Home: the bookshop from the street, then one door for each room. */
export function HavenHome({ onEnter }: { onEnter: () => void }) {
  const { rooms, allShelves, books, addRoom, setActiveRoom } = useLibrary();
  const [adding, setAdding] = useState(false);
  const countIn = (room: string | null) => books.filter((b) => allShelves.some((s) => s.id === b.shelf_id && (s.room_id ?? null) === room)).length;

  return (
    <section aria-label="Your rooms">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art("store")} alt="" className="haven-front" />
      <ul className="haven-doors">
        {rooms.map((r) => {
          const n = countIn(r.id);
          return (
            <li key={r.id ?? "first"}>
              <button
                type="button"
                className="haven-door"
                onClick={() => {
                  setActiveRoom(r.id);
                  onEnter();
                }}
              >
                <span className="haven-door-art" style={{ backgroundImage: `url(${art("door")})` }} aria-hidden />
                <span className="haven-sign">
                  <span className="haven-sign-name">{r.name}</span>
                  <span className="haven-sign-count">
                    {n} {n === 1 ? "book" : "books"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {rooms.length < MAX_ROOMS && (
          <li>
            <button type="button" className="haven-door haven-door--new" onClick={() => setAdding(true)}>
              <PlusIcon width={28} height={28} />
              <span>New room</span>
            </button>
          </li>
        )}
      </ul>
      <NewRoomSheet open={adding} onClose={() => setAdding(false)} onCreate={addRoom} count={rooms.length} finished={finishedCount(books)} />
    </section>
  );
}

/** The top of a room: the carved head of the bookcase, with the room's name on a hanging sign. */
export function HavenEntrance({ name }: { name: string }) {
  return (
    <div className="haven-entrance" key={name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={art("top")} alt="" />
      <p className="haven-sign haven-sign--hung">
        <span className="haven-sign-name">{name}</span>
      </p>
    </div>
  );
}

/** Under the shelves: a brass globe, a lantern and flowers. Scenery only. */
export function HavenLedge() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={art("ledge")} alt="" className="haven-ledge" />;
}
