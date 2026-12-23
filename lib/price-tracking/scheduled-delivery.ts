import { isPriceTrackingEnabled } from "./feature-config";
import type { getCachedProducts } from "../products/cache";

import { recoverPriceAlerts } from "./recovery";
import { createRecipientVerifier } from "./recipient-verification";
import { processPriceAlertDeliveries } from "./delivery-orchestrator";

type Database = Parameters<typeof getCachedProducts>[0];

export type ScheduledDeliveryEnv = {
  DB: Database;
  PRICE_TRACKING_ENABLED?: string;
  PRICE_HISTORY_ENABLED?: string;
  PRICE_ALERT_EMAIL_ENABLED?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVER_SECRET?: string;
};

export async function runScheduledPriceAlerts(
  env: ScheduledDeliveryEnv
): Promise<void> {

  if (
    !isPriceTrackingEnabled(env.PRICE_TRACKING_ENABLED) ||
    !isPriceTrackingEnabled(env.PRICE_HISTORY_ENABLED) ||
    env.PRICE_ALERT_EMAIL_ENABLED !== "true"
  ) {
    return;
  }

  if (
    !env.DB ||
    !env.RESEND_API_KEY?.trim() ||
    !env.RESEND_FROM_EMAIL?.trim() ||
    !env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    !env.SUPABASE_SERVER_SECRET?.trim()
  ) {
    console.warn(
      "Price alert delivery configuration incomplete."
    );

    return;
  }

  try {
    const verifyRecipient = createRecipientVerifier(
      env.DB,
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SERVER_SECRET
    );

    const recovery = await recoverPriceAlerts(env.DB);

    const delivery = await processPriceAlertDeliveries(
      env.DB,
      {
        enabled: true,
        apiKey: env.RESEND_API_KEY,
        sender: env.RESEND_FROM_EMAIL,
        verifyRecipient
      }
    );

    console.log(
      "Scheduled price alert processing",
      JSON.stringify({ recovery, delivery })
    );

  } catch {
    console.error(
      "Scheduled price alert processing failed."
    );
  }
}