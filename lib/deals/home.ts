import { categories } from "./catalog";
import { indiaDay } from "../products/catalog";
import { readDeals } from "./read";

export async function homeImages(db: D1Database, now = Date.now()) {
  // D1 extracts just the two URLs per category on a complete refresh.
  // Fall back to the same partial-day / recent-search logic as Today's Deals.
  try {
    const { results } = await db
      .prepare(
        `
      SELECT category,json_extract(offers,'$[0].image') AS image,
             json_extract(offers,'$[1].image') AS alternate
      FROM daily_deal_jobs WHERE day=? AND status='ready'
    `,
      )
      .bind(indiaDay(now))
      .all<{ category: string; image: string; alternate: string | null }>();
    const photos = new Map(results.map((row) => [row.category, row]));
    if (categories.every((c) => photos.get(c.id)?.image)) {
      return categories.map(({ id, title }) => {
        const row = photos.get(id)!;
        return {
          id,
          title,
          image: row.image,
          alternate: row.alternate ?? undefined,
        };
      });
    }
  } catch {
    // readDeals can still use the search cache before the deals table exists.
  }
  const deals = await readDeals(db, now);
  return categories.flatMap(({ id, title }) => {
    const offers = deals.get(id)?.offers;
    return offers?.length
      ? [{ id, title, image: offers[0].image, alternate: offers[1]?.image }]
      : [];
  });
}

export async function homeResponse(db: D1Database) {
  const images = await homeImages(db);
  return Response.json(images, {
    headers: {
      "Cache-Control":
        images.length === categories.length
          ? "public, max-age=300, s-maxage=300"
          : "no-store",
    },
  });
}
