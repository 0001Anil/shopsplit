import {
  recordPriceObservations
} from "../../lib/price-tracking/observations";

import {
  processPriceAlertDeliveries,
  type RecipientVerification
} from "../../lib/price-tracking/delivery-orchestrator";

export default {
  async fetch(
    request: Request,
    env: { DB: D1Database }
  ) {
    try {
      const url = new URL(request.url);

      if (
        url.hostname !== "127.0.0.1" &&
        url.hostname !== "localhost"
      ) {
        return new Response("Forbidden", {
          status: 403
        });
      }

      if (request.method !== "POST") {
        return new Response("Method not allowed", {
          status: 405
        });
      }

      if (url.pathname === "/delivery-test") {
        const body = await request.json() as {
          enabled?: boolean;
          providerStatus?: number;
          verification?: RecipientVerification;
        };

        const providerStatus =
          body.providerStatus ?? 200;

        const verification =
          body.verification ?? "verified";

        if (
          ![200, 401, 403, 429, 503]
            .includes(providerStatus) ||
          !["verified", "rejected", "unavailable"]
            .includes(verification)
        ) {
          return Response.json(
            { error: "Invalid test options" },
            { status: 400 }
          );
        }

        let submissions = 0;

        const mockFetch: typeof fetch =
          async () => {

            submissions++;

            return new Response(
              JSON.stringify(
                providerStatus === 200
                  ? { id: crypto.randomUUID() }
                  : { message: "Simulated failure" }
              ),
              {
                status: providerStatus,
                headers: {
                  "Content-Type": "application/json"
                }
              }
            );
          };

        const result =
          await processPriceAlertDeliveries(
            env.DB,
            {
              enabled: body.enabled === true,
              apiKey: "mock-api-key",
              sender: "ShopSplit <alerts@example.com>",
              verifyRecipient: async () => verification,
              fetcher: mockFetch
            }
          );

        return Response.json({
          ...result,
          simulatedSubmissions: submissions
        });
      }

      if (url.pathname !== "/") {
        return new Response("Not found", {
          status: 404
        });
      }

      const body = await request.json() as {
        products: Parameters<
          typeof recordPriceObservations
        >[1];
        observedAt: number;
      };

      const result = await recordPriceObservations(
        env.DB,
        body.products,
        body.observedAt
      );

      return Response.json(result);

    } catch {
      return Response.json(
        { error: "Isolated runtime test failed" },
        { status: 500 }
      );
    }
  }
};