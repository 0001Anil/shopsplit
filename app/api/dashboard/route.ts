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

    const statistics = await auth.db.prepare(`
      SELECT (SELECT COUNT(*) FROM wishlists WHERE user_id = ?1) AS wishlistCount,
             COUNT(*) AS uniqueSearches,
             COALESCE(SUM(search_count), 0) AS totalSearches
      FROM search_history WHERE user_id = ?1
    `).bind(auth.userId).first<{ wishlistCount: number; uniqueSearches: number; totalSearches: number }>();

    return NextResponse.json(
      {
        success: true,
        user: { ...auth.profile, emailVerified: true },
        statistics: statistics ?? { wishlistCount: 0, uniqueSearches: 0, totalSearches: 0 },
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
