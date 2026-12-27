import { notFound } from "next/navigation";
import MarketPage, { marketMetadata } from "../../components/MarketPage";
import { catalog } from "../../../lib/products/catalog";
const valid = catalog.map((m) => "price-history/" + m.slug);
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
async function resolvePath({ params }: Props) {
  const path = "price-history/" + (await params).slug;
  if (!valid.includes(path)) notFound();
  return path;
}
export async function generateMetadata(props: Props) {
  return marketMetadata(await resolvePath(props));
}
export default async function Page(props: Props) {
  return <MarketPage path={await resolvePath(props)} />;
}
