import type { Bindings } from "./igp";

export const saleSQL = `
  INSERT INTO igp_sales(ref,user_id,points,pending,version)
  SELECT ?,c.user_id,CAST(? * c.rate / 10000 AS INTEGER),CAST(? * c.rate / 10000 AS INTEGER),?
  FROM igp_clicks c JOIN wallets w ON w.user_id=c.user_id
  WHERE c.id=? AND c.campaign=?
  ON CONFLICT(ref) DO UPDATE SET points=excluded.points,pending=excluded.pending,version=excluded.version
  WHERE excluded.version>igp_sales.version AND excluded.user_id=igp_sales.user_id`;

export function sale(row: Record<string, unknown>, campaign: number, channel: number) {
  if (row.channel_id !== channel || row.campaign_id !== campaign || typeof row.sub_id !== "string" ||
      !/^[a-f0-9]{32}$/.test(row.sub_id)) return null;
  const version = Date.parse(String(row.updated_at));
  if (!Number.isSafeInteger(row.id) || !Number.isFinite(version)) throw Error("Invalid Cuelinks transaction");
  let paise = 0;
  const pending = row.status === "pending";
  if (pending || ["validated","payable","invoice_raised","paid"].includes(String(row.status))) {
    if (row.user_commission === null) return null;
    if (row.currency !== "INR" || typeof row.user_commission !== "string" ||
        !/^\d{1,8}\.\d{2}$/.test(row.user_commission)) throw Error("Check Cuelinks commission");
    paise = Number(row.user_commission.replace(".", ""));
  } else if (row.status !== "rejected") {
    throw Error("Unknown Cuelinks status");
  }
  return [`cuelinks:${campaign}:${row.id}`, pending ? 0 : paise, pending ? paise : 0, version, row.sub_id, campaign];
}

export async function syncCuelinks(env: Bindings & { DB: D1Database }) {
  if (!env.CUELINKS_API_KEY || !/^[1-9]\d{0,9}$/.test(env.IGP_CAMPAIGN_ID ?? "") ||
      !/^[1-9]\d{0,9}$/.test(env.IGP_CHANNEL_ID ?? "")) return;
  const campaign = Number(env.IGP_CAMPAIGN_ID);
  const now = Date.now();
  const since = await env.DB.prepare("SELECT since FROM igp_sync WHERE campaign=?")
    .bind(campaign).first<number>("since") ?? now - 7 * 86400000;
  for (let page = 1; page <= 20; page++) {
    const url = new URL("https://developers.cuelinks.com/pub_api/v3/transactions");
    url.search = new URLSearchParams({ campaign_id: String(campaign), page: String(page),
      per_page: "100", updated_since: new Date(since - 3600000).toISOString(), sort: "updated_at" }).toString();
    // Workers supports manual redirects. The non-2xx check below rejects them.
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10000),
      headers: { Authorization: "Token " + env.CUELINKS_API_KEY } });
    if (!response.ok) throw Error("Cuelinks HTTP " + response.status);
    const { data, meta } = await response.json() as {
      data: Record<string, unknown>[]; meta: { page: number; total_pages: number };
    };
    if (!Array.isArray(data) || meta?.page !== page || !Number.isInteger(meta.total_pages))
      throw Error("Invalid Cuelinks response");
    const queries = data.flatMap(row => {
      const args = sale(row, campaign, Number(env.IGP_CHANNEL_ID));
      return args ? [env.DB.prepare(saleSQL).bind(...args)] : [];
    });
    if (queries.length) await env.DB.batch(queries);
    if (page >= meta.total_pages) {
      await env.DB.prepare(`INSERT INTO igp_sync VALUES(?,?)
        ON CONFLICT(campaign) DO UPDATE SET since=max(since,excluded.since)`).bind(campaign, now).run();
      return;
    }
  }
  throw Error("Cuelinks sync exceeded page budget");
}
