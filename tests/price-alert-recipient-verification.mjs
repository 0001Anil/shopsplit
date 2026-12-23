import assert from "node:assert/strict";

import {
  createRecipientVerifier
} from "../lib/price-tracking/recipient-verification.ts";

const userId = "00000000-0000-4000-8000-000000000001";
const email = "customer@example.com";

const endpoint =
  "https://rhhxzfpzfqufmrujdedd.supabase.co";

let passed = 0;
let requests = 0;

const validRecord = {
  user_id: userId,
  email,
  email_verified: 1
};

const validUser = {
  id: userId,
  email,
  email_confirmed_at: "2026-12-01T10:00:00Z",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-01T10:00:00Z"
};

function database(record = validRecord) {
  return {
    prepare() {
      return {
        bind() {
          return {
            async first() {
              return record;
            }
          };
        }
      };
    }
  };
}

function mockFetch(body = validUser, status = 200) {
  return async () => {
    requests++;

    return new Response(
      JSON.stringify(body),
      {
        status,
        headers: {
          "Content-Type": "application/json",
          "X-Supabase-API-Version": "2024-01-01"
        }
      }
    );
  };
}

function verifier(
  record = validRecord,
  fetcher = mockFetch()
) {
  return createRecipientVerifier(
    database(record),
    endpoint,
    "mock-server-secret",
    fetcher
  );
}

async function test(name, operation) {
  requests = 0;

  await operation();

  console.log(`PASS ${++passed}: ${name}`);
}

await test("Current verified recipient accepted", async () => {
  const verify = verifier();

  assert.equal(
    await verify("watch-1", email),
    "verified"
  );

  assert.equal(requests, 1);
});

await test("Missing local watch rejected", async () => {
  const verify = verifier(null);

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );

  assert.equal(requests, 0);
});

await test("Unverified local email rejected", async () => {
  const verify = verifier({
    ...validRecord,
    email_verified: 0
  });

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );

  assert.equal(requests, 0);
});

await test("Local recipient mismatch rejected", async () => {
  const verify = verifier({
    ...validRecord,
    email: "other@example.com"
  });

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );

  assert.equal(requests, 0);
});

await test("Changed Supabase email rejected", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      email: "changed@example.com"
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );
});

await test("Unconfirmed Supabase email rejected", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      email_confirmed_at: null
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );
});

await test("Mismatched Supabase identity rejected", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      id: "00000000-0000-4000-8000-000000000002"
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );
});

await test("Deleted Supabase account rejected", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      code: "user_not_found",
      msg: "User not found"
    }, 404)
  );

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );
});

await test("Currently banned account rejected", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      banned_until: new Date(
        Date.now() + 3600000
      ).toISOString()
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "rejected"
  );
});

await test("Expired account ban permits verification", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      banned_until: new Date(
        Date.now() - 3600000
      ).toISOString()
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "verified"
  );
});

await test("Malformed ban timestamp fails closed", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      ...validUser,
      banned_until: "invalid-date"
    })
  );

  assert.equal(
    await verify("watch-1", email),
    "unavailable"
  );
});

await test("Authentication service failure defers delivery", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      msg: "Service unavailable"
    }, 503)
  );

  assert.equal(
    await verify("watch-1", email),
    "unavailable"
  );
});

await test("Invalid server credentials fail closed", async () => {
  const verify = verifier(
    validRecord,
    mockFetch({
      msg: "Unauthorized"
    }, 401)
  );

  assert.equal(
    await verify("watch-1", email),
    "unavailable"
  );
});

await test("Network failure fails closed", async () => {
  const verify = verifier(
    validRecord,
    async () => {
      throw new Error("Simulated network failure");
    }
  );

  assert.equal(
    await verify("watch-1", email),
    "unavailable"
  );
});

await test("Untrusted authentication endpoint rejected", async () => {
  assert.throws(() => {
    createRecipientVerifier(
      database(),
      "https://example.com",
      "mock-server-secret",
      mockFetch()
    );
  });

  assert.equal(requests, 0);
});

await test("Insecure authentication endpoint rejected", async () => {
  assert.throws(() => {
    createRecipientVerifier(
      database(),
      endpoint.replace("https:", "http:"),
      "mock-server-secret",
      mockFetch()
    );
  });
});

await test("Missing server secret rejected", async () => {
  assert.throws(() => {
    createRecipientVerifier(
      database(),
      endpoint,
      "",
      mockFetch()
    );
  });
});

await test("Authentication request uses expected endpoint", async () => {
  let captured;

  const verify = verifier(
    validRecord,
    async (url, init) => {
      captured = {
        url: String(url),
        headers: new Headers(init.headers),
        redirect: init.redirect
      };

      return mockFetch()(url, init);
    }
  );

  assert.equal(
    await verify("watch-1", email),
    "verified"
  );

  assert.equal(
    captured.url,
    `${endpoint}/auth/v1/admin/users/${userId}`
  );

  assert.equal(
    captured.headers.get("apikey"),
    "mock-server-secret"
  );

  assert.equal(captured.redirect, "error");
});

assert.equal(passed, 18);

console.log(
  `\nALL ${passed}/18 RECIPIENT VERIFICATION TESTS PASSED`
);