// @ts-ignore OpenNext generates this module after Next.js builds.
import openNextWorker from "./.open-next/worker.js";

// @ts-ignore OpenNext generates these exports after Next.js builds.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

import {
  runScheduledPriceAlerts,
  type ScheduledDeliveryEnv
} from "./lib/price-tracking/scheduled-delivery";
import { runGiftcardOrders } from "./lib/giftcards/scheduled";
import type { GiftcardEnv } from "./lib/giftcards/config";

export default {
  ...openNextWorker,

  async scheduled(
    controller: { cron: string; scheduledTime: number },
    env: ScheduledDeliveryEnv & GiftcardEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<void> {

    if (controller.cron !== "*/5 * * * *") {
      return;
    }

    ctx.waitUntil(runScheduledPriceAlerts(env));
    ctx.waitUntil(runGiftcardOrders(env));
  }
};
