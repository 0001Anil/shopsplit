import { checkRateLimit } from "../products/search-rate-limit";
import { requireUser } from "../auth/require-user";

export async function recordSearch(query: string): Promise<void> {
  if (typeof query !== "string") return;

  const cleaned = query.trim().replace(/\s+/g, " ");

  if (
    cleaned.length < 2 ||
    cleaned.length > 150 ||
    /[\x00-\x1F\x7F]/.test(cleaned)
  ) {
    return;
  }

  const normalized = cleaned.toLowerCase();

  const auth = await requireUser();

  if (!auth) return;

  const limit = await checkRateLimit(
    auth.db,
    `history:record:${auth.userId}`,
    20,
    60000
  );

  if (!limit.allowed) return;

  const now = Date.now();

  await auth.db.batch([
    auth.db.prepare(`
      INSERT INTO search_history (
        id,
        user_id,
        query,
        normalized_query,
        search_count,
        created_at,
        last_searched_at
      )
      SELECT ?, ?, ?, ?, 1, ?, ?
      WHERE COALESCE((
        SELECT save_search_history FROM account_preferences WHERE user_id = ?
      ), 1) = 1
      ON CONFLICT(user_id, normalized_query)
      DO UPDATE SET
        query = excluded.query,
        search_count = search_history.search_count + 1,
        last_searched_at = excluded.last_searched_at
    `).bind(
      crypto.randomUUID(),
      auth.userId,
      cleaned,
      normalized,
      now,
      now,
      auth.userId
    ),

    auth.db.prepare(`
      DELETE FROM search_history
      WHERE user_id = ?
      AND id NOT IN (
        SELECT id
        FROM search_history
        WHERE user_id = ?
        ORDER BY last_searched_at DESC, id DESC
        LIMIT 100
      )
    `).bind(auth.userId, auth.userId)
  ]);
}
