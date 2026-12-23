import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/auth/require-user";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie"
};

export async function GET() {
  try {
    const auth = await requireUser();

    if (!auth) {
      return NextResponse.json(
        { success: false, message: "Login required." },
        { status: 401, headers }
      );
    }

    const [profile, wishlist, history] = await Promise.all([
      auth.db.prepare(`
        SELECT id, name, email, email_verified
        FROM users
        WHERE id = ?
        AND email_verified = 1
      `).bind(auth.userId).first<{
        id: string;
        name: string;
        email: string;
        email_verified: number;
      }>(),

      auth.db.prepare(`
        SELECT COUNT(*) AS total
        FROM wishlists
        WHERE user_id = ?
      `).bind(auth.userId).first<{
        total: number;
      }>(),

      auth.db.prepare(`
        SELECT
          COUNT(*) AS unique_searches,
          COALESCE(SUM(search_count), 0) AS total_searches
        FROM search_history
        WHERE user_id = ?
      `).bind(auth.userId).first<{
        unique_searches: number;
        total_searches: number;
      }>()
    ]);

    if (!profile) {
      return NextResponse.json(
        { success: false, message: "Profile unavailable." },
        { status: 404, headers }
      );
    }

    return NextResponse.json(
      {
        success: true,
        user: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          emailVerified: profile.email_verified === 1
        },
        statistics: {
          wishlistCount: wishlist?.total ?? 0,
          uniqueSearches: history?.unique_searches ?? 0,
          totalSearches: history?.total_searches ?? 0
        },
        rewards: {
          enabled: false,
          status: "coming_soon"
        }
      },
      { status: 200, headers }
    );

  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Unable to load dashboard."
      },
      { status: 500, headers }
    );
  }
}