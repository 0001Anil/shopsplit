import type { getCachedProducts } from "../products/cache";

import {
  DELIVERY_LIMITS,
  claimNextPriceAlert,
  recoverInterruptedDeliveries,
  expirePendingDeliveries
} from "./delivery-queue";

import { getEligibleDelivery } from "./delivery-eligibility";

import {
  beginDeliveryAttempt,
  completeDeliveryAttempt,
  cancelClaimedDelivery,
  deferClaimedDelivery
} from "./delivery-state";

import { buildPriceAlertEmail } from "./email-content";

import {
  reserveEmailQuota,
  clearExpiredEmailQuota
} from "./email-quota";

import {
  sendPriceAlertEmail,
  type EmailPayload
} from "./email-transport";

type Database = Parameters<typeof getCachedProducts>[0];

export type RecipientVerification =
  | "verified"
  | "rejected"
  | "unavailable";

export type DeliveryOptions = {
  enabled: boolean;
  apiKey: string;
  sender: string;

  verifyRecipient: (
    watchId: string,
    email: string
  ) => Promise<RecipientVerification>;

  fetcher?: typeof fetch;
};

export async function processPriceAlertDeliveries(
  db: Database,
  options: DeliveryOptions
) {
  const result = {
    enabled: options.enabled === true,
    recovered: 0,
    expired: 0,
    claimed: 0,
    accepted: 0,
    unsuccessful: 0,
    cancelled: 0,
    quotaBlocked: false,
    verificationUnavailable: false,
    stateConflicts: 0,
    errors: 0
  };

  if (
    options.enabled !== true ||
    !options.apiKey?.trim() ||
    !options.sender?.trim() ||
    typeof options.verifyRecipient !== "function"
  ) {
    return result;
  }

  result.recovered =
    await recoverInterruptedDeliveries(db);

  result.expired =
    await expirePendingDeliveries(db);

  await clearExpiredEmailQuota(db);

  for (
    let i = 0;
    i < DELIVERY_LIMITS.maxBatchSize;
    i++
  ) {
    const alert = await claimNextPriceAlert(db);

    if (!alert) break;

    result.claimed++;

    try {
      const delivery = await getEligibleDelivery(
        db,
        alert
      );

      if (!delivery) {
        if (await cancelClaimedDelivery(db, alert)) {
          result.cancelled++;
        } else {
          result.stateConflicts++;
        }

        continue;
      }

      const verification =
        await options.verifyRecipient(
          delivery.watch_id,
          delivery.email
        );

      if (verification === "rejected") {
        if (await cancelClaimedDelivery(db, alert)) {
          result.cancelled++;
        } else {
          result.stateConflicts++;
        }

        continue;
      }

      if (verification !== "verified") {
        result.verificationUnavailable = true;

        if (!(await deferClaimedDelivery(
          db,
          alert,
          "verification_unavailable"
        ))) {
          result.stateConflicts++;
        }
        break;
      }

      const expectedPayload = buildPriceAlertEmail(
        options.sender,
        delivery
      );

      let payload: EmailPayload = expectedPayload;

      if (alert.delivery_payload !== null) {
        if (
          alert.delivery_payload !==
          JSON.stringify(expectedPayload)
        ) {
          if (await cancelClaimedDelivery(db, alert)) {
            result.cancelled++;
          } else {
            result.stateConflicts++;
          }

          continue;
        }

        payload = JSON.parse(
          alert.delivery_payload
        ) as EmailPayload;
      }

      const quotaReserved =
        await reserveEmailQuota(db);

      if (!quotaReserved) {
        result.quotaBlocked = true;

        if (!(await deferClaimedDelivery(
          db,
          alert,
          "quota_blocked"
        ))) {
          result.stateConflicts++;
        }
        break;
      }

      const authorised =
        await beginDeliveryAttempt(
          db,
          alert,
          payload
        );

      if (!authorised) {
        if (await cancelClaimedDelivery(db, alert)) {
          result.cancelled++;
        } else {
          result.stateConflicts++;
        }

        continue;
      }

      const response = await sendPriceAlertEmail(
        options.apiKey,
        alert.id,
        payload,
        options.fetcher
      );

      const completed =
        await completeDeliveryAttempt(
          db,
          alert,
          response
        );

      if (!completed) {
        result.stateConflicts++;
        break;
      }

      if (response.success === true) {
        result.accepted++;
      } else {
        result.unsuccessful++;

        if (
          response.error === "email_http_429" ||
          response.error === "email_http_401" ||
          response.error === "email_http_403"
        ) {
          break;
        }
      }
    } catch {
      result.errors++;
      break;
    }
  }

  return result;
}