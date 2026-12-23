import type { getCachedProducts } from "../products/cache";

type Database = Parameters<typeof getCachedProducts>[0];

export const EMAIL_QUOTA_LIMITS = {
  daily: 20,
  monthly: 500
} as const;

export async function reserveEmailQuota(
  db: Database
): Promise<boolean> {

  const now = new Date();
  const iso = now.toISOString();

  const dayKey = `price-alert:day:${iso.slice(0, 10)}`;
  const monthKey = `price-alert:month:${iso.slice(0, 7)}`;

  const dayExpiry = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );

  const monthExpiry = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth() + 1,
    1
  );

  const results = await db.batch([
    db.prepare(`
      INSERT INTO email_delivery_quota (
        period_key, attempts, expires_at
      )
      VALUES (?, 0, ?)
      ON CONFLICT(period_key) DO NOTHING
    `).bind(dayKey, dayExpiry),

    db.prepare(`
      INSERT INTO email_delivery_quota (
        period_key, attempts, expires_at
      )
      VALUES (?, 0, ?)
      ON CONFLICT(period_key) DO NOTHING
    `).bind(monthKey, monthExpiry),

    db.prepare(`
      WITH eligible AS MATERIALIZED (
        SELECT COUNT(*) AS total
        FROM email_delivery_quota
        WHERE (period_key = ? AND attempts < ?)
           OR (period_key = ? AND attempts < ?)
      )
      UPDATE email_delivery_quota
      SET attempts = attempts + 1
      WHERE period_key IN (?, ?)
        AND (SELECT total FROM eligible) = 2
    `).bind(
      dayKey,
      EMAIL_QUOTA_LIMITS.daily,
      monthKey,
      EMAIL_QUOTA_LIMITS.monthly,
      dayKey,
      monthKey
    )
  ]);

  return (results[2].meta.changes ?? 0) === 2;
}

export async function clearExpiredEmailQuota(
  db: Database
): Promise<number> {

  const result = await db.prepare(`
    DELETE FROM email_delivery_quota
    WHERE expires_at <= ?
  `).bind(Date.now()).run();

  return result.meta.changes ?? 0;
}