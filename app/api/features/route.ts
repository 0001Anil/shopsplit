import { NextResponse } from "next/server";
import { priceTrackingAvailable } from "../../../lib/price-tracking/server-config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      priceTracking: await priceTrackingAvailable()
    },
    {
      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}