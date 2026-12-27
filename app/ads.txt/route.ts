import { publisherId } from "../../lib/adsense";

export const dynamic = "force-static";

export function GET() {
  return new Response(
    publisherId
      ? `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`
      : "# No authorized advertising sellers configured.\n",
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
