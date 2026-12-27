// @ts-ignore OpenNext generates this module after Next.js builds.
import openNextWorker from "./.open-next/worker.js";

// @ts-ignore OpenNext generates these exports after Next.js builds.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

import {
  runScheduledPriceAlerts,
  type ScheduledDeliveryEnv
} from "./lib/price-tracking/scheduled-delivery";
import { refreshWatchedPrices, type SerperEnv } from "./lib/price-tracking/serper-refresh";
import { runGiftcardOrders } from "./lib/giftcards/scheduled";
import { syncCuelinks } from "./lib/affiliate/cuelinks";
import { refreshDeals, type DealsEnv } from "./lib/deals/scheduled";
import type { GiftcardEnv } from "./lib/giftcards/config";
import { publicRequest } from "./lib/public-requests";

export default {
  ...openNextWorker,

  fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext) {
    const response = publicRequest(request, env.DB, ctx, (caches as CacheStorage & { default: Cache }).default);
    return response ?? openNextWorker.fetch(request, env, ctx);
  },

  async scheduled(
    controller: { cron: string; scheduledTime: number },
    env: ScheduledDeliveryEnv & GiftcardEnv & SerperEnv & DealsEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<void> {

    if (controller.cron !== "*/5 * * * *") {
      return;
    }

    ctx.waitUntil(refreshWatchedPrices(env));
    ctx.waitUntil(refreshDeals(env, controller.scheduledTime));
    ctx.waitUntil(runScheduledPriceAlerts(env));
    ctx.waitUntil(runGiftcardOrders(env));
    ctx.waitUntil(syncCuelinks(env));
  }
};
