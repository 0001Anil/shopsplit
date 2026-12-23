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