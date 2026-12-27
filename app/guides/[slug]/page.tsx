import { notFound } from "next/navigation";
import MarketPage, { marketMetadata } from "../../components/MarketPage";
import { paths } from "../../../lib/products/guides";
const valid = paths.filter((p) => p.startsWith("guides/"));
export const generateStaticParams = () =>
  valid.map((p) => ({ slug: p.split("/")[1] }));
type Props = { params: Promise<{ slug: string }> };
async function resolvePath({ params }: Props) {
  const path = "guides/" + (await params).slug;
  if (!valid.includes(path)) notFound();
  return path;
}
export async function generateMetadata(props: Props) {
  return marketMetadata(await resolvePath(props));
}
export default async function Page(props: Props) {
  return <MarketPage path={await resolvePath(props)} />;
}
