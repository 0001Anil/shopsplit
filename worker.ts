// @ts-ignore OpenNext generates this module after Next.js builds.
import openNextWorker from "./.open-next/worker.js";

// @ts-ignore OpenNext generates these exports after Next.js builds.
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

import {
  runScheduledPriceAlerts,
  type ScheduledDeliveryEnv
} from "./lib/price-tracking/scheduled-delivery";

export default {
  ...openNextWorker,

  async scheduled(
    controller: { cron: string; scheduledTime: number },
    env: ScheduledDeliveryEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<void> {

    if (controller.cron !== "*/5 * * * *") {
      return;
    }

    ctx.waitUntil(runScheduledPriceAlerts(env));
  }
};