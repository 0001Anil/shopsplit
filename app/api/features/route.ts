import { NextResponse } from "next/server";
import { priceTrackingAvailable, priceHistoryAvailable, priceAlertsAvailable } from "../../../lib/price-tracking/server-config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      priceTracking: await priceTrackingAvailable(),
      priceHistory: await priceHistoryAvailable(),
      priceAlerts: await priceAlertsAvailable()
    },
    {
      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}