import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { AuthUser, Book, Decor, GuestNote, Profile, PublicShelf, PublicShelfCard, ReadingGoal, ReadingSession, Room, Shelf } from "../types";
import type { Store } from "./types";
import { cleanRules, type SmartShelf } from "../smartShelves";
import { EMPTY_COLLECTION, type CollectionData, type CollectionKind } from "../types";
import { siteUrl } from "../basePath";

/** Supabase's sign-in errors, said kindly and with what to do next. */
function friendlySignInError(message: string): string {
  if (/invalid login credentials/i.test(message))
    return "That email and password don’t match. Check for a typo (passwords care about capital letters), or tap “Forgot password?” to set a new one.";
  if (/email not confirmed/i.test(message))
    return "Almost there: please confirm your email first. Tap the link in the email we sent you (check spam too), then sign in.";
  return message;
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
    });
  }
  return client;
}

const toUser = (u: User | null | undefined): AuthUser | null => (u ? { id: u.id, email: u.email ?? null } : null);

const TABLE: Record<CollectionKind, string> = { locations: "book_locations", editions: "book_editions", copies: "book_copies", loans: "book_loans", wishlist: "wishlist_items" };

/** A database error in words a reader can act on. */
function collectionError(kind: CollectionKind, e: { message: string; code?: string }): string {
  if (/relation|schema cache|does not exist/i.test(e.message)) return "The Collection Manager needs one Supabase step first (migration 0016).";
  if (e.code === "23505") {
    if (kind === "locations") return "You already have a location with that name.";
    if (kind === "editions") return "You already have an edition with that ISBN-13.";
    if (kind === "loans") return "That copy is already out on loan. Mark it returned first.";
  }
  if (e.code === "23514") return "One of the values isn’t allowed. Check the dates, prices and lengths.";
  if (e.code === "42501") return "That change wasn’t allowed.";
  return e.message;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/**
 * Leave current_page out unless it has a value, so saving books keeps working on databases that
 * haven't run migration 0005 yet (only recording a page needs the new column).
 */
function withoutEmptyPage<T extends { current_page?: number | null }>(row: T): T {
  if (row.current_page != null || !("current_page" in row)) return row;
  const rest = { ...row };
  delete rest.current_page;
  return rest;
}

const DEFAULT_SHELVES = [
  { name: "Top shelf", position: 0 },
  { name: "Middle shelf", position: 1 },
  { name: "Bottom shelf", position: 2 },
];

export const supabaseStore: Store = {
  mode: "supabase",
  async getUser() {
    const { data } = await getSupabase().auth.getSession();
    return toUser(data.session?.user);
  },
  onAuthChange(cb) {
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)));
    return () => data.subscription.unsubscribe();
  },
  async signInWithEmail(email, password) {
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendlySignInError(error.message));
  },
  async signUpWithEmail(email, password, username) {
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: { emailRedirectTo: siteUrl("/"), data: username ? { username } : undefined },
    });
    // The profile insert fails if someone took the username a moment earlier.
    if (error)
      throw new Error(
        /database error saving new user/i.test(error.message)
          ? "That username was just taken. Try another."
          : /already registered|already exists/i.test(error.message)
            ? "There’s already an account with this email. Sign in instead, or tap “Forgot password?” if you can’t remember it."
            : error.message,
      );
    return { needsConfirmation: !data.session };
  },
  async signInWithGoogle() {
    const { error } = await getSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: siteUrl("/") },
    });
    if (error) throw new Error(error.message);
  },
  async signOut() {
    await getSupabase().auth.signOut();
  },

  async load(user) {
    const sb = getSupabase();
    // All four at once: one round trip of waiting instead of four.
    const [p, s, b, d, r, rs, rg, ss, cl, ce, cc, cn, cw] = await Promise.all([
      sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      sb.from("shelves").select("*").order("position"),
      sb.from("books").select("*").order("position"),
      sb.from("decor").select("*").order("position"),
      sb.from("rooms").select("*").order("position"),
      sb.from("reading_sessions").select("*").order("session_date", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
      sb.from("reading_goals").select("*"),
      sb.from("smart_shelves").select("*").order("position"),
      sb.from("book_locations").select("*").order("name"),
      sb.from("book_editions").select("*"),
      sb.from("book_copies").select("*"),
      sb.from("book_loans").select("*").order("lent_date", { ascending: false }),
      sb.from("wishlist_items").select("*").order("created_at"),
    ]);
    // Before migration 0016 there are no Collection Manager tables: the page says so instead of failing.
    const collectionReady = ![cl, ce, cc, cn, cw].some((x) => x.error);
    const collection: CollectionData = collectionReady
      ? ({ locations: cl.data ?? [], editions: ce.data ?? [], copies: cc.data ?? [], loans: cn.data ?? [], wishlist: cw.data ?? [] } as CollectionData)
      : { ...EMPTY_COLLECTION };
    // Before migration 0015 there are no saved smart shelves (the built-in ones still work).
    const smartReady = !ss.error;
    const smartShelves = ss.error ? [] : ((ss.data ?? []) as SmartShelf[]).map((x) => ({ ...x, rules: cleanRules(x.rules) }));
    // Before migration 0014 there are no tracker tables: the tracker says so instead of failing.
    const trackerReady = !rs.error && !rg.error;
    const sessions = rs.error ? [] : ((rs.data ?? []) as ReadingSession[]);
    const goals = rg.error ? [] : ((rg.data ?? []) as ReadingGoal[]);
    // Before migration 0011 there's no rooms table: everything is in the first room.
    const rooms = r.error ? [] : ((r.data ?? []) as Room[]);
    let profile = check(p) as Profile | null;
    let shelves = check(s) as Shelf[];
    const books = check(b) as Book[];
    const decor = check(d) as Decor[];
    // The signup trigger normally creates these; this covers accounts made before the trigger existed.
    if (!profile) {
      profile = check(await sb.from("profiles").insert({ id: user.id }).select().single()) as Profile;
    }
    if (shelves.length === 0) {
      shelves = check(
        await sb.from("shelves").insert(DEFAULT_SHELVES.map((s) => ({ ...s, user_id: user.id }))).select(),
      ) as Shelf[];
    }
    return { profile, shelves, books, decor, rooms, sessions, goals, trackerReady, smartShelves, smartReady, collection, collectionReady };
  },
  async insertBook(userId, draft, position) {
    return check(await getSupabase().from("books").insert({ ...withoutEmptyPage(draft), user_id: userId, position }).select().single()) as Book;
  },
  async insertBooks(userId, books) {
    const sb = getSupabase();
    // Every row carries the same columns: tags only when some book has them (so a database
    // without the tags column still takes imports without any).
    const anyTags = books.some((b) => b.tags?.length);
    const out: Book[] = [];
    // Chunks keep each request small for big libraries.
    for (let i = 0; i < books.length; i += 100) {
      const chunk = books.slice(i, i + 100).map(({ tags, current_page, ...b }) => ({
        ...b,
        ...(current_page != null ? { current_page } : {}),
        ...(anyTags ? { tags: tags ?? [] } : {}),
        user_id: userId,
      }));
      out.push(...(check(await sb.from("books").insert(chunk).select()) as Book[]));
    }
    return out;
  },
  async updateBook(id, patch) {
    // A progress update ({current_page, pages}) may clear the page; full edits drop an empty one.
    const isProgress = Object.keys(patch).every((k) => k === "current_page" || k === "pages");
    return check(await getSupabase().from("books").update(isProgress ? patch : withoutEmptyPage(patch)).eq("id", id).select().single()) as Book;
  },
  async updatePositions(updates) {
    const sb = getSupabase();
    const results = await Promise.all(
      updates.map((u) =>
        sb.from(u.kind === "book" ? "books" : "decor").update({ shelf_id: u.shelf_id, position: u.position }).eq("id", u.id),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
  },
  async deleteBook(id) {
    check(await getSupabase().from("books").delete().eq("id", id));
  },
  async insertDecor(userId, decor) {
    return check(await getSupabase().from("decor").insert({ ...decor, user_id: userId }).select().single()) as Decor;
  },
  async deleteDecor(id) {
    check(await getSupabase().from("decor").delete().eq("id", id));
  },
  async insertShelf(userId, { room_id, ...shelf }) {
    // Shelves in the first room leave room_id out, so this works before migration 0011 too.
    return check(await getSupabase().from("shelves").insert({ ...shelf, ...(room_id ? { room_id } : {}), user_id: userId }).select().single()) as Shelf;
  },
  async insertRoom(userId, room) {
    const { data, error } = await getSupabase().from("rooms").insert({ ...room, user_id: userId }).select().single();
    if (error) throw new Error(/rooms|relation|schema cache/i.test(error.message) ? "Rooms need one Supabase step first (migration 0011)." : error.message);
    return data as Room;
  },
  async updateRoom(id, patch) {
    check(await getSupabase().from("rooms").update(patch).eq("id", id));
  },
  async deleteRoom(id) {
    check(await getSupabase().from("rooms").delete().eq("id", id));
  },
  async updateShelves(updates) {
    const sb = getSupabase();
    const results = await Promise.all(
      updates.map(({ id, ...patch }) => sb.from("shelves").update(patch).eq("id", id)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
  },
  async deleteShelf(id) {
    check(await getSupabase().from("shelves").delete().eq("id", id));
  },
  async insertSession(userId, draft) {
    const sb = getSupabase();
    const { data, error } = await sb.from("reading_sessions").insert({ ...draft, user_id: userId }).select().single();
    if (!error) return data as ReadingSession;
    // The same form saved twice (a double tap, a retry): hand back the first one.
    if (error.code === "23505" && draft.client_id) {
      const first = await sb.from("reading_sessions").select("*").eq("user_id", userId).eq("client_id", draft.client_id).maybeSingle();
      if (first.data) return first.data as ReadingSession;
    }
    throw new Error(/reading_sessions|relation|schema cache/i.test(error.message) ? "The reading tracker needs one Supabase step first (migration 0014)." : error.message);
  },
  async deleteSession(id) {
    check(await getSupabase().from("reading_sessions").delete().eq("id", id));
  },
  async insertCollectionRow(userId, kind, row) {
    // The table name is a union across kinds, so TypeScript can't check the payload here. The
    // store interface still types each caller; `as never` only hides the table-union check.
    const { data, error } = await getSupabase()
      .from(TABLE[kind])
      .insert({ ...row, user_id: userId } as never)
      .select()
      .single();
    if (error) throw new Error(collectionError(kind, error));
    return data as never;
  },
  async updateCollectionRow(kind, id, patch) {
    // Same reason as insertCollectionRow: the payload can't be checked against a union of tables.
    const { data, error } = await getSupabase()
      .from(TABLE[kind])
      .update(patch as never)
      .eq("id", id)
      .select()
      .single();
    if (error) throw new Error(collectionError(kind, error));
    return data as never;
  },
  async deleteCollectionRow(kind, id) {
    check(await getSupabase().from(TABLE[kind]).delete().eq("id", id));
  },
  async insertSmartShelf(userId, shelf) {
    const { data, error } = await getSupabase().from("smart_shelves").insert({ ...shelf, rules: cleanRules(shelf.rules), user_id: userId }).select().single();
    if (error) throw new Error(/smart_shelves|relation|schema cache/i.test(error.message) ? "Smart shelves need one Supabase step first (migration 0015)." : error.message);
    return { ...(data as SmartShelf), rules: cleanRules((data as SmartShelf).rules) };
  },
  async updateSmartShelf(id, patch) {
    const data = check(await getSupabase().from("smart_shelves").update({ name: patch.name, rules: cleanRules(patch.rules) }).eq("id", id).select().single()) as SmartShelf;
    return { ...data, rules: cleanRules(data.rules) };
  },
  async deleteSmartShelf(id) {
    check(await getSupabase().from("smart_shelves").delete().eq("id", id));
  },
  async upsertGoal(userId, goal) {
    const { data, error } = await getSupabase().from("reading_goals").upsert({ ...goal, user_id: userId }, { onConflict: "user_id,period,metric" }).select().single();
    if (error) throw new Error(/reading_goals|relation|schema cache/i.test(error.message) ? "Reading goals need one Supabase step first (migration 0014)." : error.message);
    return data as ReadingGoal;
  },
  async updateProfile(userId, patch) {
    return check(await getSupabase().from("profiles").update(patch).eq("id", userId).select().single()) as Profile;
  },
  async uploadCover(userId, blob) {
    const sb = getSupabase();
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from("covers").upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(error.message);
    return sb.storage.from("covers").getPublicUrl(path).data.publicUrl;
  },
  async getPublicShelf(slug) {
    const { data, error } = await getSupabase().rpc("get_public_shelf", { slug });
    if (error) throw new Error(error.message);
    return (data as PublicShelf | null) ?? null;
  },
  async signGuestbook(slug, note) {
    const { data, error } = await getSupabase().rpc("sign_guestbook", { slug, guest_name: note.name, note: note.message, with_heart: note.heart });
    if (error) throw new Error(error.message);
    return Boolean(data);
  },
  async listGuestbook(userId) {
    return check(await getSupabase().from("guestbook").select("*").eq("owner_id", userId).order("created_at", { ascending: false }).limit(300)) as GuestNote[];
  },
  async deleteGuestNote(id) {
    check(await getSupabase().from("guestbook").delete().eq("id", id));
  },
  async listPublicShelves(max = 12) {
    const { data, error } = await getSupabase().rpc("list_public_shelves", { max_count: max });
    if (error) return [];
    return (data ?? []) as PublicShelfCard[];
  },
};

/** Email a password-reset link that brings the reader back to the login page. */
export async function sendPasswordReset(email: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email, { redirectTo: siteUrl("/login/?reset=1") });
  if (error) throw new Error(error.message);
}

/** Set a new password for the signed-in (recovering) user. */
export async function setNewPassword(password: string) {
  const { error } = await getSupabase().auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

/** Whether a username is free (works before signing in). */
export async function isUsernameAvailable(name: string): Promise<boolean> {
  const { data, error } = await getSupabase().rpc("username_available", { name });
  if (error) throw new Error(error.message);
  return Boolean(data);
}

/** Set or change the signed-in reader's username (also used as their display name). */
export async function saveUsername(userId: string, username: string) {
  const { error } = await getSupabase().from("profiles").update({ username, display_name: username }).eq("id", userId);
  if (error) throw new Error(error.code === "23505" ? "That username is taken. Try another." : error.message);
         }
