import BackNav from "../../components/BackNav";
import Link from "next/link";
import { notFound } from "next/navigation";
import { calculators } from "../../../lib/price-tools/toolkit";
import Calculator from "./Calculator";
import "../../price-tools/price-tools.css";
import "../../price-tools/tool-design.css";
type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () =>
  Object.keys(calculators).map((slug) => ({ slug }));
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const tool = calculators[slug];
  return {
    title: tool?.title + " | ShopSplit",
    description: tool?.hint,
    alternates: { canonical: "https://shopsplit.in/tools/" + slug },
  };
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!Object.hasOwn(calculators, slug)) notFound();
  const tool = calculators[slug];
  return (
    <main className="price-tools-page">
      <nav className="price-tools-header">
        <BackNav><Link href="/">ShopSplit</Link></BackNav>
        <Link href="/price-tools">All calculators</Link>
      </nav>
      <div className="tool-intro">
        <span>SHOPPING CALCULATORS</span>
        <h1>{tool.title}</h1>
        <p>{tool.hint}</p>
      </div>
      <Calculator key={slug} slug={slug} />
      <Link href="/deals/today">See recent prices</Link>
    </main>
  );
}
