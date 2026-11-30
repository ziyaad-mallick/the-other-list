import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MainPage from "@/app/MainPage";
import { companies, money, people } from "@/lib/data";

export function generateStaticParams() {
  return people.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const p = people.find((x) => x.id === id);
  if (!p) return {};
  const co = p.company ? companies[p.company] : null;
  const title = `${p.name} — Forbes, Flipped`;
  const description =
    co && p.share_kept_pct != null && p.value_held_by_others_usd != null
      ? `${p.name} (${co.name}): kept ${p.share_kept_pct.toFixed(1)}%, ${money(p.value_held_by_others_usd)} held by others, ${co.jobs.value.toLocaleString("en-US")} jobs.`
      : `${p.name} (Forbes #${p.forbes.rank}, ${money(p.forbes.net_worth_usd)}): ${p.reason ?? "Unranked in value view."}`;
  const img = `/api/og?id=${p.id}`;
  return {
    title,
    description,
    openGraph: { title, description, images: [img] },
    twitter: { card: "summary_large_image", title, description, images: [img] },
  };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = people.find((x) => x.id === id);
  if (!p) notFound();
  return <MainPage initialOpen={p.id} />;
}
