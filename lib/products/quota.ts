
export interface ApiQuota {
  available: boolean;
  monthlyLimit: number;
  used: number;
  remaining: number;
  renewalDate: string | null;
  status: "normal" | "warning" | "restricted" | "blocked" | "unknown";
  allowSearch: boolean;
}

export function evaluateQuota(
  remaining: number
): Pick<ApiQuota, "status" | "allowSearch"> {
  if (!Number.isFinite(remaining) || remaining < 0) {
    return { status: "unknown", allowSearch: false };
  }

  if (remaining <= 5) {
    return { status: "blocked", allowSearch: false };
  }

  if (remaining <= 25) {
    return { status: "restricted", allowSearch: true };
  }

  if (remaining <= 50) {
    return { status: "warning", allowSearch: true };
  }

  return { status: "normal", allowSearch: true };
}

export async function getSerpApiQuota(
  apiKey: string
): Promise<ApiQuota> {
  const unavailable: ApiQuota = {
    available: false,
    monthlyLimit: 0,
    used: 0,
    remaining: 0,
    renewalDate: null,
    status: "unknown",
    allowSearch: false,
  };

  if (!apiKey) return unavailable;

  try {
    const params = new URLSearchParams({
      api_key: apiKey,
    });

    const response = await fetch(
      `https://serpapi.com/account.json?${params}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!response.ok) return unavailable;

    const data = (await response.json()) as {
      searches_per_month?: number;
      this_month_usage?: number;
      total_searches_left?: number;
      plan_renewal_date?: string | null;
      account_status?: string;
      error?: string;
    };

    if (
      data.error ||
      typeof data.total_searches_left !== "number" ||
      !Number.isFinite(data.total_searches_left) ||
      data.total_searches_left < 0 ||
      (data.account_status &&
        data.account_status.toLowerCase() !== "active")
    ) {
      return unavailable;
    }

    const remaining = data.total_searches_left;

    const { status, allowSearch } = evaluateQuota(remaining);

    return {
      available: true,
      monthlyLimit: data.searches_per_month ?? 0,
      used: data.this_month_usage ?? 0,
      remaining,
      renewalDate: data.plan_renewal_date ?? null,
      status,
      allowSearch,
    };
  } catch {
    return unavailable;
  }
}
