export type EmailPayload = {
  from: string;
  to: string[];
  subject: string;
  text: string;
};

export type EmailDeliveryResult =
  | {
      success: true;
      messageId: string;
    }
  | {
      success: false;
      retryable: boolean;
      error: string;
      retryAfterMs?: number;
    };

function getRetryDelay(response: Response): number | undefined {
  const value = response.headers.get("Retry-After");

  if (!value) return undefined;

  const seconds = Number(value);

  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value) - Date.now();

  if (!Number.isFinite(delay) || delay < 0) {
    return undefined;
  }

  return Math.max(1000, delay);
}

export async function sendPriceAlertEmail(
  apiKey: string,
  alertId: string,
  payload: EmailPayload,
  fetcher: typeof fetch = fetch
): Promise<EmailDeliveryResult> {

  if (
    typeof apiKey !== "string" ||
    !apiKey.trim()
  ) {
    return {
      success: false,
      retryable: false,
      error: "email_not_configured"
    };
  }

  if (
    typeof alertId !== "string" ||
    !/^[a-zA-Z0-9-]{1,100}$/.test(alertId)
  ) {
    return {
      success: false,
      retryable: false,
      error: "invalid_alert_id"
    };
  }

  if (
    !payload ||
    typeof payload.from !== "string" ||
    !payload.from.trim() ||
    !Array.isArray(payload.to) ||
    payload.to.length !== 1 ||
    typeof payload.to[0] !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.to[0]) ||
    typeof payload.subject !== "string" ||
    !payload.subject.trim() ||
    /[\r\n]/.test(payload.subject) ||
    typeof payload.text !== "string" ||
    !payload.text.trim()
  ) {
    return {
      success: false,
      retryable: false,
      error: "invalid_email_payload"
    };
  }

  try {
    const response = await fetcher(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `shopsplit-price-alert-${alertId}`
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
        redirect: "error"
      }
    );

    if (!response.ok) {
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      return {
        success: false,
        retryable,
        error: `email_http_${response.status}`,
        retryAfterMs: retryable
          ? getRetryDelay(response)
          : undefined
      };
    }

    const raw: unknown = await response.json();

    if (
      !raw ||
      typeof raw !== "object" ||
      !("id" in raw) ||
      typeof raw.id !== "string" ||
      !raw.id.trim()
    ) {
      return {
        success: false,
        retryable: true,
        error: "invalid_provider_response"
      };
    }

    return {
      success: true,
      messageId: raw.id
    };

  } catch {
    return {
      success: false,
      retryable: true,
      error: "email_transport_failure"
    };
  }
}