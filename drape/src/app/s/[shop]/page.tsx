import { ReelStorefront } from "@/components/reel-storefront";

export default async function Store({ params }: { params: Promise<{ shop: string }> }) {
  const { shop } = await params;
  return <ReelStorefront shop={shop} />;
}
