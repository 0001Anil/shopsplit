import { getLiveShoppingPaused } from "../admin/controls";
import { indiaDay, dayMs } from "../products/catalog";
import { categories, tasks } from "./catalog";
import { selectOffers } from "./offers";
export type DealsEnv = {
  DB: D1Database;
  DATAFORSEO_LOGIN?: string;
  DATAFORSEO_PASSWORD?: string;
};
type Job = { category: string; task_id: string; attempts: number };
const endpoint = "https://api.dataforseo.com/v3/merchant/google/products/";
export async function refreshDeals(
  env: DealsEnv,
  now = Date.now(),
  request = fetch,
) {
  const {
    DB: db,
    DATAFORSEO_LOGIN: login,
    DATAFORSEO_PASSWORD: password,
  } = env;
  const day = indiaDay(now);
  if (!login || !password || (now + 19800000) % dayMs < 6 * 3600000) return;
  const jobs = await db
    .prepare(
      `SELECT category,task_id,attempts FROM daily_deal_jobs
       WHERE day=? AND status='pending' AND attempts<24
       UNION ALL
       SELECT '', '', 0 WHERE NOT EXISTS (SELECT 1 FROM daily_deal_jobs WHERE day=?)`,
    )
    .bind(day, day)
    .all<Job>();
  // Only a brand new day has the empty-category marker. A finished day
  // returns zero rows, even if a previous submission failed ambiguously.
  if (!jobs.results.length) return;
  const headers = {
    Authorization: "Basic " + btoa(login + ":" + password),
    "Content-Type": "application/json",
  };
  async function call(path: string, body?: string) {
    const response = await request(endpoint + path, {
      method: body ? "POST" : "GET",
      headers,
      body,
      redirect: "error",
      signal: AbortSignal.timeout(18000),
    });
    if (!response.ok) throw Error("DataForSEO HTTP " + response.status);
    const data = (await response.json()) as {
      status_code: number;
      tasks?: {
        status_code: number;
        id: string;
        data?: { tag?: string };
        result?: { items: Parameters<typeof selectOffers>[1] }[];
      }[];
    };
    if (data.status_code !== 20000 || !Array.isArray(data.tasks))
      throw Error("DataForSEO status " + data.status_code);
    return data.tasks;
  }
  if (!jobs.results[0].category) {
    if (await getLiveShoppingPaused(db)) return;
    // Claim all categories atomically before sending a billable request.
    const claims = await db.batch(
      categories.map((c) =>
        db
          .prepare(
            "INSERT OR IGNORE INTO daily_deal_jobs(day,category,updated_at) VALUES(?,?,?)",
          )
          .bind(day, c.id, now),
      ),
    );
    if (!claims.every((r) => r.meta.changes === 1)) return;
    await db
      .prepare("DELETE FROM daily_deal_jobs WHERE day<?")
      .bind(day - 7)
      .run();
    const submitted = await call("task_post", JSON.stringify(tasks()));
    for (const task of submitted) {
      const category = categories.find((c) => c.id === task.data?.tag);
      if (!category || task.status_code !== 20100 || !task.id) {
        console.warn("Deal task rejected", task.status_code);
        continue;
      }
      await db
        .prepare(
          "UPDATE daily_deal_jobs SET task_id=?,status='pending' WHERE day=? AND category=?",
        )
        .bind(task.id, day, category.id)
        .run();
    }
    return;
  }
  if (await getLiveShoppingPaused(db)) return;
  await Promise.all(
    jobs.results.map(async (job) => {
      const category = categories.find((c) => c.id === job.category);
      if (!category) return;
      const claim = await db
        .prepare(
          "UPDATE daily_deal_jobs SET attempts=attempts+1 WHERE day=? AND category=? AND attempts=? AND status='pending'",
        )
        .bind(day, job.category, job.attempts)
        .run();
      if (!claim.meta.changes) return;
      try {
        const [task] = await call(
          "task_get/advanced/" + encodeURIComponent(job.task_id),
        );
        if (task?.status_code === 40602 || task?.status_code === 40601) return;
        if (task?.status_code !== 20000 || !task.result?.[0]?.items)
          throw Error("No results");
        const offers = selectOffers(category, task.result[0].items);
        await db
          .prepare(
            "UPDATE daily_deal_jobs SET status=?,offers=?,updated_at=? WHERE day=? AND category=?",
          )
          .bind(
            offers.length ? "ready" : "empty",
            JSON.stringify(offers),
            now,
            day,
            category.id,
          )
          .run();
      } catch {
        console.warn("Deal results unavailable", job.category);
      }
    }),
  );
}
