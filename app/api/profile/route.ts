import { NextResponse } from "next/server";
import { isSameOrigin, requireUser } from "../../../lib/auth/require-user";
import { readLimitedRequestBody, RequestBodyTooLargeError } from "../../../lib/products/request-body";
import { authHeaders } from "../../../lib/supabase/security";

type Profile = { id: string; name: string; email: string };

function reply(status: number, message: string) {
  return NextResponse.json({ success: false, message }, { status, headers: authHeaders });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return reply(403, "Invalid request origin.");

  try {
    const auth = await requireUser();
    if (!auth) return reply(401, "Please log in to continue.");

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readLimitedRequestBody(request, 2048));
    } catch (error) {
      return error instanceof RequestBodyTooLargeError
        ? reply(413, "Request is too large.")
        : reply(400, "Invalid request body.");
    }

    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const saveSearchHistory = body?.saveSearchHistory;
    if (name.length < 2 || name.length > 80 || /[\u0000-\u001F\u007F]/.test(name)) {
      return reply(400, "Name must contain 2 to 80 valid characters.");
    }
    if (saveSearchHistory !== undefined && typeof saveSearchHistory !== "boolean") {
      return reply(400, "Choose a valid search-history preference.");
    }

    const statements = [auth.db.prepare(`
      UPDATE users SET name = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND email_verified = 1
      RETURNING id, name, email
    `).bind(name, auth.userId)];

    if (saveSearchHistory !== undefined) {
      statements.push(auth.db.prepare(`
        INSERT INTO account_preferences (user_id, save_search_history)
        SELECT id, ? FROM users WHERE id = ? AND email_verified = 1
        ON CONFLICT(user_id) DO UPDATE SET save_search_history = excluded.save_search_history
      `).bind(Number(saveSearchHistory), auth.userId));
    }

    const [updated] = await auth.db.batch<Profile>(statements);
    const user = updated.results[0];
    if (!user) return reply(404, "Profile unavailable.");

    return NextResponse.json({
      success: true, message: "Profile settings saved.", user,
    }, { headers: authHeaders });
  } catch {
    return reply(500, "Unable to update profile. Please try again.");
  }
}
