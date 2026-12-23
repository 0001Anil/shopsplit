import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isPriceTrackingEnabled } from "./feature-config";

export async function priceTrackingAvailable(): Promise<boolean> {
  try {
    const { env } = await getCloudflareContext({ async: true });

    const config = env as unknown as {
      PRICE_TRACKING_ENABLED?: string;
    };



    return isPriceTrackingEnabled(config.PRICE_TRACKING_ENABLED);
  } catch {
    return false;
  }
}

export async function priceHistoryAvailable(): Promise<boolean> {
  try {
    const { env } = await getCloudflareContext({ async: true });

    const config = env as unknown as {
      PRICE_TRACKING_ENABLED?: string;
      PRICE_HISTORY_ENABLED?: string;
    };

    return (
      isPriceTrackingEnabled(config.PRICE_TRACKING_ENABLED) &&
      isPriceTrackingEnabled(config.PRICE_HISTORY_ENABLED)
    );
  } catch {
    return false;
  }
}


export async function priceAlertsAvailable(): Promise<boolean> {
  try {
    const { env } = await getCloudflareContext({ async: true });

    const config = env as unknown as {
      PRICE_TRACKING_ENABLED?: string;
      PRICE_HISTORY_ENABLED?: string;
      PRICE_ALERT_EMAIL_ENABLED?: string;
      RESEND_API_KEY?: string;
      RESEND_FROM_EMAIL?: string;
      NEXT_PUBLIC_SUPABASE_URL?: string;
      SUPABASE_SERVER_SECRET?: string;
    };

    return (
      isPriceTrackingEnabled(config.PRICE_TRACKING_ENABLED) &&
      isPriceTrackingEnabled(config.PRICE_HISTORY_ENABLED) &&
      isPriceTrackingEnabled(config.PRICE_ALERT_EMAIL_ENABLED) &&
      Boolean(
        config.RESEND_API_KEY?.trim() &&
        config.RESEND_FROM_EMAIL?.trim() &&
        config.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
        config.SUPABASE_SERVER_SECRET?.trim()
      )
    );
  } catch {
    return false;
  }
}
