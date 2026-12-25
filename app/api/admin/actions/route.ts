import { NextResponse } from "next/server";
import { isSameOrigin, requireUser } from "../../../../lib/auth/require-user";
import { recordAdminChange, type AdminChange } from "../../../../lib/admin/controls";
import { readLimitedRequestBody, RequestBodyTooLargeError } from "../../../../lib/products/request-body";
import { authHeaders } from "../../../../lib/supabase/security";

function reply(status: number, message: string, changed = false) {
  return NextResponse.json({ success: status === 200, message, changed }, { status, headers: authHeaders });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return reply(403, "Invalid request origin.");

  try {
    const auth = await requireUser();
    if (!auth) return reply(401, "Log in to continue.");
    if (!auth.isAdmin) return reply(403, "Admin access required.");

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readLimitedRequestBody(request, 1024));
    } catch (error) {
      return error instanceof RequestBodyTooLargeError
        ? reply(413, "Request is too large.")
        : reply(400, "Invalid request body.");
    }

    const active = body?.active;
    if (typeof active !== "boolean") return reply(400, "Choose a valid change.");

    let change: AdminChange;
    if (body.kind === "account_suspended") {
      const targetUserId = body.targetUserId;
      if (typeof targetUserId !== "string" || !targetUserId || targetUserId.length > 80) {
        return reply(400, "Choose a valid account.");
      }
      if (auth.adminIds.includes(targetUserId)) return reply(403, "Administrator accounts are protected.");
      const target = await auth.db.prepare("SELECT id FROM users WHERE id = ?").bind(targetUserId).first();
      if (!target) return reply(404, "Account unavailable.");
      change = { kind: body.kind, targetUserId, active };
    } else if (body.kind === "live_shopping_paused" && body.targetUserId === null) {
      change = { kind: body.kind, targetUserId: null, active };
    } else {
      return reply(400, "Choose a valid change.");
    }

    const changed = await recordAdminChange(auth.db, auth.userId, change);
    return reply(200, changed ? "Change saved." : "This setting is already up to date.", changed);
  } catch {
    return reply(500, "Unable to save the change. Please try again.");
  }
}
