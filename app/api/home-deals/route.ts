import { getCloudflareContext } from "@opennextjs/cloudflare";
import { homeResponse } from "../../../lib/deals/home";

export async function GET() {
  const { env } = await getCloudflareContext({ async: true });
  return homeResponse(env.DB);
}
