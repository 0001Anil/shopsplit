export type GiftcardEnv = {
  DB: D1Database;
  GIFT_CARD_MODE?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_GIFTCARD_WEBHOOK_SECRET?: string;
  XOXODAY_ACCESS_TOKEN?: string;
  XOXODAY_EGRESS?: Fetcher;
};

export function giftcardConfig(env: GiftcardEnv) {
  const mode = env.GIFT_CARD_MODE;
  if (mode !== "live" && mode !== "test") return null;
  const key = env.RAZORPAY_KEY_ID?.trim();
  const secret = env.RAZORPAY_KEY_SECRET?.trim();
  const token = env.XOXODAY_ACCESS_TOKEN?.trim();
  const webhookSecret = env.RAZORPAY_GIFTCARD_WEBHOOK_SECRET?.trim();
  if (!key?.startsWith(`rzp_${mode}_`) || !secret || !token || !webhookSecret ||
      (mode === "live" && !env.XOXODAY_EGRESS)) return null;
  return { mode, key, secret, token, webhookSecret, supplierEgress: env.XOXODAY_EGRESS } as const;
}

export function buyerMode(env: GiftcardEnv, host: string) {
  const config = giftcardConfig(env);
  if (!config || (config.mode === "test" && !["localhost", "127.0.0.1"].includes(host)) ||
      (config.mode === "live" && host !== "shopsplit.in")) return null;
  return config;
}

export type ProviderConfig = NonNullable<ReturnType<typeof giftcardConfig>>;

export type GiftcardPolicy = {
  id: number;
  sales_enabled: number;
  earn_per_100: number;
  redeem_paise: number;
  redeem_percent: number;
  hold_days: number;
  welcome_coins: number;
  referral_coins: number;
};

export async function getGiftcardPolicy(db: D1Database): Promise<GiftcardPolicy> {
  return await db.prepare(`
    SELECT id, sales_enabled, earn_per_100, redeem_paise, redeem_percent, hold_days, welcome_coins, referral_coins
    FROM giftcard_policy ORDER BY id DESC LIMIT 1
  `).first<GiftcardPolicy>() ?? {
    id: 0, sales_enabled: 0, earn_per_100: 0, redeem_paise: 25, redeem_percent: 0,
    hold_days: 7, welcome_coins: 0, referral_coins: 0,
  };
}

export function quoteGiftcard(facePaise: number, balance: number, useCoins: boolean, policy: GiftcardPolicy) {
  const cap = Math.min(facePaise - 100, Math.floor(facePaise * policy.redeem_percent / 100));
  const used = useCoins && policy.redeem_paise > 0
    ? Math.min(balance, Math.floor(cap / policy.redeem_paise)) : 0;
  const due = facePaise - used * policy.redeem_paise;
  return { used, due, earned: Math.floor(due * policy.earn_per_100 / 10000) };
}
