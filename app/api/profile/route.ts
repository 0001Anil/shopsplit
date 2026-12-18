import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { syncUser } from "../../../lib/supabase/sync-user";

const headers = {
  "Cache-Control": "private, no-store",
  "Vary": "Cookie",
};

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");

    if (origin !== new URL(request.url).origin) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid origin.",
        },
        { status: 403, headers }
      );
    }

    const supabase = await createClient();

    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user?.email_confirmed_at) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in to continue.",
        },
        { status: 401, headers }
      );
    }

    const rawBody: unknown = await request.json().catch(() => null);

    const body =
      rawBody !== null &&
      typeof rawBody === "object" &&
      !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    if (
      name.length < 2 ||
      name.length > 80 ||
      /[\u0000-\u001F\u007F]/.test(name)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Name must contain 2 to 80 valid characters.",
        },
        { status: 400, headers }
      );
    }

    await syncUser(data.user);

    const { env } = await getCloudflareContext({
      async: true,
    });

    const user = await env.DB.prepare(`
      UPDATE users
      SET name = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND email_verified = 1
      RETURNING id, name, email
    `)
      .bind(name, data.user.id)
      .first<{
        id: string;
        name: string;
        email: string;
      }>();

    if (!user) {
      throw new Error("Profile update failed.");
    }

    return NextResponse.json(
      {
        success: true,
        message: "Profile updated successfully!",
        user,
      },
      { headers }
    );

  } catch {
    console.error("ShopSplit profile update failed.");

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update profile. Please try again.",
      },
      { status: 500, headers }
    );
  }
}
