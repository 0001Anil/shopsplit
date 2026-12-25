import { NextResponse } from "next/server";
import {
  requireUser,
  isSameOrigin,
} from "../../../lib/auth/require-user";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers });
}

export async function GET(request: Request) {
  try {
    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        message: "Please log in."
      }, 401);
    }

    const requestedLimit = new URL(request.url).searchParams.get("limit");
    const limit = requestedLimit && /^[1-9][0-9]?$/.test(requestedLimit) ? Number(requestedLimit) : 100;
    const result = await auth.db.prepare(`
      SELECT id, query, search_count,
             created_at, last_searched_at
      FROM search_history
      WHERE user_id = ?
      ORDER BY last_searched_at DESC, id DESC
      LIMIT ?
    `).bind(auth.userId, limit).all();

    return reply({
      success: true,
      items: result.results
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to load search history."
    }, 500);
  }
}

export async function DELETE(request: Request) {
  try {
    if (!isSameOrigin(request)) {
      return reply({
        success: false,
        message: "Forbidden."
      }, 403);
    }

    const auth = await requireUser();

    if (!auth) {
      return reply({
        success: false,
        message: "Please log in."
      }, 401);
    }

    const params = new URL(request.url).searchParams;
    const ids = params.getAll("id");
    const scopes = params.getAll("scope");

    if (
      scopes.length === 1 &&
      scopes[0] === "all" &&
      ids.length === 0
    ) {
      await auth.db.prepare(`
        DELETE FROM search_history
        WHERE user_id = ?
      `).bind(auth.userId).run();

      return reply({
        success: true,
        message: "Search history cleared."
      });
    }

    if (
      scopes.length !== 0 ||
      ids.length !== 1 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ids[0])
    ) {
      return reply({
        success: false,
        message: "Invalid history item."
      }, 400);
    }

    await auth.db.prepare(`
      DELETE FROM search_history
      WHERE id = ? AND user_id = ?
    `).bind(ids[0], auth.userId).run();

    return reply({
      success: true,
      message: "Search history updated."
    });

  } catch {
    return reply({
      success: false,
      message: "Unable to update search history."
    }, 500);
  }
}
