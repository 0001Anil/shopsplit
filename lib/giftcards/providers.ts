import type { ProviderConfig } from "./config";

type Id = string | number;

export type PaymentLink = {
  id: string;
  reference_id: string;
  status: string;
  currency: string;
  amount: number;
  amount_paid: number;
  short_url: string;
  order_id: string;
  payments?: { payment_id: string; status: string; amount: number }[];
};

export type Payment = {
  id: string;
  order_id: string;
  currency: string;
  amount: number;
  amount_refunded: number;
  status: string;
  captured: boolean;
};

export class ProviderError extends Error {
  readonly status: number;

  constructor(provider: string, status: number) {
    super(`${provider} request failed (${status})`);
    this.status = status;
  }
}

export function createProviders(config: ProviderConfig, fetcher: typeof fetch = fetch) {
  async function razor<T>(path: string, body?: object): Promise<T> {
    const response = await fetcher(`https://api.razorpay.com/v1/${path}`, {
      method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Basic ${btoa(`${config.key}:${config.secret}`)}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new ProviderError("Razorpay", response.status);
    return response.json() as Promise<T>;
  }

  async function xoxo(method: "placeOrder" | "getOrderDetails", data: object) {
    const host = config.mode === "test" ? "stagingstores.xoxoday.com" : "accounts.xoxoday.com";
    const request = new Request(`https://${host}/chef/v1/oauth/api`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(120000),
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: `plumProAPI.mutation.${method}`, tag: "plumProAPI", variables: { data } }),
    });
    const response = config.supplierEgress
      ? await config.supplierEgress.fetch(request) : await fetcher(request);
    if (!response.ok) throw new ProviderError("Xoxoday", response.status);
    const payload = await response.json() as { data?: Record<string, {
      status: number;
      data?: {
        orderId?: Id;
        deliveryStatus?: string;
        orderStatus?: string;
        voucherDetails?: { productId: Id; denomination: Id; currencyCode: string }[];
      };
    }> };
    const result = payload.data?.[method];
    if (result?.status !== 1 || !result.data?.orderId) throw new ProviderError("Xoxoday", 502);
    // Only retain the reference and status. The supplier delivers voucher details by email.
    return {
      id: String(result.data.orderId),
      status: result.data.deliveryStatus?.toLowerCase() ?? result.data.orderStatus?.toLowerCase(),
      items: result.data.voucherDetails?.map(item => ({
        productId: Number(item.productId), denomination: Number(item.denomination), currency: item.currencyCode,
      })) ?? [],
    };
  }

  return {
    async findLink(id: string) {
      const data = await razor<{ payment_links: PaymentLink[] }>(`payment_links?reference_id=${encodeURIComponent(id)}`);
      if (!Array.isArray(data.payment_links)) throw new ProviderError("Razorpay", 502);
      return data.payment_links.find(link => link.reference_id === id) ?? null;
    },
    createLink(id: string, amount: number, expires: number, callback: string) {
      return razor<PaymentLink>("payment_links", {
        amount, currency: "INR", accept_partial: false, expire_by: expires, reference_id: id,
        description: "ShopSplit digital gift card", notify: { sms: false, email: false },
        reminder_enable: false, callback_url: callback, callback_method: "get",
      });
    },
    getLink: (id: string) => razor<PaymentLink>(`payment_links/${encodeURIComponent(id)}`),
    getPayment: (id: string) => razor<Payment>(`payments/${encodeURIComponent(id)}`),
    issue(id: string, supplierId: number, facePaise: number, email: string) {
      return xoxo("placeOrder", {
        poNumber: id, productId: supplierId, denomination: facePaise / 100,
        quantity: 1, email, notifyReceiverEmail: 1, notifyAdminEmail: 0, tag: "ShopSplit",
      });
    },
    lookupIssued: (id: string) => xoxo("getOrderDetails", { poNumber: id, orderId: 0, sendMailToReceiver: 0 }),
  };
}

export function isRazorpayCheckout(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["rzp.io", "razorpay.com", "pay.razorpay.com"].includes(url.hostname);
  } catch {
    return false;
  }
}
