import assert from "node:assert/strict";
import { sendPriceAlertEmail } from "../lib/price-tracking/email-transport.ts";

const key = "mock-test-key";
const alertId = "test-alert-001";

const payload = {
  from: "ShopSplit <alerts@example.com>",
  to: ["customer@example.com"],
  subject: "Your target price has been reached",
  text: "Your tracked product is now available at Rs. 999."
};

let passed = 0;

async function test(name, operation) {
  await operation();
  console.log(`PASS ${++passed}: ${name}`);
}

function mockResponse(status, body = {}, headers = {}) {
  return async () => new Response(
    JSON.stringify(body),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        ...headers
      }
    }
  );
}

await test("Successful email submission", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    mockResponse(200, { id: "mock-message-001" })
  );

  assert.equal(result.success, true);
  assert.equal(result.messageId, "mock-message-001");
});

await test("Correct endpoint and request configuration", async () => {
  await sendPriceAlertEmail(
    key, alertId, payload,
    async (url, options) => {
      assert.equal(url, "https://api.resend.com/emails");
      assert.equal(options.method, "POST");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, `Bearer ${key}`);
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.ok(options.signal instanceof AbortSignal);
      assert.deepEqual(JSON.parse(options.body), payload);

      return new Response(
        JSON.stringify({ id: "mock-message" }),
        { status: 200 }
      );
    }
  );
});

await test("Stable idempotency key across retries", async () => {
  const keys = [];

  const fetcher = async (_, options) => {
    keys.push(options.headers["Idempotency-Key"]);

    return new Response(
      JSON.stringify({ id: "mock-message" }),
      { status: 200 }
    );
  };

  await sendPriceAlertEmail(key, alertId, payload, fetcher);
  await sendPriceAlertEmail(key, alertId, payload, fetcher);

  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  assert.equal(keys[0], `shopsplit-price-alert-${alertId}`);
});

for (const status of [400, 401, 403, 422]) {
  await test(`HTTP ${status} permanent failure`, async () => {
    const result = await sendPriceAlertEmail(
      key, alertId, payload,
      mockResponse(status)
    );

    assert.equal(result.success, false);
    assert.equal(result.retryable, false);
    assert.equal(result.error, `email_http_${status}`);
  });
}

for (const status of [408, 429, 500, 502, 503]) {
  await test(`HTTP ${status} retryable failure`, async () => {
    const result = await sendPriceAlertEmail(
      key, alertId, payload,
      mockResponse(status)
    );

    assert.equal(result.success, false);
    assert.equal(result.retryable, true);
  });
}

await test("Retry-After seconds respected", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    mockResponse(429, {}, { "Retry-After": "60" })
  );

  assert.equal(result.retryAfterMs, 60000);
});

await test("Retry-After HTTP date respected", async () => {
  const date = new Date(Date.now() + 60000).toUTCString();

  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    mockResponse(429, {}, { "Retry-After": date })
  );

  assert.ok(result.retryAfterMs >= 58000);
  assert.ok(result.retryAfterMs <= 60000);
});

await test("Invalid Retry-After handled safely", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    mockResponse(429, {}, { "Retry-After": "invalid" })
  );

  assert.equal(result.retryAfterMs, undefined);
});

await test("Network failure is retryable and sanitised", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    async () => {
      throw new Error("Sensitive internal error");
    }
  );

  assert.equal(result.success, false);
  assert.equal(result.retryable, true);
  assert.equal(result.error, "email_transport_failure");
});

await test("Missing provider message ID", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    mockResponse(200, {})
  );

  assert.equal(result.success, false);
  assert.equal(result.retryable, true);
  assert.equal(result.error, "invalid_provider_response");
});

await test("Malformed provider response", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId, payload,
    async () => new Response("invalid JSON", { status: 200 })
  );

  assert.equal(result.success, false);
  assert.equal(result.retryable, true);
});

let unexpectedRequests = 0;

const forbiddenFetch = async () => {
  unexpectedRequests++;
  throw new Error("Unexpected network request");
};

await test("Missing API key rejected", async () => {
  const result = await sendPriceAlertEmail(
    "", alertId, payload, forbiddenFetch
  );

  assert.equal(result.error, "email_not_configured");
  assert.equal(result.retryable, false);
});

await test("Invalid alert ID rejected", async () => {
  const result = await sendPriceAlertEmail(
    key, "invalid alert id", payload, forbiddenFetch
  );

  assert.equal(result.error, "invalid_alert_id");
});

await test("Invalid recipient rejected", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId,
    { ...payload, to: ["invalid-email"] },
    forbiddenFetch
  );

  assert.equal(result.error, "invalid_email_payload");
});

await test("Multiple recipients rejected", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId,
    { ...payload, to: ["a@example.com", "b@example.com"] },
    forbiddenFetch
  );

  assert.equal(result.error, "invalid_email_payload");
});

await test("Subject header injection rejected", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId,
    { ...payload, subject: "Test\r\nBcc: other@example.com" },
    forbiddenFetch
  );

  assert.equal(result.error, "invalid_email_payload");
});

await test("Empty email content rejected", async () => {
  const result = await sendPriceAlertEmail(
    key, alertId,
    { ...payload, text: "" },
    forbiddenFetch
  );

  assert.equal(result.error, "invalid_email_payload");
});

await test("Invalid requests never reach transport", async () => {
  assert.equal(unexpectedRequests, 0);
});

console.log(`\nALL ${passed}/25 EMAIL TRANSPORT TESTS PASSED`);